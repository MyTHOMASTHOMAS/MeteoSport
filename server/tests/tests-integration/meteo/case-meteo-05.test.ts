/**
 * CASE-METEO-05 — Aucun nouvel appel avant la mise à jour prévue
 * (SPEC-METEO-01 AC-5, cas limite 3 ; P-5, P-17 ; REQ-102, contrainte 3 ;
 * ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 8-11, 14) : `creerApplication` +
 * `Horloge` pilotable + `SourceSimulee` + `db-test` (TZ=UTC) ; passages
 * de collecte déclenchés sans attente réelle ; redémarrage avec la même base.
 *
 * Frontière : estimation → METEO-03 ; plafond / refus quota → METEO-35 ;
 * compteur après redémarrage → ARCH-37 ; panne affichée → METEO-27 ;
 * connecteurs → METEO-45 ; date absente → METEO-44.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← `server/src/app.js` (SRV-ROOT, `signature-server-src.md`)
 * - `Horloge` ← SRV-TYP-001 ; `SourceExterne` ← SRV-TYP-008
 *   (`signature-server-fondations.md`)
 * - Collecte / cadence ← SRV-SVC-021 `weather-collection.service`
 *   (`signature-server-services.md`) ; planificateur SRV-LIB-028
 * - Compteur quota ← SRV-LIB-014 / SRV-TYP-006
 * - Lecture prévisions ← SRV-CTL-006 / SRV-SVC-023
 * - Fréquence 3 h ← SRV-CFG-006 catalogue sources
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type {
  SecteurCollecte,
  SourceExterne,
} from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jour du test — Données CASE (La Réunion UTC+4). */
const JOUR = "2027-01-15";
const FUSEAU = "+04:00";

const ID_SOURCE = "src-previsions-3h";
const ID_ZONE_A = "A";
const ID_ZONE_B = "B";
const FREQUENCE_HEURES = 3;
const PLAFOND_QUOTIDIEN = 100;
const AGE_MAX_HEURES = 6;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo05@exemple.re",
  motDePasse: "Sentier-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type ReponseSource =
  | { readonly type: "donnee"; readonly heureMaj: string }
  | { readonly type: "erreur" }
  | { readonly type: "aucune" };

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourcePrevisionsSimulee = Omit<
  SourceExterne,
  "collecter" | "typeDonnee"
> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  appels: number;
  zonesDemandeesDernierPassage: string[];
  historiqueZonesParPassage: string[][];
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
  preparerFile: (zoneId: string, reponses: readonly ReponseSource[]) => void;
};

type PassageAttendu = {
  readonly heure: string;
  readonly zonesDemandees: readonly string[];
  readonly dateA: string | null;
  readonly dateB: string | null;
  /** true si le passage sur A est un échec compté (08h00). */
  readonly echecA?: boolean;
};

/**
 * Onze passages — Gherkin / Résultat attendu.
 * Consultation 06h30, redémarrage 09h30 et consultation 11h05 s'intercalent.
 */
const PASSAGES: readonly PassageAttendu[] = Object.freeze([
  Object.freeze({
    heure: "05:10",
    zonesDemandees: Object.freeze(["A", "B"]),
    dateA: "05:00",
    dateB: "04:00",
  }),
  Object.freeze({
    heure: "06:59",
    zonesDemandees: Object.freeze([] as string[]),
    dateA: "05:00",
    dateB: "04:00",
  }),
  Object.freeze({
    heure: "07:00",
    zonesDemandees: Object.freeze(["B"]),
    dateA: "05:00",
    dateB: "07:00",
  }),
  Object.freeze({
    heure: "08:00",
    zonesDemandees: Object.freeze(["A"]),
    dateA: "05:00",
    dateB: "07:00",
    echecA: true,
  }),
  Object.freeze({
    heure: "08:15",
    zonesDemandees: Object.freeze(["A"]),
    dateA: "08:00",
    dateB: "07:00",
  }),
  Object.freeze({
    heure: "09:59",
    zonesDemandees: Object.freeze([] as string[]),
    dateA: "08:00",
    dateB: "07:00",
  }),
  Object.freeze({
    heure: "10:00",
    zonesDemandees: Object.freeze(["B"]),
    dateA: "08:00",
    dateB: "10:00",
  }),
  Object.freeze({
    heure: "10:59",
    zonesDemandees: Object.freeze([] as string[]),
    dateA: "08:00",
    dateB: "10:00",
  }),
  Object.freeze({
    heure: "11:00",
    zonesDemandees: Object.freeze(["A"]),
    dateA: "08:00", // P-17 : ancienne date renvoyée, date gardée inchangée
    dateB: "10:00",
  }),
  Object.freeze({
    heure: "11:15",
    zonesDemandees: Object.freeze(["A"]),
    dateA: "11:00",
    dateB: "10:00",
  }),
  Object.freeze({
    heure: "11:30",
    zonesDemandees: Object.freeze([] as string[]),
    dateA: "11:00",
    dateB: "10:00",
  }),
]);

