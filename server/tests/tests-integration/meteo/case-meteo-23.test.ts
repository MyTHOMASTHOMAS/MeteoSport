/**
 * CASE-METEO-23 — Début de l'historique et donnée la plus récente
 * (SPEC-METEO-05 AC-5, cas limites 2 et 3 ; P-11 ; R-07, R-10 ;
 * ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : collecte SRV-SVC-021 +
 * dépôt SRV-LIB-013 + moteur `calculerCumulPluies` SRV-DOM-012 ;
 * `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC).
 *
 * Frontière : multi-zones → METEO-19 ; cumul complet → METEO-20 ;
 * trou / trop ancienne → METEO-21 ; date affichée → METEO-43/44 ;
 * fréquence → METEO-05 ; zone remplacée → METEO-42.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceCollecteMeteo` ← SRV-SVC-021
 *   (`signature-server-services.md`)
 * - `creerDepotCacheMeteo` ← SRV-LIB-013
 *   (`signature-server-libs.md`)
 * - `calculerCumulPluies` ← SRV-DOM-016 → SRV-DOM-012
 *   (`signature-server-domain.md`)
 * - `Horloge` / `SourceExterne` / `DepotMeteo`
 *   ← SRV-TYP-001, 008, 006 (`signature-server-fondations.md`)
 * - `FUSEAU_REUNION` ← SHD-CST-007 (`signature-shared.md`)
 * - Helpers `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { afterEach, describe, expect, it } from "vitest";

import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { calculerCumulPluies } from "../../../src/domain/meteo/index.js";
import { creerSourceQuotaRepository } from "../../../src/libs/db/source-quota.repository.js";
import { creerDepotCacheMeteo } from "../../../src/libs/db/weather-cache.repository.js";
import { resoudreMajLe } from "../../../src/services/meteo/weather-collection-persist.service.js";
import { persisterPrevisionsEtPluies } from "../../../src/services/meteo/weather-collection-previsions.service.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotMeteo } from "../../../src/types/weather-repository.types.js";
import type {
  ReponseSourceDatee,
  SecteurCollecte,
  SourceExterne,
} from "../../../src/types/weather-source.types.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";
const AGE_MAX_HEURES = 6;
const DUREE_CONSERVATION_HEURES = 72;
const PLUIE_BASE_MM = 0.5;

const ID_ZONE = "Z1";
const ID_SOURCE = "src-previsions-meteo23";

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  payload: unknown;
  dateMaj: string | null;
  dateReception: string;
  sansDateProducteur: boolean;
  repondre: (
    payload: unknown,
    dateMaj: string | null,
    dateReception: string,
  ) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type AttenteCumulDebut =
  | {
      readonly horloge: string;
      readonly dureeHeures: number;
      readonly disponible: false;
    }
  | {
      readonly horloge: string;
      readonly dureeHeures: number;
      readonly disponible: true;
      readonly cumulMm: number;
    };

type ReponseMemeHeure = {
  readonly recueA: string;
  readonly maj: string | null;
  readonly pluieMm: number;
};

type SituationMemeHeure = {
  readonly n: number;
  readonly reponses: readonly ReponseMemeHeure[];
  readonly dateGardee: string;
  readonly cumulMm: number;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function instant(jour: string, hhMm: string): string {
  return `${jour}T${hhMm}:00.000${FUSEAU}`;
}

function creneau(jour: string, heure: number): string {
  return instant(jour, `${String(heure).padStart(2, "0")}:00`);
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

function creerSourceSimulee(): SourceSimulee {
  const source: SourceSimulee = {
    id: ID_SOURCE,
    typeDonnee: "previsions",
    payload: null,
    dateMaj: null,
    dateReception: instant(JOUR_14, "10:05"),
    sansDateProducteur: false,
    repondre(payload, dateMaj, dateReception) {
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
      source.sansDateProducteur = dateMaj === null;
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
        return Promise.reject(
          Object.assign(new Error(`zone ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      const reponse: Record<string, unknown> = {
        dateReception: source.dateReception,
        natureDate: source.sansDateProducteur ? "reception" : "producteur",
        donnees: Object.freeze({
          zoneId,
          previsionsHoraires: parZone,
        }),
      };
      if (source.dateMaj !== null) {
        reponse.dateMiseAJour = source.dateMaj;
      }
      return Promise.resolve(Object.freeze(reponse));
    },
  };
  return source;
}

/**
 * Contenu collecte — Données : heure de MAJ + 3 suivantes, sans heure passée.
 * Pluie 0,5 mm à chaque heure.
 */
