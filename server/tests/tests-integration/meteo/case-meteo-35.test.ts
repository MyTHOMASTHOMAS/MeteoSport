/**
 * CASE-METEO-35 — Aucun appel quand le quota est atteint, puis reprise
 * (SPEC-METEO-01 cas limite 2 ; P-1, P-4, P-16, P-18, P-19 ; REQ-102,
 * REQ-103 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 8-11, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC) ; passages déclenchés
 * sans attente réelle ; plafond commun lu en configuration (P-4).
 *
 * Frontière : estimation → METEO-03 ; cadence → METEO-05 ; plafond admin /
 * compteur restart → ARCH-19 / 37 ; connecteurs refus → METEO-45 ;
 * vigilances plafond → METEO-46 ; affichage → METEO-43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT `app.js` (`signature-server-src.md`)
 * - `Horloge` ← SRV-TYP-001 ; `SourceExterne` ← SRV-TYP-008
 *   (`signature-server-fondations.md`)
 * - Collecte / quotas ← SRV-SVC-021 ; compteurs ← SRV-LIB-014 / SRV-TYP-006
 * - Lecture prévisions ← SRV-CTL-006 / SRV-SVC-023 ; marines spot ← SRV-CTL-007
 * - Plafonds / partage ← SRV-CFG-006 + paramètres quotas (`signature-server-config.md`)
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type {
  SecteurCollecte,
  SourceExterne,
  TypeDonneeSource,
} from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU = "+04:00";
const AGE_MAX_HEURES = 6;

const ID_PREVISIONS = "Prévisions";
const ID_MARINE = "Marine";
const ID_AUTRE = "Autre";

function uuidTest(cle: string): string {
  let h0 = 0x811c9dc5;
  let h1 = 0x9e3779b1;
  let h2 = 0x85ebca6b;
  let h3 = 0xc2b2ae35;
  for (let i = 0; i < cle.length; i += 1) {
    const c = cle.charCodeAt(i);
    h0 = Math.imul(h0 ^ c, 0x01000193) >>> 0;
    h1 = Math.imul(h1 ^ (c + 131), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 263), 0x01000193) >>> 0;
    h3 = Math.imul(h3 ^ (c + 397), 0x01000193) >>> 0;
  }
  const hex =
    h0.toString(16).padStart(8, "0") +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0");
  const variant = (
    (Number.parseInt(hex.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_ZONE_A = "A";
const ID_ZONE_B = "B";
const ID_SPOT_S = uuidTest("meteo35-spot-s");
const NOM_SPOT_S = "S";
/**
 * Le cas ne précise pas le type de « Autre ». Le test en fait une source
 * d'état des sentiers, sur un seul sentier : un appel par passage, sans
 * toucher aux prévisions de A et B ni aux données marines de S.
 */
const ID_SENTIER_AUTRE = uuidTest("meteo35-sentier-autre");
const NOM_SENTIER_AUTRE = "Sentier de la source Autre";

/** Plafonds — Données CASE (lus via config / paramètres de test, P-4). */
const CLE_PLAFOND_COMMUN = "quotas.open-meteo.plafond_jour";
const CLE_PLAFOND_AUTRE = "quotas.autre.plafond_jour";
const PLAFOND_COMMUN_PARTIE1 = 6;
const PLAFOND_COMMUN_REFUS = 100;
const PLAFOND_AUTRE = 100;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo35@exemple.re",
  motDePasse: "Sentier-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceComptee = Omit<SourceExterne, "collecter" | "typeDonnee"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly typeDonnee: TypeDonneeSource;
  readonly id: string;
  appels: number;
  appelsParPassage: number[];
  modeRefusQuota: boolean;
  heureRepriseIso: string | null;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (d?: string | null) => void;
  atteindreQuota: () => void;
  activerRefusQuota: (heureRepriseIso: string | null) => void;
  desactiverRefusQuota: () => void;
  resetCompteurPassage: () => void;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  sources: {
    previsions: SourceComptee;
    marine: SourceComptee;
    autre: SourceComptee;
  };
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
  plafondCommunLu: number;
};

