/**
 * CASE-REF-13 — Source externe de points d'eau : date de mise à jour et
 * indisponibilité/péremption sans donnée supposée (R-07, REQ-104) —
 * SPEC-REF-03 AC-4 (cas limite 4 ; extension inter-specs SPEC-CALC-05).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 10, 14) : `db-test`
 * PostGIS + `Horloge.maintenant()` / TZ=UTC ; dépôt SRV-LIB-011 ;
 * fraîcheur `evaluerFraicheur` (SRV-DOM-011 via meteo/index) ; `SourceSimulee`
 * (ADR-005 / ADR-011 pt 9) ; états SHD-CST-005.
 * Hors portée : conservation à l'import (`CASE-REF-24`) ;
 * effet affichage usager (`CASE-CALC-38`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` / `listerPointsEau` ← SRV-TYP-005
 *   (signature-server-fondations.md)
 * - `evaluerFraicheur` ← `server/src/domain/meteo/index.js`
 *   (SRV-DOM-016 → SRV-DOM-011 freshness.engine, signature-server-domain.md)
 * - `ETAT_FRAICHEUR_*` ← `@meteosport/shared/constants/weather.constants.js`
 *   (SHD-CST-005, signature-shared.md)
 * - `Horloge` ← SRV-TYP-001 ; `SourceSimulee` ← SRV-TYP-008
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
} from "@meteosport/shared/constants/weather.constants.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { evaluerFraicheur } from "../../../src/domain/meteo/index.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Âge maximal paramétré — Données CASE (ADR-003). */
const AGE_MAX_JOURS = 30;
const CLE_AGE_MAX_SOURCE_POINTS_EAU = "REF.age_max_source_points_eau_j";

/** Date source enregistrée — Données CASE. */
const DATE_MISE_A_JOUR_SOURCE = "2026-06-01T08:00:00.000+04:00";

/** Instants Horloge — Données CASE (T1 frais 14 j ; T2 périmé 34 j). */
const INSTANT_T1 = "2026-06-15T10:00:00.000+04:00";
const INSTANT_T2 = "2026-07-05T10:00:00.000+04:00";

const ID_SOURCE_POINTS_EAU = "points-eau";
const ID_S1 = "S1";
const ID_PE1 = "PE1";

const ID_J_DEP = "ref13-jonction-s1-dep";
const ID_J_ARR = "ref13-jonction-s1-arr";
const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
};

/** SourceSimulee — ADR-011 point 9 (repondre / etreEnPanne / atteindreQuota). */
type SourceSimulee = SourceExterne & {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDate?: string | null) => void;
  atteindreQuota: () => void;
  /** Lecture test : mode courant et dernière date producteur. */
  etatSimulation: () => {
    readonly mode: "ok" | "panne" | "quota";
    readonly dateProducteur: string | null;
  };
};

type PointEauLu = {
  readonly id: string;
  readonly dateMiseAJourSource?: string | null;
  readonly date_mise_a_jour_source?: string | null;
  readonly etatFraicheur?: string;
  readonly statutFraicheur?: string;
  readonly statut?: string;
  readonly etat?: string;
};

type EtatFraicheurLu = {
  readonly etat?: string;
  readonly statut?: string;
  readonly dateMiseAJourSource?: string | null;
  readonly date?: string | null;
  readonly signalement?: string | boolean | null;
  readonly sourceIndisponible?: boolean;
  readonly perimee?: boolean;
};

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

