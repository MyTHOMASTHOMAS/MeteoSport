/**
 * CASE-METEO-19 — Pluies reçues conservées par zone et par heure
 * (SPEC-METEO-05 AC-1, R-10 ; ADR-005 point 4, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : service de collecte +
 * `Horloge` pilotable + `SourceSimulee` + dépôt / service interne +
 * `db-test` (TZ=UTC) ; lectures sans route écran ; redémarrage même base.
 *
 * Frontière : cumul → METEO-20 ; heure absente / trop ancienne → METEO-21 ;
 * non-affichage → METEO-22 ; ordre / dates → METEO-23 ; purge → METEO-24 ;
 * zone retirée → METEO-42.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceCollecteMeteo` ← SRV-SVC-021
 *   `weather-collection.service.ts` (`signature-server-services.md`)
 * - `creerDepotCacheMeteo` ← SRV-LIB-013
 *   `weather-cache.repository.ts` (`signature-server-libs.md`)
 * - `Horloge` / `SourceExterne` / `DepotMeteo`
 *   ← SRV-TYP-001, 008, 006 (`signature-server-fondations.md`)
 * - Helpers `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { afterEach, describe, expect, it } from "vitest";

import { creerSourceQuotaRepository } from "../../../src/libs/db/source-quota.repository.js";
import { creerDepotCacheMeteo } from "../../../src/libs/db/weather-cache.repository.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotMeteo } from "../../../src/types/weather-repository.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const AGE_MAX_HEURES = 6;
const DUREE_CONSERVATION_HEURES = 72;

const ID_ZONE_A = "A";
const ID_ZONE_B = "B";
const ID_SOURCE = "src-previsions-meteo19";

/** Début de l'heure de 09h00 en UTC — Résultat attendu. */
const DEBUT_09H_UTC = "2027-01-15T05:00:00.000Z";

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  readonly id: string;
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
  collecter: (secteur: { zoneId?: string; id?: string }) => Promise<unknown>;
};

/** Pluie attendue pour un créneau, ou absence. */
type AttentePluie =
  | { readonly presente: false }
  | {
      readonly presente: true;
      readonly pluieMm: number;
      readonly majHhMm: string;
    };

type AttenteLecture = {
  readonly horloge: string;
  readonly parZone: Readonly<
    Record<string, Readonly<Record<string, AttentePluie>>>
  >;
  /** Nombre de pluies présentes (toutes zones) — Résultat attendu. */
  readonly nbPluies: number;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function instant(hhMm: string): string {
  return `${JOUR}T${hhMm}:00.000${FUSEAU}`;
}

function creneau(heure: number): string {
  const hh = String(heure).padStart(2, "0");
  return `${JOUR}T${hh}:00:00.000${FUSEAU}`;
}

function absente(): AttentePluie {
  return Object.freeze({ presente: false as const });
}

function presente(pluieMm: number, majHhMm: string): AttentePluie {
  return Object.freeze({
    presente: true as const,
    pluieMm,
    majHhMm,
  });
}

/**
 * Deux collectes — Gherkin / Données.
 * « aucune » = heure absente de la réponse (pas 0).
 * Autres mesures présentes à chaque heure reçue.
 */
const COLLECTES = Object.freeze([
  Object.freeze({
    reception: "09:05",
    maj: "09:00",
    zones: Object.freeze({
      A: Object.freeze({
        9: 1,
        10: 2,
        11: 3,
      }),
      B: Object.freeze({
        9: 0,
        10: 5,
        // 11 absente
      }),
    }),
  }),
  Object.freeze({
    reception: "10:05",
    maj: "10:00",
    zones: Object.freeze({
      A: Object.freeze({
        // 9 absente
        10: 4,
        11: 6,
      }),
      B: Object.freeze({
        // 9 absente
        10: 7,
        // 11 absente
      }),
    }),
  }),
]);

/** Lectures Gherkin (heures terminées uniquement). */
const LECTURES: readonly AttenteLecture[] = Object.freeze([
  Object.freeze({
    horloge: "09:59",
    nbPluies: 0,
    parZone: Object.freeze({
      A: Object.freeze({
        "09:00": absente(),
        "10:00": absente(),
        "11:00": absente(),
      }),
      B: Object.freeze({
        "09:00": absente(),
        "10:00": absente(),
        "11:00": absente(),
      }),
    }),
  }),
  Object.freeze({
    horloge: "10:10",
    nbPluies: 2,
    parZone: Object.freeze({
      A: Object.freeze({
        "09:00": presente(1, "09:00"),
        "10:00": absente(),
        "11:00": absente(),
      }),
      B: Object.freeze({
        "09:00": presente(0, "09:00"),
        "10:00": absente(),
        "11:00": absente(),
      }),
    }),
  }),
  Object.freeze({
    horloge: "11:10",
    nbPluies: 4,
    parZone: Object.freeze({
      A: Object.freeze({
        "09:00": presente(1, "09:00"),
        "10:00": presente(4, "10:00"),
        "11:00": absente(),
      }),
      B: Object.freeze({
        "09:00": presente(0, "09:00"),
        "10:00": presente(7, "10:00"),
        "11:00": absente(),
      }),
    }),
  }),
  Object.freeze({
    horloge: "12:10",
    nbPluies: 5,
    parZone: Object.freeze({
      A: Object.freeze({
        "09:00": presente(1, "09:00"),
        "10:00": presente(4, "10:00"),
        "11:00": presente(6, "10:00"),
      }),
      B: Object.freeze({
        "09:00": presente(0, "09:00"),
        "10:00": presente(7, "10:00"),
        "11:00": absente(),
      }),
    }),
  }),
]);

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (iso: string) => {
      courant = iso;
    },
  };
}

