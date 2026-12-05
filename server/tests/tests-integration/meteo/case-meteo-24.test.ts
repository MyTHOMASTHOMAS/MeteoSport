/**
 * CASE-METEO-24 — Suppression des pluies trop anciennes
 * (SPEC-METEO-05 AC-6, cas limite 4 ; P-20, P-21 ; R-10 ;
 * ADR-002, ADR-003, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 14) : vraie tâche de purge
 * SRV-SVC-022 + `Horloge` injectée (pas NOW() PostgreSQL) + `db-test`
 * (TZ=UTC) ; paramètre modifié sans redémarrage ; contrôle P-21.
 *
 * Frontière : ARCH-17 / REF-21 (autres contrôles) ; METEO-19/20 ;
 * ARCH-16 (mécanisme param) ; planification auto hors scope.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServicePurgeHistoriquePluies` ← SRV-SVC-022
 *   `rain-history-purge.service.ts` (`signature-server-services.md`)
 * - `creerDepotCacheMeteo` ← SRV-LIB-013 (`signature-server-libs.md`)
 * - `creerServiceParametres` ← SRV-SVC-003 (`signature-server-services.md`)
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `calculerCumulPluies` ← SRV-DOM-016 → SRV-DOM-012
 * - `Horloge` / `DepotMeteo` ← SRV-TYP-001, 006
 * - Helpers `creerDependancesTest`, `reinitialiserBaseTest`, `creerClientTest`
 */
import { createServer } from "node:http";
import { afterEach, describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { creerApplication } from "../../../src/app.js";
import { calculerCumulPluies } from "../../../src/domain/meteo/index.js";
import { creerSourceQuotaRepository } from "../../../src/libs/db/source-quota.repository.js";
import { creerDepotCacheMeteo } from "../../../src/libs/db/weather-cache.repository.js";
import { creerServiceParametres } from "../../../src/services/config/parameters.service.js";
import { creerServicePurgeHistoriquePluies } from "../../../src/services/meteo/rain-history-purge.service.js";
import { creerServiceImportReferentiel } from "../../../src/services/referential/referential-import.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotMeteo } from "../../../src/types/weather-repository.types.js";
import {
  creerDependancesTest,
  decoupageRectangles,
} from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_12 = "2027-01-12";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";
const JOUR_16 = "2027-01-16";
const JOUR_17 = "2027-01-17";
const INSTANT_ETAPES = `${JOUR_15}T10:40:00.000${FUSEAU}`;
const AGE_MAX_HEURES = 6;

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

const ID_SOURCE = "src-previsions";
const ID_ZONE_1 = "Z1";
const ID_ZONE_2 = "Z2";
const ID_SENTIER = uuidTest("meteo24-sentier-critere-pluie");

/** Clés du catalogue des paramètres (`parameter-catalog-entries.config.ts`). */
const CLE_CONSERVATION = "METEO.duree_conservation_pluies_h";
/** Fenêtre des pluies récentes, commune au verdict et à la clarté (SPEC-METEO-05). */
const CLE_FENETRE = "CALC.fenetre_pluies_recentes_h";
const META_TEST = Object.freeze({ motif: "test-meteo24" });

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.meteo24@exemple.re",
  motDePasse: "Mafate-2027",
});