/** Files de réponses — Données / Gherkin (dates = mise à jour producteur). */
const REPONSES_A: readonly ReponseSource[] = Object.freeze([
  Object.freeze({ type: "donnee" as const, heureMaj: "05:00" }),
  Object.freeze({ type: "erreur" as const }),
  Object.freeze({ type: "donnee" as const, heureMaj: "08:00" }),
  Object.freeze({ type: "donnee" as const, heureMaj: "08:00" }), // P-17 @ 11h00
  Object.freeze({ type: "donnee" as const, heureMaj: "11:00" }),
]);

const REPONSES_B: readonly ReponseSource[] = Object.freeze([
  Object.freeze({ type: "donnee" as const, heureMaj: "04:00" }),
  Object.freeze({ type: "donnee" as const, heureMaj: "07:00" }),
  Object.freeze({ type: "donnee" as const, heureMaj: "10:00" }),
  Object.freeze({ type: "aucune" as const }),
  Object.freeze({ type: "aucune" as const }),
]);

function iso(heure: string): string {
  return `${JOUR}T${heure}:00.000${FUSEAU}`;
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (valeur: string) => {
      instant = new Date(valeur);
    },
  };
}

function creerSourcePrevisions(): SourcePrevisionsSimulee {
  const files = new Map<string, ReponseSource[]>();
  const source: SourcePrevisionsSimulee = {
    id: ID_SOURCE,
    appels: 0,
    zonesDemandeesDernierPassage: [],
    historiqueZonesParPassage: [],
    repondre() {
      /* no-op hors file */
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    preparerFile(zoneId, reponses) {
      files.set(zoneId, [...reponses]);
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      source.zonesDemandeesDernierPassage.push(zoneId);
      source.appels += 1;
      const file = files.get(zoneId) ?? [];
      const prochaine = file.shift();
      files.set(zoneId, file);
      if (!prochaine || prochaine.type === "erreur") {
        return Promise.reject(
          Object.assign(new Error("erreur source"), {
            code: "ERREUR_SOURCE",
          }),
        );
      }
      if (prochaine.type === "aucune") {
        return Promise.reject(
          Object.assign(new Error("aucune réponse"), {
            code: "AUCUNE_REPONSE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: iso(prochaine.heureMaj),
          dateReception: source /* renseigné par la collecte via Horloge */,
          // Une donnée de prévision : l'heure de sa mise à jour.
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: Object.freeze([
              Object.freeze({
                debutIso: iso(prochaine.heureMaj),
                temperatureC: 22,
              }),
            ]),
          }),
        }),
      );
    },
  };
  return source;
}

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  source: SourcePrevisionsSimulee;
  dependances: Record<string, unknown>;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
  lireDateGardee: (zoneId: string) => Promise<string | null>;
  lireCompteurAppels: () => Promise<number>;
};