function iso(jour: string, heure: string): string {
  return `${jour}T${heure}:00.000${FUSEAU}`;
}

function heureExactePrecedente(instantIso: string): string {
  const d = new Date(instantIso);
  // Dernière heure exacte à La Réunion — Données CASE.
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Indian/Reunion",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "00";
  const h = Number(get("hour"));
  const jour = `${get("year")}-${get("month")}-${get("day")}`;
  return iso(jour, `${String(h).padStart(2, "0")}:00`);
}

/**
 * Créneaux renvoyés par chaque source : toutes les heures du 15/01 à 00h00
 * au 18/01 à 00h00, heure de La Réunion, pour couvrir toute la durée du test
 * (Données CASE : « Prévisions renvoyées couvrent toute la durée du test »).
 */
const CRENEAUX_RENVOYES = Object.freeze(
  Array.from({ length: 72 }, (_, h) =>
    Object.freeze({
      creneauUtc: new Date(
        new Date(iso("2027-01-15", "00:00")).getTime() + h * 3_600_000,
      ).toISOString(),
      temperatureC: 22,
      houleM: 1.2,
    }),
  ),
);

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (v: string) => {
      instant = new Date(v);
    },
  };
}

function creerSourceComptee(
  id: string,
  typeDonnee: TypeDonneeSource,
  horloge: HorlogePilotable,
): SourceComptee {
  const source: SourceComptee = {
    id,
    typeDonnee,
    appels: 0,
    appelsParPassage: [],
    modeRefusQuota: false,
    heureRepriseIso: null,
    repondre() {
      /* ok */
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    activerRefusQuota(heureRepriseIso) {
      source.modeRefusQuota = true;
      source.heureRepriseIso = heureRepriseIso;
    },
    desactiverRefusQuota() {
      source.modeRefusQuota = false;
      source.heureRepriseIso = null;
    },
    resetCompteurPassage() {
      source.appelsParPassage.push(0);
    },
    collecter() {
      const idx = source.appelsParPassage.length - 1;
      if (idx < 0) {
        source.appelsParPassage.push(0);
      }
      const i = source.appelsParPassage.length - 1;
      source.appels += 1;
      source.appelsParPassage[i] = (source.appelsParPassage[i] ?? 0) + 1;

      if (source.modeRefusQuota) {
        return Promise.reject(
          Object.assign(new Error("refus quota"), {
            code: "QUOTA_REFUSE",
            heureReprise: source.heureRepriseIso,
          }),
        );
      }

      const dateMaj = heureExactePrecedente(horloge.maintenant().toISOString());
      // Si on est exactement à l'heure, la MAJ est cette heure.
      const maintenant = horloge.maintenant();
      const m = maintenant
        .toLocaleString("en-GB", {
          timeZone: "Indian/Reunion",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
        })
        .slice(0, 5);
      const jourParts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Indian/Reunion",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(maintenant);
      const dateSiExacte = m.endsWith(":00") ? iso(jourParts, m) : dateMaj;

      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: dateSiExacte,
          dateReception: horloge.maintenant().toISOString(),
          donnees: Object.freeze({
            ok: true,
            couvertureComplete: true,
            source: id,
            creneaux: CRENEAUX_RENVOYES,
          }),
        }),
      );
    },
  };
  return source;
}