function previsionsCollecte(
  jourMaj: string,
  heureMaj: number,
): readonly Record<string, unknown>[] {
  const heures: Record<string, unknown>[] = [];
  for (let i = 0; i < 4; i += 1) {
    let jour = jourMaj;
    let h = heureMaj + i;
    if (h >= 24) {
      h -= 24;
      jour = jourMaj === JOUR_14 ? JOUR_15 : JOUR_15;
    }
    heures.push(
      gelerProfond({
        debutIso: creneau(jour, h),
        pluieMm: PLUIE_BASE_MM,
        temperatureC: 20 + h,
        ventMoyenKmh: 10,
        rafalesKmh: 15,
      }),
    );
  }
  return Object.freeze(heures);
}

/** Cumuls première partie — Gherkin. */
const ATTENTES_DEBUT: readonly AttenteCumulDebut[] = Object.freeze([
  Object.freeze({
    horloge: instant(JOUR_14, "10:30"),
    dureeHeures: 1,
    disponible: false as const,
  }),
  Object.freeze({
    horloge: instant(JOUR_14, "11:00"),
    dureeHeures: 1,
    disponible: true as const,
    cumulMm: 0.5,
  }),
  Object.freeze({
    horloge: instant(JOUR_14, "12:59"),
    dureeHeures: 3,
    disponible: false as const,
  }),
  Object.freeze({
    horloge: instant(JOUR_14, "13:00"),
    dureeHeures: 3,
    disponible: true as const,
    cumulMm: 1.5,
  }),
  Object.freeze({
    horloge: instant(JOUR_15, "09:59"),
    dureeHeures: 24,
    disponible: false as const,
  }),
  Object.freeze({
    horloge: instant(JOUR_15, "10:00"),
    dureeHeures: 24,
    disponible: true as const,
    cumulMm: 12,
  }),
]);

/** Six situations — Gherkin « Plusieurs réponses pour la même heure ». */
const SITUATIONS_MEME_HEURE: readonly SituationMemeHeure[] = Object.freeze([
  Object.freeze({
    n: 1,
    dateGardee: "09:00",
    cumulMm: 5,
    reponses: Object.freeze([
      Object.freeze({ recueA: "08:05", maj: "08:00", pluieMm: 2 }),
      Object.freeze({ recueA: "09:05", maj: "09:00", pluieMm: 5 }),
    ]),
  }),
  Object.freeze({
    n: 2,
    dateGardee: "09:00",
    cumulMm: 5,
    reponses: Object.freeze([
      Object.freeze({ recueA: "09:05", maj: "09:00", pluieMm: 5 }),
      Object.freeze({ recueA: "09:20", maj: "08:00", pluieMm: 2 }),
    ]),
  }),
  Object.freeze({
    n: 3,
    dateGardee: "09:00",
    cumulMm: 6,
    reponses: Object.freeze([
      Object.freeze({ recueA: "09:05", maj: "09:00", pluieMm: 5 }),
      Object.freeze({ recueA: "09:20", maj: "09:00", pluieMm: 6 }),
    ]),
  }),
  Object.freeze({
    n: 4,
    dateGardee: "09:05",
    cumulMm: 5,
    reponses: Object.freeze([
      Object.freeze({ recueA: "08:05", maj: null, pluieMm: 2 }),
      Object.freeze({ recueA: "09:05", maj: null, pluieMm: 5 }),
    ]),
  }),
  Object.freeze({
    n: 5,
    dateGardee: "09:05",
    cumulMm: 5,
    reponses: Object.freeze([
      Object.freeze({ recueA: "09:05", maj: null, pluieMm: 5 }),
      Object.freeze({ recueA: "09:20", maj: "09:00", pluieMm: 6 }),
    ]),
  }),
  Object.freeze({
    n: 6,
    dateGardee: "09:10",
    cumulMm: 6,
    reponses: Object.freeze([
      Object.freeze({ recueA: "09:05", maj: null, pluieMm: 5 }),
      Object.freeze({ recueA: "09:20", maj: "09:10", pluieMm: 6 }),
    ]),
  }),
]);