/** Heures initiales — Gherkin (début d'heure). */
const HEURES_INITIALES = Object.freeze([
  Object.freeze({ jour: JOUR_12, heure: 8, majJour: JOUR_12, majHeure: 8 }),
  Object.freeze({ jour: JOUR_12, heure: 9, majJour: JOUR_12, majHeure: 12 }),
  Object.freeze({ jour: JOUR_12, heure: 11, majJour: JOUR_12, majHeure: 6 }),
  Object.freeze({ jour: JOUR_14, heure: 8, majJour: JOUR_14, majHeure: 8 }),
  Object.freeze({ jour: JOUR_14, heure: 12, majJour: JOUR_14, majHeure: 12 }),
  Object.freeze({ jour: JOUR_15, heure: 9, majJour: JOUR_15, majHeure: 9 }),
]);

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type PluieStockee = {
  readonly zoneId: string;
  readonly debutIso: string;
  readonly pluieMm: number;
  readonly dateMiseAJour: string;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function creneau(jour: string, heure: number): string {
  return `${jour}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function instant(jour: string, hhMm: string): string {
  return `${jour}T${hhMm}:00.000${FUSEAU}`;
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (iso: string) => {
      courant = iso;
    },
  };
}

/** Valeur distincte par zone × heure ; 0 mm pour Z2 à 15/01 09h — Données. */
function pluiePour(zoneId: string, jour: string, heure: number): number {
  if (zoneId === ID_ZONE_2 && jour === JOUR_15 && heure === 9) return 0;
  const base = zoneId === ID_ZONE_1 ? 1.1 : 2.2;
  const jourOffset = jour === JOUR_12 ? 0 : jour === JOUR_14 ? 10 : 20;
  return Math.round((base + jourOffset + heure * 0.01) * 100) / 100;
}

function cleHeure(debutIso: string): string {
  const d = new Date(debutIso);
  const jj = d.toLocaleString("en-CA", {
    timeZone: "Indian/Reunion",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const hm = d.toLocaleString("en-GB", {
    timeZone: "Indian/Reunion",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  return `${jj} ${hm}`;
}

type Contexte = {
  horloge: HorlogePilotable;
  accesBdd: AccesBdd;
  depot: DepotMeteo;
  dependances: Record<string, unknown>;
  purger: () => Promise<{ supprimees: number }>;
  modifierConservation: (
    heures: number,
  ) => Promise<{ accepte: boolean; motif?: string }>;
  lirePluies: (zoneId: string) => Promise<readonly PluieStockee[]>;
  lirePrevisions: (
    zoneId: string,
  ) => Promise<readonly Record<string, unknown>[]>;
  fermer?: () => Promise<void>;
};

function resoudreDepot(
  dependances: Record<string, unknown>,
  accesBdd: AccesBdd,
): DepotMeteo {
  for (const cle of [
    "depotMeteo",
    "depotCacheMeteo",
    "weatherCacheRepository",
  ]) {
    const c = dependances[cle];
    if (c !== null && typeof c === "object") return c as DepotMeteo;
  }
  // DepotMeteo complet : cache + compteurs de quota, comme le service.
  return Object.freeze({
    ...creerDepotCacheMeteo({ accesBdd }),
    ...creerSourceQuotaRepository({ accesBdd }),
  });
}

async function preparerZones(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions', 'Prévisions et pluies horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );
  const emprises: ReadonlyArray<readonly [string, string]> = [
    [
      ID_ZONE_1,
      "MULTIPOLYGON(((55.20 -21.20, 55.35 -21.20, 55.35 -21.00, 55.20 -21.00, 55.20 -21.20)))",
    ],
    [
      ID_ZONE_2,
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

/**
 * Critère de pluie d'un sentier enregistré (réglage « critère d'un sentier »
 * du cas) : un sentier et un critère de cumul sur `periodeHeures`.
 */
async function enregistrerCritereSentier(
  accesBdd: AccesBdd,
  periodeHeures: number,
): Promise<void> {
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', 'Sentier critère pluie', $2::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SENTIER, INSTANT_ETAPES],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES ($1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromText('LINESTRING Z(55.25 -21.10 100, 55.26 -21.10 120)'), 4326),
       1000, 20, 0)
     ON CONFLICT (id) DO NOTHING`,
    [ID_SENTIER],
  );
  await accesBdd.query(`DELETE FROM critere_securite WHERE sentier_id = $1`, [
    ID_SENTIER,
  ]);
  await accesBdd.query(
    `INSERT INTO critere_securite (id, sentier_id, sensibilite, condition, zone_id, valide_recette)
     VALUES ($1, $2, 'pluie', $3::jsonb, $4, TRUE)`,
    [
      uuidTest(`meteo24-critere-${String(periodeHeures)}`),
      ID_SENTIER,
      JSON.stringify({
        donnee: "pluie",
        operateur: ">",
        seuil: 50,
        periodeHeures,
      }),
      ID_ZONE_1,
    ],
  );
}