async function demarrerApplication(options: {
  plafondCommun: number;
  horlogeIsoInitial: string;
}): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(options.horlogeIsoInitial);
  const previsions = creerSourceComptee(ID_PREVISIONS, "previsions", horloge);
  const marine = creerSourceComptee(ID_MARINE, "marines", horloge);
  const autre = creerSourceComptee(ID_AUTRE, "etat_sentiers", horloge);

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageRectangles([
      { identifiant: ID_ZONE_A, emprise: [55.2, -21.2, 55.35, -21.0] },
      { identifiant: ID_ZONE_B, emprise: [55.35, -21.2, 55.5, -21.0] },
    ]),
    registreSources: [previsions, marine, autre],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "age_max.marines": AGE_MAX_HEURES,
      [CLE_PLAFOND_COMMUN]: options.plafondCommun,
      [CLE_PLAFOND_AUTRE]: PLAFOND_AUTRE,
    }),
    catalogueSources: Object.freeze({
      [ID_PREVISIONS]: Object.freeze({
        frequenceMiseAJourHeures: 1,
        partageQuotaAvec: Object.freeze([ID_MARINE]),
        clePlafond: CLE_PLAFOND_COMMUN,
      }),
      [ID_MARINE]: Object.freeze({
        frequenceMiseAJourHeures: 1,
        partageQuotaAvec: Object.freeze([ID_PREVISIONS]),
        clePlafond: CLE_PLAFOND_COMMUN,
      }),
      [ID_AUTRE]: Object.freeze({
        frequenceMiseAJourHeures: 1,
        clePlafond: CLE_PLAFOND_AUTRE,
      }),
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
    parametresMetier?: Record<string, unknown>;
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd, options.horlogeIsoInitial);

  const plafondCommunLu = Number(
    dependances.parametresMetier?.[CLE_PLAFOND_COMMUN] ?? options.plafondCommun,
  );

  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    previsions.resetCompteurPassage();
    marine.resetCompteurPassage();
    autre.resetCompteurPassage();
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("collecte SRV-SVC-021 manquante");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge,
    sources: { previsions, marine, autre },
    plafondCommunLu,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function preparerReferentiel(
  accesBdd: AccesBdd,
  majLeIso: string,
): Promise<void> {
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
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'spot_peche', $2, $3::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_SPOT_S, NOM_SPOT_S, majLeIso],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint(55.28, -21.10, 0), 4326), NULL, $2)
     ON CONFLICT (id) DO UPDATE SET secteur_pluie_zone_id = EXCLUDED.secteur_pluie_zone_id`,
    [ID_SPOT_S, ID_ZONE_A],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_SENTIER_AUTRE, NOM_SENTIER_AUTRE, majLeIso],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 50, 50)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_SENTIER_AUTRE,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [55.4, -21.1, 100],
          [55.42, -21.1, 150],
        ],
      }),
    ],
  );
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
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

async function lireJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin);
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

function collecterChaines(v: unknown, acc: string[] = []): string[] {
  if (typeof v === "string") {
    acc.push(v);
    return acc;
  }
  if (Array.isArray(v)) {
    for (const e of v) collecterChaines(e, acc);
  } else if (v !== null && typeof v === "object") {
    for (const x of Object.values(v as Record<string, unknown>)) {
      collecterChaines(x, acc);
    }
  }
  return acc;
}

function aValeurs(corps: unknown): boolean {
  const o = corps as Record<string, unknown>;
  const candidats =
    o.previsions ?? o.valeurs ?? o.donneesMarines ?? o.marines ?? o.jours;
  if (candidats === null || candidats === undefined) {
    return false;
  }
  if (Array.isArray(candidats)) {
    return candidats.length > 0;
  }
  return typeof candidats === "object";
}

function extraireDate(corps: unknown): string | null {
  const o = corps as Record<string, unknown>;
  const brute =
    o.dateMiseAJour ??
    o.miseAJour ??
    o.date ??
    (o.fraicheur as { date?: unknown } | undefined)?.date;
  if (brute === null || brute === undefined) return null;
  return enTexte(brute);
}

function aMessageIndisponibilite(corps: unknown): boolean {
  return collecterChaines(corps).some((t) =>
    /indisponible|pas disponible|p[eé]rim/i.test(t),
  );
}

function aMessagePanne(corps: unknown): boolean {
  return collecterChaines(corps).some((t) =>
    /panne|refus|quota\s+refus/i.test(t),
  );
}

function datesEquivalentes(a: string | null, attendueIso: string): boolean {
  if (!a) return false;
  return (
    new Date(a).getTime() === new Date(attendueIso).getTime() ||
    a.includes(attendueIso.slice(0, 16)) ||
    attendueIso.includes(a.slice(0, 16))
  );
}

async function consulterTrois(client: ClientTest): Promise<readonly unknown[]> {
  const a = await lireJson(client, `/api/meteo/zones/${ID_ZONE_A}/previsions`);
  const b = await lireJson(client, `/api/meteo/zones/${ID_ZONE_B}/previsions`);
  const s = await lireJson(client, `/api/spots/${ID_SPOT_S}`);
  expect(a.statut).toBe(200);
  expect(b.statut).toBe(200);
  expect(s.statut).toBe(200);
  return Object.freeze([a.corps, b.corps, donneesMarinesDuSpot(s.corps)]);
}

/**
 * Réduit la page du spot à ses données marines : valeurs, date et message
 * (le cas ne vérifie que les données marines de « S »).
 */
function donneesMarinesDuSpot(page: unknown): unknown {
  const marines = (
    page as {
      previsions?: {
        marines?: {
          fraicheur?: { dateDonnee?: { date?: unknown } | null };
          creneaux?: unknown[];
          message?: unknown;
        };
      };
    }
  ).previsions?.marines;
  const creneaux = marines?.creneaux ?? [];
  return Object.freeze({
    marines: creneaux.length > 0 ? creneaux : null,
    dateMiseAJour: marines?.fraicheur?.dateDonnee?.date ?? null,
    message: marines?.message ?? null,
  });
}

function dernierAppelsPassage(source: SourceComptee): number {
  return source.appelsParPassage[source.appelsParPassage.length - 1] ?? 0;
}

describe("CASE-METEO-35 — arrêt au plafond et reprise", () => {
  const aFermer: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (aFermer.length > 0) {
      const f = aFermer.pop();
      if (f) await f();
    }
  });

  it("test_CASE_METEO_35_arret_au_plafond_et_reprise_le_lendemain", async () => {
    expect(process.env.TZ ?? "UTC").toBe("UTC");

    // ========== Partie 1 — plafond commun atteint, puis reprise ==========
    const ctx1 = await demarrerApplication({
      plafondCommun: PLAFOND_COMMUN_PARTIE1,
      horlogeIsoInitial: iso("2027-01-15", "07:59"),
    });
    aFermer.push(() => ctx1.fermer());
    expect(ctx1.plafondCommunLu).toBe(PLAFOND_COMMUN_PARTIE1);
    expect(ctx1.sources.previsions.appels).toBe(0);
    expect(ctx1.sources.marine.appels).toBe(0);
    expect(ctx1.sources.autre.appels).toBe(0);

    const client1 = await creerEtConnecter(ctx1.adresse);

    const passagesPlafond = Object.freeze([
      Object.freeze({
        instant: iso("2027-01-15", "08:00"),
        previsions: 2,
        marine: 1,
        autre: 1,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "09:00"),
        previsions: 2,
        marine: 1,
        autre: 1,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "10:00"),
        previsions: 0,
        marine: 0,
        autre: 1,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "15:00"),
        previsions: 0,
        marine: 0,
        autre: 1,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "23:59"),
        previsions: 0,
        marine: 0,
        autre: 1,
      }),
      Object.freeze({
        instant: iso("2027-01-16", "00:00"),
        previsions: 2,
        marine: 1,
        autre: 1,
      }),
    ]);

    const consultationsPlafond = Object.freeze([
      Object.freeze({
        instant: iso("2027-01-15", "10:30"),
        valeurs: true,
        date: iso("2027-01-15", "09:00"),
        indispo: false,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "15:00"),
        valeurs: true,
        date: iso("2027-01-15", "09:00"),
        indispo: false,
      }),
      Object.freeze({
        instant: iso("2027-01-15", "15:01"),
        valeurs: false,
        date: iso("2027-01-15", "09:00"),
        indispo: true,
      }),
      Object.freeze({
        instant: iso("2027-01-16", "00:01"),
        valeurs: true,
        date: iso("2027-01-16", "00:00"),
        indispo: false,
      }),
    ]);

    // Passages et consultations dans l'ordre du temps ; à la même heure, le
    // passage a lieu avant la consultation (Données CASE).
    const evenementsPlafond = [
      ...passagesPlafond.map((p) => ({ instant: p.instant, passage: p })),
      ...consultationsPlafond.map((c) => ({
        instant: c.instant,
        consultation: c,
      })),
    ].sort(
      (a, b) =>
        new Date(a.instant).getTime() - new Date(b.instant).getTime() ||
        ("passage" in a ? -1 : 1) - ("passage" in b ? -1 : 1),
    );

    for (const evenement of evenementsPlafond) {
      ctx1.horloge.fixer(evenement.instant);
      if ("passage" in evenement) {
        const p = evenement.passage;
        await ctx1.declencherCollecte();
        expect(
          dernierAppelsPassage(ctx1.sources.previsions),
          `passage ${p.instant} Prévisions`,
        ).toBe(p.previsions);
        expect(
          dernierAppelsPassage(ctx1.sources.marine),
          `passage ${p.instant} Marine`,
        ).toBe(p.marine);
        expect(
          dernierAppelsPassage(ctx1.sources.autre),
          `passage ${p.instant} Autre`,
        ).toBe(p.autre);
        continue;
      }
      const c = evenement.consultation;
      const corps = await consulterTrois(client1);
      for (const reponse of corps) {
        expect(aValeurs(reponse), `${c.instant} valeurs`).toBe(c.valeurs);
        expect(
          datesEquivalentes(extraireDate(reponse), c.date),
          `${c.instant} date`,
        ).toBe(true);
        expect(aMessageIndisponibilite(reponse), `${c.instant} indispo`).toBe(
          c.indispo,
        );
        expect(aMessagePanne(reponse)).toBe(false); // P-16 : plafond ≠ panne
      }
    }

    // Totaux du 15/01 (5 premiers passages) : commun 6 = 4 + 2 ; Autre 5.
    // Le 16/01 : 3 appels communs et 1 pour « Autre ».
    const appelsDu15 = (source: SourceComptee): number =>
      source.appelsParPassage.slice(0, 5).reduce((t, n) => t + n, 0);
    expect(appelsDu15(ctx1.sources.previsions)).toBe(4); // 2+2+0+0+0
    expect(appelsDu15(ctx1.sources.marine)).toBe(2); // 1+1+0+0+0
    expect(appelsDu15(ctx1.sources.autre)).toBe(5);
    expect(dernierAppelsPassage(ctx1.sources.autre)).toBe(1); // 16/01

    await ctx1.fermer();
    aFermer.pop();

    // ========== Partie 2 — refus quota avant plafond (2 situations) ==========
    for (const situation of [
      Object.freeze({
        n: 1 as const,
        heureReprise: null as string | null,
        appelsCommuns: Object.freeze([3, 1, 0, 0, 0, 0, 3]),
        appelsAutre: Object.freeze([1, 1, 1, 1, 0, 1, 1]),
        consultations: Object.freeze([
          Object.freeze({
            instant: iso("2027-01-15", "10:30"),
            date: iso("2027-01-15", "08:00"),
            panne: true,
          }),
          Object.freeze({
            instant: iso("2027-01-15", "11:31"),
            date: iso("2027-01-15", "08:00"),
            panne: true,
          }),
          Object.freeze({
            instant: iso("2027-01-16", "00:01"),
            date: iso("2027-01-16", "00:00"),
            panne: false,
          }),
        ]),
      }),
      Object.freeze({
        n: 2 as const,
        heureReprise: iso("2027-01-15", "11:30"),
        appelsCommuns: Object.freeze([3, 1, 0, 0, 3, 3, 3]),
        appelsAutre: Object.freeze([1, 1, 1, 1, 0, 1, 1]),
        consultations: Object.freeze([
          Object.freeze({
            instant: iso("2027-01-15", "10:30"),
            date: iso("2027-01-15", "08:00"),
            panne: true,
          }),
          Object.freeze({
            instant: iso("2027-01-15", "11:31"),
            date: iso("2027-01-15", "11:00"),
            panne: false,
          }),
          Object.freeze({
            instant: iso("2027-01-16", "00:01"),
            date: iso("2027-01-16", "00:00"),
            panne: false,
          }),
        ]),
      }),
    ] as const) {
      const ctx = await demarrerApplication({
        plafondCommun: PLAFOND_COMMUN_REFUS,
        horlogeIsoInitial: iso("2027-01-15", "07:59"),
      });
      aFermer.push(() => ctx.fermer());
      const client = await creerEtConnecter(ctx.adresse);

      const instants = Object.freeze([
        iso("2027-01-15", "08:00"),
        iso("2027-01-15", "09:00"),
        iso("2027-01-15", "10:00"),
        iso("2027-01-15", "11:29"),
        iso("2027-01-15", "11:30"),
        iso("2027-01-15", "23:59"),
        iso("2027-01-16", "00:00"),
      ]);

      // Consultation après le passage qui la précède (ordre du temps).
      const consultationsRestantes = [...situation.consultations];
      const consulterJusqua = async (limiteIso: string): Promise<void> => {
        while (
          consultationsRestantes.length > 0 &&
          new Date(consultationsRestantes[0]!.instant).getTime() <
            new Date(limiteIso).getTime()
        ) {
          const c = consultationsRestantes.shift()!;
          ctx.horloge.fixer(c.instant);
          const corps = await consulterTrois(client);
          expect(corps.length).toBe(3);
          // Après refus : les 3 éléments (A, B, S) signalés en panne (P-19).
          for (const reponse of corps) {
            expect(aValeurs(reponse), `${c.instant} valeurs`).toBe(true); // P-1
            expect(
              datesEquivalentes(extraireDate(reponse), c.date),
              `situation ${situation.n} ${c.instant} date`,
            ).toBe(true);
            expect(
              aMessagePanne(reponse),
              `situation ${situation.n} ${c.instant} panne`,
            ).toBe(c.panne);
          }
        }
      };

      for (let i = 0; i < instants.length; i += 1) {
        const instant = instants[i]!;
        await consulterJusqua(instant);
        ctx.horloge.fixer(instant);

        if (instant === iso("2027-01-15", "09:00")) {
          ctx.sources.previsions.activerRefusQuota(situation.heureReprise);
          ctx.sources.marine.activerRefusQuota(situation.heureReprise);
        }
        if (situation.n === 2 && instant === iso("2027-01-15", "11:30")) {
          ctx.sources.previsions.desactiverRefusQuota();
          ctx.sources.marine.desactiverRefusQuota();
        }
        if (situation.n === 1 && instant === iso("2027-01-16", "00:00")) {
          ctx.sources.previsions.desactiverRefusQuota();
          ctx.sources.marine.desactiverRefusQuota();
        }

        await ctx.declencherCollecte();

        const communs =
          dernierAppelsPassage(ctx.sources.previsions) +
          dernierAppelsPassage(ctx.sources.marine);
        expect(
          communs,
          `situation ${situation.n} ${instant} : Prévisions+Marine`,
        ).toBe(situation.appelsCommuns[i]);
        expect(
          dernierAppelsPassage(ctx.sources.autre),
          `situation ${situation.n} ${instant} : Autre`,
        ).toBe(situation.appelsAutre[i]);
      }

      await consulterJusqua(iso("2027-01-17", "00:00"));

      await ctx.fermer();
      aFermer.pop();
    }
  });
});