function creerSourceSimulee(id: string): SourceSimulee {
  let mode: "ok" | "panne" | "quota" = "ok";
  let dateProducteur: string | null = null;
  return {
    id,
    repondre(_donnees, date) {
      mode = "ok";
      dateProducteur = date;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
    etatSimulation: () =>
      Object.freeze({ mode, dateProducteur }),
  };
}

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function lireDateSource(point: PointEauLu): string | null | undefined {
  if ("dateMiseAJourSource" in point) {
    return point.dateMiseAJourSource ?? null;
  }
  if ("date_mise_a_jour_source" in point) {
    return point.date_mise_a_jour_source ?? null;
  }
  return undefined;
}

function normaliserIso(valeur: string | null | undefined): string | null {
  if (valeur === null || valeur === undefined) {
    return null;
  }
  return new Date(valeur).toISOString();
}

function lireEtatFraicheur(
  valeur: PointEauLu | EtatFraicheurLu | string,
): string | undefined {
  if (typeof valeur === "string") {
    return valeur;
  }
  return (
    valeur.etatFraicheur ??
    valeur.statutFraicheur ??
    valeur.etat ??
    valeur.statut
  );
}

function aSignalement(
  etat: EtatFraicheurLu | PointEauLu | null | undefined,
): boolean {
  if (etat === null || etat === undefined) {
    return false;
  }
  const enregistre = etat as EtatFraicheurLu;
  if (enregistre.signalement === true) {
    return true;
  }
  if (
    typeof enregistre.signalement === "string" &&
    enregistre.signalement.trim().length > 0
  ) {
    return true;
  }
  if (enregistre.sourceIndisponible === true || enregistre.perimee === true) {
    return true;
  }
  const statut = lireEtatFraicheur(etat);
  return (
    statut === ETAT_FRAICHEUR_PERIMEE ||
    statut === "perimee" ||
    statut === ETAT_FRAICHEUR_INDISPONIBLE ||
    statut === "indisponible"
  );
}

async function fixerAgeMaxPointsEau(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO parametres (cle, valeur)
     VALUES ($1, $2)
     ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
    [CLE_AGE_MAX_SOURCE_POINTS_EAU, String(AGE_MAX_JOURS)],
  );
}

async function chargerPointsEauAvecDateSource(
  accesBdd: AccesBdd,
): Promise<void> {
  const [dep, arr] = GEO_S1;
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'S1 départ', $2, $3),
       ($4, 'S1 arrivée', $5, $6)`,
    [ID_J_DEP, dep[1], dep[0], ID_J_ARR, arr[1], arr[0]],
  );
  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, 'Sentier S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)
     )`,
    [ID_S1, ID_J_DEP, ID_J_ARR, geoJsonLineStringZ(GEO_S1)],
  );
  await accesBdd.query(
    `INSERT INTO points_eau (id, nom, latitude, longitude, date_mise_a_jour_source)
     VALUES ($1, 'Source test', $2, $3, $4)`,
    [ID_PE1, GEO_S1[0][1], GEO_S1[0][0], DATE_MISE_A_JOUR_SOURCE],
  );
  await accesBdd.query(
    `INSERT INTO points_eau_sentiers (point_eau_id, sentier_id)
     VALUES ($1, $2)`,
    [ID_PE1, ID_S1],
  );
}