async function insererPluiesInitiales(accesBdd: AccesBdd): Promise<void> {
  for (const zoneId of [ID_ZONE_1, ID_ZONE_2]) {
    for (const h of HEURES_INITIALES) {
      const debutIso = creneau(h.jour, h.heure);
      const majIso = creneau(h.majJour, h.majHeure);
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, $3, $4, $5::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE SET
           hauteur = EXCLUDED.hauteur,
           source = EXCLUDED.source,
           maj_le = EXCLUDED.maj_le`,
        [
          zoneId,
          debutIso,
          pluiePour(zoneId, h.jour, h.heure),
          ID_SOURCE,
          majIso,
        ],
      );
    }
  }
}

/** Prévisions 15/01 10h → 17/01 23h — Données (62 / zone). */
async function insererPrevisions(accesBdd: AccesBdd): Promise<void> {
  for (const zoneId of [ID_ZONE_1, ID_ZONE_2]) {
    const placeholders: string[] = [];
    const valeurs: unknown[] = [];
    let nbHeures = 0;
    for (const jour of [JOUR_15, JOUR_16, JOUR_17]) {
      const h0 = jour === JOUR_15 ? 10 : 0;
      for (let h = h0; h < 24; h += 1) {
        nbHeures += 1;
        const creneauIso = creneau(jour, h);
        for (const [typeDonnee, valeur] of [
          ["pluie", 1],
          ["temperature", 22],
        ] as const) {
          const idx = valeurs.length;
          placeholders.push(
            `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}::timestamptz)`,
          );
          valeurs.push(
            zoneId,
            creneauIso,
            typeDonnee,
            valeur,
            ID_SOURCE,
            INSTANT_ETAPES,
          );
        }
      }
    }
    expect(nbHeures).toBe(62);
    await accesBdd.query(
      `INSERT INTO serie_meteo (
         zone_id, creneau, type_donnee, valeur, source, maj_le
       ) VALUES ${placeholders.join(", ")}
       ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE SET
         valeur = EXCLUDED.valeur,
         source = EXCLUDED.source,
         maj_le = EXCLUDED.maj_le`,
      valeurs,
    );
  }
}

async function demarrerContexte(options: {
  conservationHeures: number;
  periodesCumul?: {
    verdict: number;
    clarte: number;
    critereSentier: number;
  };
  avecHttp?: boolean;
}): Promise<Contexte> {
  const horloge = creerHorlogePilotable(INSTANT_ETAPES);
  const periodes = options.periodesCumul ?? {
    verdict: 12,
    clarte: 12,
    critereSentier: 12,
  };

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageRectangles([
      { identifiant: ID_ZONE_1, emprise: [55.2, -21.2, 55.35, -21.0] },
      { identifiant: ID_ZONE_2, emprise: [55.35, -21.2, 55.5, -21.0] },
    ]),
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "pluies.duree_conservation": options.conservationHeures,
      "verdict.periode_pluie_heures": periodes.verdict,
      "clarte.periode_heures": periodes.clarte,
    }),
  }) as unknown as Record<string, unknown> & { accesBdd: AccesBdd };

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerZones(dependances.accesBdd);
  await enregistrerCritereSentier(
    dependances.accesBdd,
    periodes.critereSentier,
  );

  const depot = resoudreDepot(dependances, dependances.accesBdd);
  const servicePurge = creerServicePurgeHistoriquePluies({
    horloge,
    accesBdd: dependances.accesBdd,
    depotMeteo: depot,
    journaliseur: dependances.journaliseur as Parameters<
      typeof creerServicePurgeHistoriquePluies
    >[0]["journaliseur"],
    parametres: (dependances.parametres ??
      dependances.serviceParametres) as Parameters<
      typeof creerServicePurgeHistoriquePluies
    >[0]["parametres"],
  });
  const serviceParametres =
    (dependances.serviceParametres as ReturnType<
      typeof creerServiceParametres
    >) ??
    creerServiceParametres({
      accesBdd: dependances.accesBdd,
      horloge,
      journaliseur: dependances.journaliseur as Parameters<
        typeof creerServiceParametres
      >[0]["journaliseur"],
    });

  const purger = async (): Promise<{ supprimees: number }> => {
    const svc = servicePurge as {
      executer?: () => Promise<{ supprimees?: number } | number | void>;
      purger?: () => Promise<{ supprimees?: number } | number | void>;
      supprimerTropAnciennes?: () => Promise<
        { supprimees?: number } | number | void
      >;
    };
    const run = svc.executer ?? svc.purger ?? svc.supprimerTropAnciennes;
    if (typeof run !== "function") {
      throw new Error("point d'entrée purge manquant (SRV-SVC-022)");
    }
    const resultat = await run.call(svc);
    if (typeof resultat === "number") return { supprimees: resultat };
    if (resultat && typeof resultat === "object" && "supprimees" in resultat) {
      return { supprimees: Number(resultat.supprimees ?? 0) };
    }
    return { supprimees: 0 };
  };

  const modifierConservation = async (
    heures: number,
  ): Promise<{ accepte: boolean; motif?: string }> => {
    const svc = serviceParametres as unknown as {
      modifier?: (
        cle: string,
        valeur: unknown,
        meta?: unknown,
      ) => Promise<{ accepte?: boolean; ok?: boolean; motif?: string } | void>;
      mettreAJour?: (
        cle: string,
        valeur: unknown,
      ) => Promise<{ accepte?: boolean; ok?: boolean; motif?: string } | void>;
    };
    const fn = svc.modifier ?? svc.mettreAJour;
    if (typeof fn !== "function") {
      throw new Error("point d'entrée paramètres manquant (SRV-SVC-003)");
    }
    try {
      const r = await fn.call(svc, CLE_CONSERVATION, heures, {
        auteur: COMPTE_ADMIN.identifiant,
        motif: "test-meteo24",
      });
      if (r && typeof r === "object") {
        const accepte = r.accepte ?? r.ok ?? true;
        return { accepte: Boolean(accepte), motif: r.motif };
      }
      return { accepte: true };
    } catch (e) {
      return {
        accepte: false,
        motif: e instanceof Error ? e.message : String(e),
      };
    }
  };

  const lirePluies = async (
    zoneId: string,
  ): Promise<readonly PluieStockee[]> => {
    const resultat = await dependances.accesBdd.query(
      `SELECT zone_id, creneau AS debut_heure, hauteur AS pluie_mm, maj_le AS date_mise_a_jour
         FROM historique_pluie WHERE zone_id = $1
         ORDER BY creneau ASC`,
      [zoneId],
    );
    return Object.freeze(
      resultat.rows.map((r) =>
        gelerProfond({
          zoneId: String(r.zone_id),
          debutIso: String(r.debut_heure),
          pluieMm: Number(r.pluie_mm),
          dateMiseAJour: String(r.date_mise_a_jour),
        }),
      ),
    );
  };

  const lirePrevisions = async (
    zoneId: string,
  ): Promise<readonly Record<string, unknown>[]> => {
    const resultat = await dependances.accesBdd.query(
      `SELECT
         creneau,
         MAX(CASE WHEN type_donnee = 'pluie' THEN valeur END) AS pluie_mm,
         MAX(CASE WHEN type_donnee = 'temperature' THEN valeur END) AS temperature_c
       FROM serie_meteo
       WHERE zone_id = $1 AND type_donnee IN ('pluie', 'temperature')
       GROUP BY creneau
       ORDER BY creneau ASC`,
      [zoneId],
    );
    return Object.freeze(
      resultat.rows.map((r) => ({
        debutIso: String(r.creneau),
        pluieMm: Number(r.pluie_mm ?? 0),
        temperatureC: Number(r.temperature_c ?? 0),
      })),
    );
  };

  let fermer: (() => Promise<void>) | undefined;
  if (options.avecHttp) {
    const application = creerApplication(
      dependances as unknown as Parameters<typeof creerApplication>[0],
    );
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    fermer = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      });
  }

  return {
    horloge,
    accesBdd: dependances.accesBdd,
    depot,
    dependances,
    purger,
    modifierConservation,
    lirePluies,
    lirePrevisions,
    fermer,
  };
}

function heuresLocalesAttendues(
  liste: readonly { jour: string; heure: number }[],
): string[] {
  return liste.map((h) => cleHeure(creneau(h.jour, h.heure)));
}

function assertPluiesGardees(
  pluies: readonly PluieStockee[],
  zoneId: string,
  attendues: readonly { jour: string; heure: number }[],
): void {
  const cles = pluies.map((p) => cleHeure(p.debutIso)).sort();
  const attendu = heuresLocalesAttendues(attendues).sort();
  expect(cles, `zone ${zoneId} heures gardées`).toEqual(attendu);

  for (const h of attendues) {
    const debutIso = creneau(h.jour, h.heure);
    const p = pluies.find((x) => cleHeure(x.debutIso) === cleHeure(debutIso));
    expect(p, `${zoneId} ${h.jour} ${h.heure}h présente`).toBeDefined();
    expect(p!.pluieMm).toBe(pluiePour(zoneId, h.jour, h.heure));
    const majAttendue = HEURES_INITIALES.find(
      (x) => x.jour === h.jour && x.heure === h.heure,
    )!;
    expect(cleHeure(p!.dateMiseAJour)).toBe(
      cleHeure(creneau(majAttendue.majJour, majAttendue.majHeure)),
    );
  }
}

const GARDEES_72H = Object.freeze([
  Object.freeze({ jour: JOUR_12, heure: 11 }),
  Object.freeze({ jour: JOUR_14, heure: 8 }),
  Object.freeze({ jour: JOUR_14, heure: 12 }),
  Object.freeze({ jour: JOUR_15, heure: 9 }),
]);

const GARDEES_24H = Object.freeze([
  Object.freeze({ jour: JOUR_14, heure: 12 }),
  Object.freeze({ jour: JOUR_15, heure: 9 }),
]);

async function insererHistoriqueCompletLimite(
  accesBdd: AccesBdd,
): Promise<void> {
  // 12/01 09h → 15/01 10h inclus, 0,5 mm — Gherkin limite exacte.
  let jour = JOUR_12;
  let heure = 9;
  while (!(jour === JOUR_15 && heure === 11)) {
    await accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, $3, $4, $2::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE SET
         hauteur = EXCLUDED.hauteur,
         source = EXCLUDED.source,
         maj_le = EXCLUDED.maj_le`,
      [ID_ZONE_1, creneau(jour, heure), 0.5, ID_SOURCE],
    );
    heure += 1;
    if (heure >= 24) {
      heure = 0;
      if (jour === JOUR_12) jour = "2027-01-13";
      else if (jour === "2027-01-13") jour = JOUR_14;
      else jour = JOUR_15;
    }
  }
}