/** Prévisions d'une zone pour une collecte — Données (autres mesures présentes). */
function previsionsZone(
  pluiesParHeure: Readonly<Record<number, number>>,
): readonly Record<string, unknown>[] {
  const heures: Record<string, unknown>[] = [];
  for (const [hStr, pluieMm] of Object.entries(pluiesParHeure)) {
    const h = Number(hStr);
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        heure: `${String(h).padStart(2, "0")}:00`,
        pluieMm,
        temperatureC: 20 + h,
        ventMoyenKmh: 10 + h,
        rafalesKmh: 15 + h,
        ensoleillement: h,
      }),
    );
  }
  return Object.freeze(heures);
}

function creerSourceSimulee(): SourceSimulee {
  const source: SourceSimulee = {
    id: ID_SOURCE,
    typeDonnee: "previsions",
    payload: null,
    dateMaj: instant("09:00"),
    dateReception: instant("09:05"),
    repondre(payload, dateMaj, dateReception) {
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const payload = source.payload as Record<string, unknown> | null;
      const parZone =
        payload && typeof payload === "object" ? payload[zoneId] : undefined;
      if (parZone === undefined || parZone === null) {
        return Promise.reject<never>(
          Object.assign(new Error(`zone inconnue ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: parZone,
          }),
        }),
      );
    },
  };
  return source;
}

type ContexteServices = {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  accesBdd: AccesBdd;
  depot: DepotMeteo;
  dependances: Record<string, unknown>;
  collecterMaintenant: () => Promise<void>;
  lireHistoriqueHeuresTerminees: (
    zoneId: string,
  ) => Promise<readonly Record<string, unknown>[]>;
};

async function preparerZones(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions', 'Prévisions horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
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

function resoudreDepot(
  dependances: Record<string, unknown>,
  accesBdd: AccesBdd,
): DepotMeteo {
  const candidats = [
    dependances.depotMeteo,
    dependances.depotCacheMeteo,
    dependances.weatherCacheRepository,
    dependances.depotHistoriquePluies,
  ];
  for (const c of candidats) {
    if (c !== null && typeof c === "object") {
      return c as DepotMeteo;
    }
  }
  // DepotMeteo complet : cache + compteurs de quota, comme le service.
  return Object.freeze({
    ...creerDepotCacheMeteo({ accesBdd }),
    ...creerSourceQuotaRepository({ accesBdd }),
  });
}

function extraireListeHistorique(brut: unknown): Record<string, unknown>[] {
  if (Array.isArray(brut)) {
    return brut as Record<string, unknown>[];
  }
  if (brut !== null && typeof brut === "object") {
    const o = brut as Record<string, unknown>;
    for (const cle of [
      "heures",
      "pluies",
      "creneaux",
      "historique",
      "entrees",
      "items",
    ]) {
      if (Array.isArray(o[cle])) {
        return o[cle] as Record<string, unknown>[];
      }
    }
  }
  return [];
}

/** Durée d'une heure (ms). */
const MS_HEURE = 3_600_000;

/**
 * Lit l'historique des heures terminées par le port `lireHistoriquePluies`
 * (SRV-TYP-006) : fin exclue au début de l'heure courante, si bien qu'une
 * heure n'est lue qu'une fois terminée (l'heure de 09h00 finit à 10h00). Le
 * fuseau de La Réunion (UTC+4) est aligné sur l'heure pleine UTC.
 *
 * @param depot - Dépôt météo.
 * @param zoneId - Zone lue.
 * @param horloge - Horloge injectée.
 * @returns Les pluies des heures terminées.
 */
async function lireViaDepot(
  depot: DepotMeteo,
  zoneId: string,
  horloge: Horloge,
): Promise<readonly Record<string, unknown>[]> {
  const maintenant = horloge.maintenant().getTime();
  const debutHeureCourante = new Date(maintenant - (maintenant % MS_HEURE));
  const releves = await depot.lireHistoriquePluies(zoneId, {
    jusqua: debutHeureCourante,
  });
  return Object.freeze(extraireListeHistorique(releves.map((r) => ({ ...r }))));
}

/**
 * Découpage météo du test : les zones collectées sont celles du découpage
 * courant (`SPEC-METEO-01`), avec les emprises insérées en base.
 *
 * @returns Le découpage GeoJSON.
 */
function decoupageTest(): unknown {
  const rectangle = (
    lonMin: number,
    latMin: number,
    lonMax: number,
    latMax: number,
  ) => ({
    type: "MultiPolygon",
    coordinates: [
      [
        [
          [lonMin, latMin],
          [lonMax, latMin],
          [lonMax, latMax],
          [lonMin, latMax],
          [lonMin, latMin],
        ],
      ],
    ],
  });
  return {
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        properties: {
          identifiant: ID_ZONE_A,
          nom: ID_ZONE_A,
          type: "secteur_altitude",
        },
        geometry: rectangle(55.2, -21.2, 55.35, -21.0),
      },
      {
        type: "Feature",
        properties: {
          identifiant: ID_ZONE_B,
          nom: ID_ZONE_B,
          type: "secteur_altitude",
        },
        geometry: rectangle(55.35, -21.2, 55.5, -21.0),
      },
    ],
  };
}

async function demarrerServices(options: {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  accesBddExistant?: AccesBdd;
  reinitialiser?: boolean;
}): Promise<ContexteServices> {
  const { horloge, source } = options;

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageTest(),
    accesBdd: options.accesBddExistant,
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "pluies.duree_conservation": DUREE_CONSERVATION_HEURES,
      "pluies.durée_conservation": DUREE_CONSERVATION_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as Record<string, unknown> & { accesBdd: AccesBdd };

  if (options.reinitialiser !== false && !options.accesBddExistant) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerZones(dependances.accesBdd);
  }

  const depot = resoudreDepot(dependances, dependances.accesBdd);

  const depsCollecte = {
    horloge: dependances.horloge ?? horloge,
    configValidee: dependances.configValidee,
    registreSources: dependances.registreSources ?? [source],
    accesBdd: dependances.accesBdd,
    depotMeteo: depot,
    journaliseur: dependances.journaliseur,
  };

  const serviceCollecte = creerServiceCollecteMeteo(
    depsCollecte as unknown as Parameters<typeof creerServiceCollecteMeteo>[0],
  );

  const collecterMaintenant = async (): Promise<void> => {
    const svc = serviceCollecte as unknown as {
      collecterMaintenant?: () => Promise<void>;
      collecter?: () => Promise<void>;
      executer?: () => Promise<void>;
    };
    if (typeof svc.collecterMaintenant === "function") {
      await svc.collecterMaintenant();
      return;
    }
    if (typeof svc.collecter === "function") {
      await svc.collecter();
      return;
    }
    if (typeof svc.executer === "function") {
      await svc.executer();
      return;
    }
    throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
  };

  return {
    horloge,
    source,
    accesBdd: dependances.accesBdd,
    depot,
    dependances,
    collecterMaintenant,
    lireHistoriqueHeuresTerminees: (zoneId: string) =>
      lireViaDepot(depot, zoneId, horloge),
  };
}

function champ(
  objet: Record<string, unknown> | null,
  cles: readonly string[],
): unknown {
  if (!objet) return undefined;
  for (const cle of cles) {
    if (cle in objet) return objet[cle];
  }
  return undefined;
}

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  if (typeof valeur === "string" && valeur.trim() !== "") {
    const n = Number(valeur);
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function chaine(valeur: unknown): string | null {
  if (typeof valeur === "string" && valeur.length > 0) return valeur;
  // Le dépôt (DepotMeteo) renvoie les instants en Date.
  if (valeur instanceof Date) return valeur.toISOString();
  return null;
}

/** Extrait HH:mm en heure de La Réunion depuis une date ISO / Date. */
function hhMmReunion(valeur: unknown): string | null {
  if (valeur === null || valeur === undefined) return null;
  if (valeur instanceof Date) {
    return valeur.toLocaleString("en-GB", {
      timeZone: "Indian/Reunion",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  const s = enTexte(valeur);
  const mFuseau = s.match(/T(\d{2}:\d{2}).*(?:\+04:00|Indian\/Reunion)/);
  if (mFuseau?.[1]) return mFuseau[1];
  const mUtc = s.match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
  if (mUtc) {
    const d = new Date(
      s.endsWith("Z") || /[+-]\d{2}:\d{2}$/.test(s) ? s : `${s}Z`,
    );
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString("en-GB", {
        timeZone: "Indian/Reunion",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      });
    }
  }
  const mSimple = s.match(/(\d{2}:\d{2})/);
  return mSimple?.[1] ?? null;
}

function debutCreneauEntree(entree: Record<string, unknown>): string | null {
  return chaine(
    champ(entree, [
      "debutIso",
      "heureDebut",
      "creneau",
      "debut",
      "heure",
      "dateHeure",
    ]),
  );
}

function pluieEntree(entree: Record<string, unknown>): number | null {
  return nombre(
    champ(entree, ["pluieMm", "pluie", "precipitationMm", "valeur", "hauteur"]),
  );
}

function majEntree(entree: Record<string, unknown>): string | null {
  return chaine(
    champ(entree, [
      "majLe",
      "dateMiseAJour",
      "miseAJour",
      "updatedAt",
      "dateMaj",
      "majProducteur",
    ]),
  );
}

function zoneEntree(entree: Record<string, unknown>): string | null {
  return chaine(champ(entree, ["zoneId", "zone", "identifiantZone", "idZone"]));
}

function trouverCreneau(
  historique: readonly Record<string, unknown>[],
  zoneId: string,
  hhMm: string,
): Record<string, unknown> | null {
  for (const entree of historique) {
    const z = zoneEntree(entree);
    if (z !== null && z !== zoneId) continue;
    const debut = debutCreneauEntree(entree);
    if (!debut) continue;
    const heure = hhMmReunion(debut);
    if (heure === hhMm) return entree;
  }
  return null;
}

function preparerPayloadCollecte(
  collecte: (typeof COLLECTES)[number],
): Record<string, unknown> {
  return gelerProfond({
    A: previsionsZone(collecte.zones.A),
    B: previsionsZone(collecte.zones.B),
  });
}

async function verifierLecture(
  ctx: ContexteServices,
  lecture: AttenteLecture,
): Promise<void> {
  ctx.horloge.fixer(instant(lecture.horloge));

  const histA = await ctx.lireHistoriqueHeuresTerminees(ID_ZONE_A);
  const histB = await ctx.lireHistoriqueHeuresTerminees(ID_ZONE_B);

  // Isolation des zones : aucune entrée de B dans A et inversement.
  for (const e of histA) {
    const z = zoneEntree(e);
    if (z !== null) {
      expect(z, `horloge ${lecture.horloge} : zone A non mélangée`).toBe(
        ID_ZONE_A,
      );
    }
  }
  for (const e of histB) {
    const z = zoneEntree(e);
    if (z !== null) {
      expect(z, `horloge ${lecture.horloge} : zone B non mélangée`).toBe(
        ID_ZONE_B,
      );
    }
  }

  let nbPresentes = 0;

  for (const zoneId of [ID_ZONE_A, ID_ZONE_B] as const) {
    const historique = zoneId === ID_ZONE_A ? histA : histB;
    const attentes = lecture.parZone[zoneId]!;

    for (const [hhMm, attente] of Object.entries(attentes)) {
      const entree = trouverCreneau(historique, zoneId, hhMm);

      if (!attente.presente) {
        expect(
          entree,
          `horloge ${lecture.horloge} zone ${zoneId} ${hhMm} : absente`,
        ).toBeNull();
        continue;
      }

      expect(
        entree,
        `horloge ${lecture.horloge} zone ${zoneId} ${hhMm} : présente`,
      ).not.toBeNull();
      nbPresentes += 1;

      const pluie = pluieEntree(entree!);
      expect(
        pluie,
        `horloge ${lecture.horloge} zone ${zoneId} ${hhMm} : pluieMm`,
      ).toBe(attente.pluieMm);

      const maj = majEntree(entree!);
      expect(
        maj,
        `horloge ${lecture.horloge} zone ${zoneId} ${hhMm} : date MAJ`,
      ).not.toBeNull();
      expect(
        hhMmReunion(maj),
        `horloge ${lecture.horloge} zone ${zoneId} ${hhMm} : MAJ ${attente.majHhMm}`,
      ).toBe(attente.majHhMm);

      const debut = debutCreneauEntree(entree!);
      expect(debut).not.toBeNull();
      // Date complète du créneau (jour 15/01/2027).
      expect(String(debut)).toContain(JOUR);

      // 09h00 La Réunion = 05h00 UTC (Résultat attendu) — pas une heure locale stockée en UTC.
      if (hhMm === "09:00") {
        const debutDate = new Date(String(debut));
        expect(
          debutDate.toISOString(),
          `créneau 09h00 stocké en UTC (05h00), pas en heure Réunion`,
        ).toBe(DEBUT_09H_UTC);
      }
    }
  }

  expect(
    nbPresentes,
    `horloge ${lecture.horloge} : nombre de pluies (Résultat attendu)`,
  ).toBe(lecture.nbPluies);
}

describe("CASE-METEO-19 — pluies conservées par zone et par heure", () => {
  let ctx: ContexteServices | undefined;

  afterEach(() => {
    ctx = undefined;
  });

  it("test_CASE_METEO_19_pluies_conservees_par_zone_et_par_heure", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const horloge = creerHorlogePilotable(instant("09:00"));
    const source = creerSourceSimulee();

    ctx = await demarrerServices({
      horloge,
      source,
      reinitialiser: true,
    });

    // Étant donné : zones A et B, sans aucune pluie conservée à 09h00.
    horloge.fixer(instant("09:00"));
    const histInitialA = await ctx.lireHistoriqueHeuresTerminees(ID_ZONE_A);
    const histInitialB = await ctx.lireHistoriqueHeuresTerminees(ID_ZONE_B);
    expect(histInitialA.length, "aucune pluie A à 09h00").toBe(0);
    expect(histInitialB.length, "aucune pluie B à 09h00").toBe(0);

    // Première collecte 09h05 (mise à jour 09h00) — via le service, pas d'INSERT direct.
    const c1 = COLLECTES[0]!;
    horloge.fixer(instant(c1.reception));
    source.repondre(
      preparerPayloadCollecte(c1),
      instant(c1.maj),
      instant(c1.reception),
    );
    await ctx.collecterMaintenant();

    // Lecture 09h59 — aucune heure terminée (09h finit à 10h00).
    await verifierLecture(ctx, LECTURES[0]!);

    // Seconde collecte 10h05 (mise à jour 10h00) ; aucune collecte ensuite.
    const c2 = COLLECTES[1]!;
    horloge.fixer(instant(c2.reception));
    source.repondre(
      preparerPayloadCollecte(c2),
      instant(c2.maj),
      instant(c2.reception),
    );
    await ctx.collecterMaintenant();

    // Lecture 10h10 — seule 09h00 terminée (1 mm A / 0 mm B, MAJ 09h00).
    await verifierLecture(ctx, LECTURES[1]!);

    // Lecture 11h10 — 09h + 10h (4 mm remplace 2 mm ; 7 mm remplace 5 mm).
    await verifierLecture(ctx, LECTURES[2]!);

    // Redémarrage entre 11h10 et 12h10 : même base, aucune donnée en mémoire.
    const accesBdd = ctx.accesBdd;
    ctx = await demarrerServices({
      horloge,
      source,
      accesBddExistant: accesBdd,
      reinitialiser: false,
    });

    // Lecture 12h10 — 11h00 de A disponible (6 mm, MAJ 10h00) malgré l'absence de nouvelle collecte.
    await verifierLecture(ctx, LECTURES[3]!);

    // 0 mm distinct d'absent : B à 09h00 = 0 ; B à 11h00 toujours absente.
    const histBFinal = await ctx.lireHistoriqueHeuresTerminees(ID_ZONE_B);
    const b09 = trouverCreneau(histBFinal, ID_ZONE_B, "09:00");
    const b11 = trouverCreneau(histBFinal, ID_ZONE_B, "11:00");
    expect(pluieEntree(b09!)).toBe(0);
    expect(b11, "pluie B 11h00 jamais reçue ≠ 0").toBeNull();
  });
});