type ContexteServices = {
  horloge: HorlogePilotable;
  source: SourceSimulee;
  accesBdd: AccesBdd;
  depot: DepotMeteo;
  collecterMaintenant: () => Promise<void>;
  /**
   * Réception simulée d'une réponse, par l'enregistrement normal des
   * prévisions (Données CASE), hors cadence de la collecte planifiée.
   */
  enregistrerReponse: () => Promise<void>;
  lireHistoriqueZone: () => Promise<readonly Record<string, unknown>[]>;
};

async function preparerZone(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions', 'Prévisions horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );
  await accesBdd.query(
    `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
     VALUES (
       $1, $2, 'commune',
       ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.20 -21.20, 55.40 -21.20, 55.40 -21.00, 55.20 -21.00, 55.20 -21.20)))'), 4326),
       NULL, NULL
     )
     ON CONFLICT (zone_id) DO UPDATE SET
       nom = EXCLUDED.nom,
       type_zone = EXCLUDED.type_zone,
       emprise = EXCLUDED.emprise`,
    [ID_ZONE, ID_ZONE],
  );
}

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

async function lireViaDepot(
  depot: DepotMeteo,
  zoneId: string,
): Promise<readonly Record<string, unknown>[]> {
  const d = depot as unknown as Record<string, unknown>;
  const essais = [
    async () =>
      (d.lireHistoriquePluies as (z: string) => Promise<unknown>)?.(zoneId),
    async () =>
      (d.listerPluiesZone as (z: string) => Promise<unknown>)?.(zoneId),
    async () => (d.lireHistorique as (z: string) => Promise<unknown>)?.(zoneId),
  ];
  for (const essai of essais) {
    try {
      const brut = await essai();
      if (brut === undefined || brut === null) continue;
      if (Array.isArray(brut))
        return Object.freeze(brut as readonly Record<string, unknown>[]);
      if (typeof brut === "object") {
        const o = brut as Record<string, unknown>;
        for (const k of [
          "heures",
          "pluies",
          "creneaux",
          "historique",
          "entrees",
        ]) {
          if (Array.isArray(o[k])) {
            return Object.freeze(o[k] as Record<string, unknown>[]);
          }
        }
      }
    } catch {
      /* suivant */
    }
  }
  throw new Error("lecture historique pluies manquante (SRV-LIB-013)");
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
          identifiant: ID_ZONE,
          nom: ID_ZONE,
          type: "secteur_altitude",
        },
        geometry: rectangle(55.2, -21.2, 55.4, -21.0),
      },
    ],
  };
}