describe("CASE-REF-13 — source externe points d'eau date et péremption", () => {
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;
  let depotReferentiel: DepotReferentiel;
  let sourcePointsEau: SourceSimulee;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_T1);
    sourcePointsEau = creerSourceSimulee(ID_SOURCE_POINTS_EAU);
    sourcePointsEau.repondre({ disponibles: true }, DATE_MISE_A_JOUR_SOURCE);

    const dependances = await creerDependancesTest({
      horloge,
      registreSources: { [sourcePointsEau.id]: sourcePointsEau },
    });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    depotReferentiel = creerReferentialRepository({
      accesBdd,
      horloge,
    });
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    horloge.fixer(INSTANT_T1);
    sourcePointsEau.repondre({ disponibles: true }, DATE_MISE_A_JOUR_SOURCE);
    await fixerAgeMaxPointsEau(accesBdd);
    await chargerPointsEauAvecDateSource(accesBdd);
  });

  it("test_CASE_REF_13_source_externe_points_eau_date_et_peremption", async () => {
    // ——— T1 : 14 j <= 30 j → statut frais « courante » ———
    horloge.fixer(INSTANT_T1);

    const pointsT1 = (await depotReferentiel.listerPointsEau(
      ID_S1,
    )) as readonly PointEauLu[];
    expect(pointsT1.length).toBeGreaterThanOrEqual(1);

    const peT1 = pointsT1.find((p) => p.id === ID_PE1) as PointEauLu;
    expect(peT1).toBeDefined();
    expect(normaliserIso(lireDateSource(peT1))).toBe(
      normaliserIso(DATE_MISE_A_JOUR_SOURCE),
    );

    const fraicheurT1 = evaluerFraicheur(
      Object.freeze({
        dateMiseAJourSource: DATE_MISE_A_JOUR_SOURCE,
        ageMaxJours: AGE_MAX_JOURS,
        maintenant: horloge.maintenant(),
        sourceDisponible: true,
      }),
    ) as EtatFraicheurLu | string;

    const etatT1 = lireEtatFraicheur(fraicheurT1) ?? lireEtatFraicheur(peT1);
    expect(etatT1 === ETAT_FRAICHEUR_COURANTE || etatT1 === "courante").toBe(
      true,
    );

    // ——— T2 : 34 j > 30 j → « perimee », date conservée, signalement ———
    horloge.fixer(INSTANT_T2);

    const pointsT2 = (await depotReferentiel.listerPointsEau(
      ID_S1,
    )) as readonly PointEauLu[];
    const peT2 = pointsT2.find((p) => p.id === ID_PE1) as PointEauLu;
    expect(peT2).toBeDefined();
    expect(normaliserIso(lireDateSource(peT2))).toBe(
      normaliserIso(DATE_MISE_A_JOUR_SOURCE),
    );

    const fraicheurT2 = evaluerFraicheur(
      Object.freeze({
        dateMiseAJourSource: DATE_MISE_A_JOUR_SOURCE,
        ageMaxJours: AGE_MAX_JOURS,
        maintenant: horloge.maintenant(),
        sourceDisponible: true,
      }),
    ) as EtatFraicheurLu | string;

    const etatT2 = lireEtatFraicheur(fraicheurT2) ?? lireEtatFraicheur(peT2);
    expect(etatT2 === ETAT_FRAICHEUR_PERIMEE || etatT2 === "perimee").toBe(true);
    // Signalement explicite de péremption (état `perimee` ou champ dédié).
    expect(
      etatT2 === "perimee" ||
        etatT2 === ETAT_FRAICHEUR_PERIMEE ||
        aSignalement(
          typeof fraicheurT2 === "object" && fraicheurT2 !== null
            ? fraicheurT2
            : peT2,
        ),
    ).toBe(true);

    // Aucune disponibilité réelle inventée (R-07) — pas de flag « garanti ».
    const enregistreT2 = peT2 as PointEauLu & {
      disponibiliteReelle?: unknown;
      eauGarantie?: unknown;
      estGaranti?: unknown;
    };
    expect(
      enregistreT2.disponibiliteReelle ??
        enregistreT2.eauGarantie ??
        enregistreT2.estGaranti ??
        null,
    ).toBeNull();

    // ——— Source coupée sans historique → « indisponible », date null ———
    await reinitialiserBaseTest(accesBdd);
    await fixerAgeMaxPointsEau(accesBdd);
    // Aucun INSERT de points_eau / date — zéro historique.
    sourcePointsEau.etreEnPanne(null);
    horloge.fixer(INSTANT_T1);

    const simulation = sourcePointsEau.etatSimulation();
    expect(simulation.mode).toBe("panne");
    expect(simulation.dateProducteur).toBeNull();

    const fraicheurIndispo = evaluerFraicheur(
      Object.freeze({
        dateMiseAJourSource: null,
        ageMaxJours: AGE_MAX_JOURS,
        maintenant: horloge.maintenant(),
        sourceDisponible: false,
      }),
    ) as EtatFraicheurLu | string;

    const etatIndispo = lireEtatFraicheur(fraicheurIndispo);
    expect(
      etatIndispo === ETAT_FRAICHEUR_INDISPONIBLE ||
        etatIndispo === "indisponible",
    ).toBe(true);

    const dateIndispo =
      typeof fraicheurIndispo === "object" && fraicheurIndispo !== null
        ? (fraicheurIndispo.dateMiseAJourSource ??
          fraicheurIndispo.date ??
          null)
        : null;
    expect(dateIndispo).toBeNull();
    expect(
      aSignalement(
        typeof fraicheurIndispo === "string" ? null : fraicheurIndispo,
      ) ||
        etatIndispo === "indisponible" ||
        etatIndispo === ETAT_FRAICHEUR_INDISPONIBLE,
    ).toBe(true);

    const pointsSansHistorique = (await depotReferentiel.listerPointsEau(
      ID_S1,
    )) as readonly PointEauLu[];
    // Aucune donnée inventée : liste vide ou sans date fabriquée.
    for (const point of pointsSansHistorique) {
      const date = lireDateSource(point);
      if (date !== undefined) {
        expect(date).toBeNull();
      }
    }
  });
});