function premiereHeureGardee(pluies: readonly PluieStockee[]): string {
  const triees = [...pluies].sort(
    (a, b) => Date.parse(a.debutIso) - Date.parse(b.debutIso),
  );
  return cleHeure(triees[0]!.debutIso);
}

describe("CASE-METEO-24 — suppression des pluies trop anciennes", () => {
  const aFermer: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (aFermer.length > 0) {
      const f = aFermer.pop();
      if (f) await f();
    }
  });

  it("test_CASE_METEO_24_suppression_des_pluies_trop_anciennes", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBeTruthy();

    // ========== Trois étapes de purge — Gherkin ==========
    const ctx = await demarrerContexte({
      conservationHeures: 72,
      periodesCumul: { verdict: 12, clarte: 12, critereSentier: 12 },
    });
    await insererPluiesInitiales(ctx.accesBdd);
    await insererPrevisions(ctx.accesBdd);

    // Étape 1 — 72 h
    ctx.horloge.fixer(INSTANT_ETAPES);
    const r1 = await ctx.purger();
    expect(r1.supprimees, "étape 1 : 4 pluies (2 zones × 2)").toBe(4);
    for (const zoneId of [ID_ZONE_1, ID_ZONE_2]) {
      assertPluiesGardees(await ctx.lirePluies(zoneId), zoneId, GARDEES_72H);
      expect((await ctx.lirePrevisions(zoneId)).length, "62 prévisions").toBe(
        62,
      );
    }
    // 0 mm gardée (Z2 @ 15/01 09h)
    const z2 = await ctx.lirePluies(ID_ZONE_2);
    const zero = z2.find(
      (p) => cleHeure(p.debutIso) === cleHeure(creneau(JOUR_15, 9)),
    );
    expect(zero?.pluieMm).toBe(0);

    // Étape 2 — même durée, mêmes pluies (0 suppression)
    const r2 = await ctx.purger();
    expect(r2.supprimees, "étape 2 : 0").toBe(0);
    for (const zoneId of [ID_ZONE_1, ID_ZONE_2]) {
      assertPluiesGardees(await ctx.lirePluies(zoneId), zoneId, GARDEES_72H);
    }

    // Étape 3 — conservation → 24 h sans redémarrage
    const mod = await ctx.modifierConservation(24);
    expect(mod.accepte, "passage à 24 h accepté (périodes cumul = 12 h)").toBe(
      true,
    );
    const r3 = await ctx.purger();
    expect(r3.supprimees, "étape 3 : 4 pluies").toBe(4);
    for (const zoneId of [ID_ZONE_1, ID_ZONE_2]) {
      assertPluiesGardees(await ctx.lirePluies(zoneId), zoneId, GARDEES_24H);
      expect((await ctx.lirePrevisions(zoneId)).length).toBe(62);
    }

    // ========== Limite exacte P-20 ==========
    await reinitialiserBaseTest(ctx.accesBdd);
    await preparerZones(ctx.accesBdd);
    expect((await ctx.modifierConservation(72)).accepte).toBe(true);
    // Périodes de cumul à 72 h pour toutes les utilisations (Données).
    const svcParam = ctx.dependances.serviceParametres as {
      modifier: (c: string, v: unknown, meta: unknown) => Promise<unknown>;
    };
    await svcParam.modifier(CLE_FENETRE, 72, META_TEST);
    await enregistrerCritereSentier(ctx.accesBdd, 72);
    await insererHistoriqueCompletLimite(ctx.accesBdd);

    const limites = Object.freeze([
      Object.freeze({
        horloge: "10:40",
        premiere: cleHeure(creneau(JOUR_12, 10)),
      }),
      Object.freeze({
        horloge: "10:59",
        premiere: cleHeure(creneau(JOUR_12, 10)),
      }),
      Object.freeze({
        horloge: "11:00",
        premiere: cleHeure(creneau(JOUR_12, 10)),
      }),
      Object.freeze({
        horloge: "11:01",
        premiere: cleHeure(creneau(JOUR_12, 11)),
      }),
    ]);

    for (const lim of limites) {
      ctx.horloge.fixer(instant(JOUR_15, lim.horloge));
      await ctx.purger();
      const pluies = await ctx.lirePluies(ID_ZONE_1);
      expect(premiereHeureGardee(pluies), `limite @ ${lim.horloge}`).toBe(
        lim.premiere,
      );

      const cumul = calculerCumulPluies(
        gelerProfond({
          zoneId: ID_ZONE_1,
          instantIso: instant(JOUR_15, lim.horloge),
          dureeHeures: 72,
          ageMaxHeures: AGE_MAX_HEURES,
          fuseau: FUSEAU_REUNION,
          historiques: Object.freeze({ [ID_ZONE_1]: pluies }),
        }),
      ) as { disponible?: boolean; cumulMm?: number; cumul?: number };
      expect(cumul.disponible ?? true).toBe(true);
      expect(cumul.cumulMm ?? cumul.cumul).toBe(36);
    }

    // ========== Durée trop courte P-21 ==========
    const reglagesDepart = Object.freeze({
      conservation: 72,
      verdict: 48,
      clarte: 24,
      critereSentier: 60,
    });

    // n°1 — conservation 60 h acceptée
    const ctxP21 = await demarrerContexte({
      conservationHeures: reglagesDepart.conservation,
      periodesCumul: {
        verdict: reglagesDepart.verdict,
        clarte: reglagesDepart.clarte,
        critereSentier: reglagesDepart.critereSentier,
      },
      avecHttp: true,
    });
    if (ctxP21.fermer) aFermer.push(ctxP21.fermer);
    await insererPluiesInitiales(ctxP21.accesBdd);
    const pluiesAvant = (await ctxP21.lirePluies(ID_ZONE_1)).length;

    const n1 = await ctxP21.modifierConservation(60);
    expect(n1.accepte, "n°1 conservation 60 h").toBe(true);

    // n°2 — conservation 59 h refusée ; anciens réglages gardés
    const n2 = await ctxP21.modifierConservation(59);
    expect(n2.accepte, "n°2 conservation 59 h refusée").toBe(false);
    expect(String(n2.motif ?? "")).toMatch(/60|conservation|critère|critere/i);
    expect((await ctxP21.lirePluies(ID_ZONE_1)).length).toBe(pluiesAvant);

    // n°3 — période verdict 73 h refusée
    const svc = ctxP21.dependances.serviceParametres as {
      modifier: (
        cle: string,
        valeur: unknown,
        meta?: unknown,
      ) => Promise<{ accepte?: boolean; ok?: boolean; motif?: string }>;
    };
    let n3Accepte = true;
    let n3Motif = "";
    try {
      const r = await svc.modifier(CLE_FENETRE, 73, META_TEST);
      n3Accepte = Boolean(r?.accepte ?? r?.ok ?? false);
      n3Motif = String(r?.motif ?? "");
    } catch (e) {
      n3Accepte = false;
      n3Motif = e instanceof Error ? e.message : String(e);
    }
    expect(n3Accepte, "n°3 verdict 73 h refusé").toBe(false);
    expect(n3Motif).toMatch(/72|conservation|verdict/i);
    expect((await ctxP21.lirePluies(ID_ZONE_1)).length).toBe(pluiesAvant);

    // n°4 — clarté 73 h au démarrage : application ne démarre pas
    // Réglages incorrects préparés en base avant le démarrage (Données), puis
    // contrôle des paramètres du démarrage (`src/index.ts`), qui précède
    // l'ouverture du serveur. Les réglages acceptés sont remis ensuite.
    const fenetreAvant = await ctxP21.accesBdd.query<{ valeur: unknown }>(
      `SELECT valeur FROM parametre WHERE cle = $1`,
      [CLE_FENETRE],
    );
    await ctxP21.accesBdd.query(
      `UPDATE parametre SET valeur = '73'::jsonb WHERE cle = $1`,
      [CLE_FENETRE],
    );
    let demarrageOk = true;
    let motifDemarrage = "";
    try {
      await (
        ctxP21.dependances.serviceParametres as {
          controlerCompletudeAuDemarrage: () => Promise<unknown>;
        }
      ).controlerCompletudeAuDemarrage();
    } catch (e) {
      demarrageOk = false;
      motifDemarrage = e instanceof Error ? e.message : String(e);
    }
    await ctxP21.accesBdd.query(
      `UPDATE parametre SET valeur = $2::jsonb WHERE cle = $1`,
      [CLE_FENETRE, JSON.stringify(fenetreAvant.rows[0]?.valeur)],
    );
    expect(demarrageOk, "n°4 démarrage refusé").toBe(false);
    expect(motifDemarrage).toMatch(/clarte|clarté|conservation|73/i);

    // n°5 / n°6 — critère sentier à l'import
    const serviceImport =
      (ctxP21.dependances.serviceImportReferentiel as {
        importer?: (
          d: unknown,
        ) => Promise<{ accepte?: boolean; ok?: boolean; motif?: string }>;
      }) ??
      creerServiceImportReferentiel({
        accesBdd: ctxP21.accesBdd,
        horloge: ctxP21.horloge,
        journaliseur: ctxP21.dependances.journaliseur as Parameters<
          typeof creerServiceImportReferentiel
        >[0]["journaliseur"],
      });

    const importerCritere = async (
      periodeH: number,
    ): Promise<{ accepte: boolean; motif: string }> => {
      try {
        const r = await serviceImport.importer!(
          gelerProfond({
            sentiers: [
              {
                id: ID_SENTIER,
                // Seuls les sentiers du panel pilote portent des critères (R-19).
                estPanelPilote: true,
                criteres: [
                  {
                    identifiant: "pluie-recente",
                    donnee: "pluie",
                    periodeHeures: periodeH,
                    zoneId: ID_ZONE_1,
                  },
                ],
              },
            ],
          }),
        );
        return {
          accepte: Boolean(r?.accepte ?? r?.ok ?? true),
          motif: String(r?.motif ?? ""),
        };
      } catch (e) {
        return {
          accepte: false,
          motif: e instanceof Error ? e.message : String(e),
        };
      }
    };

    // Remettre conservation à 72 pour n°5/6 (après n°1 qui l'a mise à 60).
    await ctxP21.modifierConservation(72);

    const n5 = await importerCritere(72);
    expect(n5.accepte, "n°5 critère 72 h accepté").toBe(true);

    const n6 = await importerCritere(73);
    expect(n6.accepte, "n°6 critère 73 h refusé").toBe(false);
    expect(n6.motif).toMatch(/72|conservation|critère|critere|73/i);
    expect((await ctxP21.lirePluies(ID_ZONE_1)).length).toBe(pluiesAvant);

    // Aucun refus n'a supprimé de pluie — Gherkin.
    expect((await ctxP21.lirePluies(ID_ZONE_2)).length).toBe(pluiesAvant);
    void ctx.depot;
  });
});