async function demarrerApplication(options: {
  horloge: HorlogePilotable;
  source: SourcePrevisionsSimulee;
  accesBddExistant?: AccesBdd;
  reinitialiser?: boolean;
}): Promise<ContexteApp> {
  const { horloge, source } = options;

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageRectangles([
      { identifiant: ID_ZONE_A, emprise: [55.2, -21.2, 55.35, -21.0] },
      { identifiant: ID_ZONE_B, emprise: [55.35, -21.2, 55.5, -21.0] },
    ]),
    accesBdd: options.accesBddExistant,
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      [`quotas.${ID_SOURCE}.plafond_jour`]: PLAFOND_QUOTIDIEN,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        frequenceMiseAJourHeures: FREQUENCE_HEURES,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  if (options.reinitialiser !== false && !options.accesBddExistant) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerZones(dependances.accesBdd);
  }

  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    source.zonesDemandeesDernierPassage = [];
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
    }
    source.historiqueZonesParPassage.push([
      ...source.zonesDemandeesDernierPassage,
    ]);
  };

  const lireDateGardee = async (zoneId: string): Promise<string | null> => {
    const resultat = await dependances.accesBdd.query(
      `SELECT maj_le FROM serie_meteo
        WHERE zone_id = $1 AND source = $2
        ORDER BY maj_le DESC LIMIT 1`,
      [zoneId, ID_SOURCE],
    );
    const brute = resultat.rows[0]?.maj_le;
    if (brute === null || brute === undefined) {
      return null;
    }
    const d = brute instanceof Date ? brute : new Date(enTexte(brute));
    if (!Number.isNaN(d.getTime())) {
      const hh = d.toLocaleString("en-GB", {
        timeZone: "Indian/Reunion",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
      return hh.length >= 5 ? hh.slice(0, 5) : null;
    }
    const m = enTexte(brute).match(/T(\d{2}:\d{2})/);
    return m?.[1] ?? null;
  };

  const lireCompteurAppels = async (): Promise<number> => {
    const resultat = await dependances.accesBdd.query(
      `SELECT nombre FROM compteur_appels
        WHERE source = $1 ORDER BY jour DESC LIMIT 1`,
      [ID_SOURCE],
    );
    if (resultat.rows[0]?.nombre !== undefined) {
      return Number(resultat.rows[0].nombre);
    }
    return source.appels;
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge,
    source,
    dependances,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
    lireDateGardee,
    lireCompteurAppels,
  };
}

async function preparerZones(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions 3h', 'Prévisions horaires', '3h', '100/jour', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );
  const emprises: ReadonlyArray<readonly [string, string]> = [
    [
      ID_ZONE_A,
      "MULTIPOLYGON(((55.20 -21.20, 55.35 -21.20, 55.35 -21.00, 55.20 -21.00, 55.20 -21.20)))",
    ],
    [
      ID_ZONE_B,
      "MULTIPOLYGON(((55.35 -21.20, 55.50 -21.20, 55.50 -21.00, 55.35 -21.00, 55.35 -21.20)))",
    ],
  ];
  for (const [id, wkt] of emprises) {
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, $2, 'commune', ST_SetSRID(ST_GeomFromText($3), 4326), NULL, NULL)
       ON CONFLICT (zone_id) DO UPDATE SET
         nom = EXCLUDED.nom,
         type_zone = EXCLUDED.type_zone,
         emprise = EXCLUDED.emprise`,
      [id, id, wkt],
    );
  }
}

async function creerEtConnecter(
  adresse: string,
  options: { inscrire?: boolean } = {},
): Promise<ReturnType<typeof creerClientTest>> {
  const client = creerClientTest(adresse);
  if (options.inscrire !== false) {
    const inscription = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_UTILISATEUR.identifiant,
        motDePasse: COMPTE_UTILISATEUR.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(inscription.status).toBeLessThan(500);
  }
  const connexion = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
  return client;
}

async function consulterPrevisionsA(
  client: ReturnType<typeof creerClientTest>,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(
    `/api/meteo/zones/${ID_ZONE_A}/previsions`,
  );
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

function extraireDateAffichee(corps: unknown): string | null {
  const o = corps as Record<string, unknown>;
  const brute =
    o.dateMiseAJour ??
    o.miseAJour ??
    o.date ??
    (o.fraicheur as { date?: unknown } | undefined)?.date;
  if (brute === null || brute === undefined) {
    return null;
  }
  // Toute date ISO avec fuseau est acceptée par le contrat : l'heure est lue
  // en heure de La Réunion (UTC+4, sans heure d'été).
  const instant = new Date(enTexte(brute));
  if (Number.isNaN(instant.getTime())) {
    return enTexte(brute);
  }
  return new Date(instant.getTime() + 4 * 3_600_000)
    .toISOString()
    .slice(11, 16);
}

function contientMessagePanne(corps: unknown): boolean {
  const textes: string[] = [];
  const visiter = (v: unknown): void => {
    if (typeof v === "string") {
      textes.push(v);
    } else if (Array.isArray(v)) {
      for (const e of v) visiter(e);
    } else if (v !== null && typeof v === "object") {
      for (const x of Object.values(v as Record<string, unknown>)) visiter(x);
    }
  };
  visiter(corps);
  return textes.some((t) => /panne|indisponible|erreur\s+source/i.test(t));
}

function zonesTriees(zones: readonly string[]): string[] {
  return [...zones].map(String).sort();
}

describe("CASE-METEO-05 — pas d'appel avant la mise à jour prévue", () => {
  const aFermer: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (aFermer.length > 0) {
      const f = aFermer.pop();
      if (f) await f();
    }
  });

  it("test_CASE_METEO_05_pas_d_appel_avant_la_mise_a_jour_prevue", async () => {
    expect(process.env.TZ ?? "UTC").toBe("UTC");

    const horloge = creerHorlogePilotable(iso("05:00"));
    const source = creerSourcePrevisions();
    source.preparerFile(ID_ZONE_A, REPONSES_A);
    source.preparerFile(ID_ZONE_B, REPONSES_B);

    let ctx = await demarrerApplication({
      horloge,
      source,
      reinitialiser: true,
    });
    aFermer.push(() => ctx.fermer());

    expect(await ctx.lireCompteurAppels()).toBe(0);
    expect(source.appels).toBe(0);

    let client = await creerEtConnecter(ctx.adresse);

    for (let i = 0; i < PASSAGES.length; i += 1) {
      const passage = PASSAGES[i]!;

      // --- Intercalaires Gherkin entre passages ---
      if (passage.heure === "06:59") {
        // Consultation à 06h30 : aucune zone → source non appelée.
        horloge.fixer(iso("06:30"));
        const appelsAvant = source.appels;
        const consultation = await consulterPrevisionsA(client);
        expect(consultation.statut).toBe(200);
        expect(source.appels).toBe(appelsAvant);
      }

      if (passage.heure === "09:59") {
        // Redémarrage à 09h30, même base ; le passage 09h59 ne demande rien.
        horloge.fixer(iso("09:30"));
        const appelsAvantRestart = source.appels;
        const accesBdd = ctx.accesBdd;
        await ctx.fermer();
        aFermer.pop();
        ctx = await demarrerApplication({
          horloge,
          source,
          accesBddExistant: accesBdd,
          reinitialiser: false,
        });
        aFermer.push(() => ctx.fermer());
        client = await creerEtConnecter(ctx.adresse, { inscrire: false });
        expect(source.appels).toBe(appelsAvantRestart);
      }

      if (passage.heure === "11:15") {
        // Consultation à 11h05 : date 08h00, pas de panne, pas d'appel (P-17).
        horloge.fixer(iso("11:05"));
        const appelsAvant = source.appels;
        const consultation = await consulterPrevisionsA(client);
        expect(consultation.statut).toBe(200);
        expect(extraireDateAffichee(consultation.corps)).toBe("08:00");
        expect(contientMessagePanne(consultation.corps)).toBe(false);
        expect(source.appels).toBe(appelsAvant);
      }

      // --- Passage de collecte ---
      horloge.fixer(iso(passage.heure));
      await ctx.declencherCollecte();

      expect(
        zonesTriees(source.zonesDemandeesDernierPassage),
        `passage ${passage.heure} : zones demandées`,
      ).toEqual(zonesTriees(passage.zonesDemandees));

      const dateA = await ctx.lireDateGardee(ID_ZONE_A);
      const dateB = await ctx.lireDateGardee(ID_ZONE_B);
      expect(dateA, `passage ${passage.heure} : date A`).toBe(passage.dateA);
      expect(dateB, `passage ${passage.heure} : date B`).toBe(passage.dateB);

      // Les deux zones n'utilisent pas la même date (sauf coïncidence absente ici).
      if (passage.dateA !== null && passage.dateB !== null) {
        expect(passage.dateA === passage.dateB).toBe(false);
      }
    }

    // Compteur final = 8 (5 pour A + 3 pour B) — Résultat attendu.
    expect(source.appels).toBe(8);
    expect(await ctx.lireCompteurAppels()).toBe(8);
  });
});