async function demarrerServices(options: {
  reinitialiser: boolean;
}): Promise<ContexteServices> {
  const horloge = creerHorlogePilotable(instant(JOUR_14, "10:00"));
  const source = creerSourceSimulee();

  const dependances = creerDependancesTest({
    horloge,
    decoupageMeteo: decoupageTest(),
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "pluies.duree_conservation": DUREE_CONSERVATION_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as Record<string, unknown> & { accesBdd: AccesBdd };

  if (options.reinitialiser) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerZone(dependances.accesBdd);
  }

  const depot = resoudreDepot(dependances, dependances.accesBdd);
  const serviceCollecte = creerServiceCollecteMeteo({
    horloge: (dependances.horloge ?? horloge) as unknown as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["horloge"],
    configValidee: dependances.configValidee as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["configValidee"],
    registreSources: (dependances.registreSources ?? [
      source,
    ]) as unknown as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["registreSources"],
    accesBdd: dependances.accesBdd,
    depotMeteo: depot,
    journaliseur: dependances.journaliseur as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["journaliseur"],
  });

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

  const enregistrerReponse = async (): Promise<void> => {
    // La source simulée répond par identifiant de zone (secteur de type zone).
    const secteur = { type: "zone", id: ID_ZONE } as SecteurCollecte;
    const reponse = (await source.collecter(secteur)) as ReponseSourceDatee;
    await persisterPrevisionsEtPluies({
      depot,
      sourceId: ID_SOURCE,
      zoneId: ID_ZONE,
      reponse,
      majLe: resoudreMajLe(reponse, horloge.maintenant()),
    });
  };

  return {
    horloge,
    source,
    accesBdd: dependances.accesBdd,
    depot,
    collecterMaintenant,
    enregistrerReponse,
    lireHistoriqueZone: () => lireViaDepot(depot, ID_ZONE),
  };
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function champ(
  objet: Record<string, unknown> | null,
  cles: readonly string[],
): unknown {
  if (!objet) return undefined;
  for (const c of cles) {
    if (c in objet) return objet[c];
  }
  return undefined;
}

function nombre(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  return null;
}

function chaine(valeur: unknown): string | null {
  if (typeof valeur === "string" && valeur.length > 0) return valeur;
  // Le dépôt (DepotMeteo) renvoie les instants en Date.
  if (valeur instanceof Date) return valeur.toISOString();
  return null;
}

function booleanish(valeur: unknown): boolean | null {
  if (typeof valeur === "boolean") return valeur;
  return null;
}

function hhMmReunion(valeur: unknown): string | null {
  if (valeur === null || valeur === undefined) return null;
  const s = enTexte(valeur);
  const mFuseau = s.match(/T(\d{2}:\d{2}).*(?:\+04:00)/);
  if (mFuseau?.[1]) return mFuseau[1];
  const d = new Date(s);
  if (!Number.isNaN(d.getTime())) {
    return d.toLocaleString("en-GB", {
      timeZone: "Indian/Reunion",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  return null;
}

function extraireCumul(resultat: unknown): {
  disponible: boolean | null;
  cumulMm: number | null;
} {
  const o = commeObjet(resultat);
  const statut = chaine(champ(o, ["statut", "etat"]));
  const dispo =
    booleanish(champ(o, ["disponible", "evaluable", "complet"])) ??
    (statut === "disponible" ? true : statut === "indisponible" ? false : null);
  const cumulMm = nombre(
    champ(o, ["cumulMm", "cumul", "pluieMm", "totalMm", "valeur"]),
  );
  return { disponible: dispo, cumulMm };
}

function verifierCumul(
  resultat: unknown,
  attente: AttenteCumulDebut,
  libelle: string,
): void {
  const extrait = extraireCumul(resultat);
  if (!attente.disponible) {
    expect(extrait.disponible, `${libelle} : indisponible`).toBe(false);
    expect(extrait.cumulMm, `${libelle} : pas de cumul partiel`).toBeNull();
    return;
  }
  expect(extrait.disponible, `${libelle} : disponible`).toBe(true);
  expect(extrait.cumulMm, `${libelle} : cumulMm`).toBe(attente.cumulMm);
}

async function demanderCumul(
  ctx: ContexteServices,
  instantIso: string,
  dureeHeures: number,
): Promise<unknown> {
  ctx.horloge.fixer(instantIso);
  const historique = await ctx.lireHistoriqueZone();
  return calculerCumulPluies(
    gelerProfond({
      zoneId: ID_ZONE,
      instantIso,
      dureeHeures,
      ageMaxHeures: AGE_MAX_HEURES,
      fuseau: FUSEAU_REUNION,
      historiques: Object.freeze({ [ID_ZONE]: historique }),
    }),
  );
}

function entreeHeure09(
  historique: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  return historique.filter((e) => {
    const debut = chaine(
      champ(commeObjet(e), [
        "debutIso",
        "heureDebut",
        "creneau",
        "debut",
        "heure",
      ]),
    );
    return debut !== null && hhMmReunion(debut) === "09:00";
  });
}

function dateGardeeEntree(entree: Record<string, unknown>): string | null {
  return hhMmReunion(
    champ(entree, [
      "majLe",
      "dateMiseAJour",
      "miseAJour",
      "dateMaj",
      "dateReception",
      "updatedAt",
    ]),
  );
}

function pluieEntree(entree: Record<string, unknown>): number | null {
  return nombre(
    champ(entree, ["pluieMm", "pluie", "precipitationMm", "valeur", "hauteur"]),
  );
}

/**
 * Collectes horaires du 14/01 10h05 au 15/01 09h05 — Gherkin.
 * MAJ = dernière heure exacte ; contenu = MAJ + 3 suivantes.
 */
async function executerCollectesDebut(ctx: ContexteServices): Promise<void> {
  // 14/01 10h05 → 23h05, puis 15/01 00h05 → 09h05
  const passages: { jour: string; heureMaj: number; reception: string }[] = [];
  for (let h = 10; h < 24; h += 1) {
    passages.push({
      jour: JOUR_14,
      heureMaj: h,
      reception: instant(JOUR_14, `${String(h).padStart(2, "0")}:05`),
    });
  }
  for (let h = 0; h <= 9; h += 1) {
    passages.push({
      jour: JOUR_15,
      heureMaj: h,
      reception: instant(JOUR_15, `${String(h).padStart(2, "0")}:05`),
    });
  }

  for (const p of passages) {
    ctx.horloge.fixer(p.reception);
    const majIso = creneau(p.jour, p.heureMaj);
    ctx.source.repondre(
      gelerProfond({
        [ID_ZONE]: previsionsCollecte(p.jour, p.heureMaj),
      }),
      majIso,
      p.reception,
    );
    await ctx.collecterMaintenant();
  }
}

describe("CASE-METEO-23 — début historique et donnée la plus récente", () => {
  let ctx: ContexteServices | undefined;

  afterEach(() => {
    ctx = undefined;
  });

  it("test_CASE_METEO_23_debut_et_donnee_la_plus_recente", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(FUSEAU_REUNION).toBeTruthy();

    // ========== Partie 1 — Début de l'historique ==========
    ctx = await demarrerServices({ reinitialiser: true });

    // Sans historique avant 14/01 10h00 — Gherkin.
    ctx.horloge.fixer(instant(JOUR_14, "10:00"));
    expect((await ctx.lireHistoriqueZone()).length).toBe(0);

    await executerCollectesDebut(ctx);

    for (const attente of ATTENTES_DEBUT) {
      const resultat = await demanderCumul(
        ctx,
        attente.horloge,
        attente.dureeHeures,
      );
      verifierCumul(
        resultat,
        attente,
        `${attente.horloge} ${attente.dureeHeures}h`,
      );
    }

    // ========== Partie 2 — Plusieurs réponses pour la même heure ==========
    for (const situation of SITUATIONS_MEME_HEURE) {
      ctx = await demarrerServices({ reinitialiser: true });

      for (const reponse of situation.reponses) {
        const receptionIso = instant(JOUR_15, reponse.recueA);
        ctx.horloge.fixer(receptionIso);
        const majIso =
          reponse.maj === null ? null : instant(JOUR_15, reponse.maj);
        ctx.source.repondre(
          gelerProfond({
            [ID_ZONE]: Object.freeze([
              gelerProfond({
                debutIso: creneau(JOUR_15, 9),
                pluieMm: reponse.pluieMm,
                temperatureC: 21,
                ventMoyenKmh: 10,
                rafalesKmh: 15,
              }),
            ]),
          }),
          majIso,
          receptionIso,
        );
        // Réception simulée par l'enregistrement normal des prévisions
        // (Données CASE) : la cadence de collecte ne s'applique pas.
        await ctx.enregistrerReponse();
      }

      // Cumul d'une heure à 10h00 — Gherkin.
      const cumul = await demanderCumul(ctx, instant(JOUR_15, "10:00"), 1);
      const extrait = extraireCumul(cumul);
      expect(extrait.disponible, `n°${situation.n} disponible`).toBe(true);
      expect(extrait.cumulMm, `n°${situation.n} cumul`).toBe(situation.cumulMm);

      const historique = await ctx.lireHistoriqueZone();
      const lignes09 = entreeHeure09(historique);
      expect(
        lignes09.length,
        `n°${situation.n} : une seule pluie pour 09h00`,
      ).toBe(1);

      const dateGardee = dateGardeeEntree(lignes09[0]!);
      expect(dateGardee, `n°${situation.n} date gardée`).toBe(
        situation.dateGardee,
      );
      expect(pluieEntree(lignes09[0]!), `n°${situation.n} pluie`).toBe(
        situation.cumulMm,
      );
    }
  });
});
