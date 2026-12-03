/**
 * CASE-REF-10 — Points d'eau rattachés à au moins un sentier avec position,
 * et sentier sans point d'eau (cas limite 1) — SPEC-REF-03 AC-1
 * (REQ-014, REQ-032 ; hypothèse d'équipe : points d'eau dans le référentiel).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) ;
 * port `SRV-TYP-005` ; forme points d'eau SHD-SCH-012.
 * Hors portée : refus import orphelin / trop éloigné (`CASE-REF-19`) ;
 * affichage usager / rappel R-09 (`CASE-CALC-18`..`20`, `CASE-CALC-38`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` / `listerPointsEau` ← SRV-TYP-005
 *   (signature-server-fondations.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - forme point d'eau ← SHD-SCH-012
 *   (`shared/src/schemas/referential.schema.js`, signature-shared.md)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Sentiers — Données CASE. */
const ID_S1 = "S1";
const ID_S2 = "S2";

/** Points d'eau rattachés à S1 — Données CASE. */
const PE1 = Object.freeze({
  id: "PE1",
  nom: "Source du Bras",
  lat: -21.05,
  lon: 55.43,
});

/** PE2 : nom facultatif = null — Données CASE. */
const PE2 = Object.freeze({
  id: "PE2",
  nom: null as string | null,
  lat: -21.06,
  lon: 55.44,
});

/**
 * Jonctions / géométries minimales (fixtures techniques hors assertions —
 * absentes des Données CASE ; positions proches des points d'eau S1).
 */
const ID_J_S1_DEP = "ref10-jonction-s1-dep";
const ID_J_S1_ARR = "ref10-jonction-s1-arr";
const ID_J_S2_DEP = "ref10-jonction-s2-dep";
const ID_J_S2_ARR = "ref10-jonction-s2-arr";

const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);
const GEO_S2 = Object.freeze([
  Object.freeze([55.5, -21.1, 400] as const),
  Object.freeze([55.51, -21.11, 420] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

/** Forme lue attendue (Résultat attendu CASE — dépôt référentiel / SHD-SCH-012). */
type PointEauLu = {
  readonly id: string;
  readonly nom?: string | null;
  readonly position?: {
    readonly lat?: number;
    readonly latitude?: number;
    readonly lon?: number;
    readonly longitude?: number;
  };
  readonly latitude?: number;
  readonly lat?: number;
  readonly longitude?: number;
  readonly lon?: number;
  readonly sentierIds?: readonly string[];
  readonly sentiersIds?: readonly string[];
  readonly sentiers?: readonly { readonly id?: string }[] | readonly string[];
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function lireLatitude(point: PointEauLu): number | undefined {
  return (
    point.position?.lat ??
    point.position?.latitude ??
    point.lat ??
    point.latitude
  );
}

function lireLongitude(point: PointEauLu): number | undefined {
  return (
    point.position?.lon ??
    point.position?.longitude ??
    point.lon ??
    point.longitude
  );
}

function lireSentierIds(point: PointEauLu): readonly string[] {
  if (Array.isArray(point.sentierIds)) {
    return point.sentierIds;
  }
  if (Array.isArray(point.sentiersIds)) {
    return point.sentiersIds;
  }
  if (Array.isArray(point.sentiers)) {
    return point.sentiers.map((s) =>
      typeof s === "string" ? s : String(s?.id ?? ""),
    );
  }
  return Object.freeze([]);
}

/**
 * Lecture des points d'eau d'un sentier — convention FR dépôt SRV-LIB-011
 * (`listerPointsEau(sentierId)`).
 */
async function listerPointsEauDuSentier(
  depot: DepotReferentiel,
  sentierId: string,
): Promise<readonly PointEauLu[]> {
  const liste = await depot.listerPointsEau(sentierId);
  return Array.isArray(liste) ? (liste as readonly PointEauLu[]) : [];
}

async function chargerSentiersEtPointsEau(accesBdd: AccesBdd): Promise<void> {
  const [s1Dep, s1Arr] = GEO_S1;
  const [s2Dep, s2Arr] = GEO_S2;

  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'S1 départ', $2, $3),
       ($4, 'S1 arrivée', $5, $6),
       ($7, 'S2 départ', $8, $9),
       ($10, 'S2 arrivée', $11, $12)`,
    [
      ID_J_S1_DEP,
      s1Dep[1],
      s1Dep[0],
      ID_J_S1_ARR,
      s1Arr[1],
      s1Arr[0],
      ID_J_S2_DEP,
      s2Dep[1],
      s2Dep[0],
      ID_J_S2_ARR,
      s2Arr[1],
      s2Arr[0],
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES
       ($1, 'Sentier S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
       ($5, 'Sentier S2', $6, $7, ST_SetSRID(ST_GeomFromGeoJSON($8), 4326))`,
    [
      ID_S1,
      ID_J_S1_DEP,
      ID_J_S1_ARR,
      geoJsonLineStringZ(GEO_S1),
      ID_S2,
      ID_J_S2_DEP,
      ID_J_S2_ARR,
      geoJsonLineStringZ(GEO_S2),
    ],
  );

  // PE1 + PE2 rattachés à S1 ; S2 sans aucun point d'eau (cas limite 1).
  await accesBdd.query(
    `INSERT INTO points_eau (id, nom, latitude, longitude)
     VALUES
       ($1, $2, $3, $4),
       ($5, $6, $7, $8)`,
    [
      PE1.id,
      PE1.nom,
      PE1.lat,
      PE1.lon,
      PE2.id,
      PE2.nom,
      PE2.lat,
      PE2.lon,
    ],
  );

  await accesBdd.query(
    `INSERT INTO points_eau_sentiers (point_eau_id, sentier_id)
     VALUES ($1, $2), ($3, $2)`,
    [PE1.id, ID_S1, PE2.id],
  );
}

describe("CASE-REF-10 — points d'eau rattachés au moins un sentier et sentier sans point", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    depotReferentiel = creerReferentialRepository({ accesBdd });
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    await chargerSentiersEtPointsEau(accesBdd);
  });

  it("test_CASE_REF_10_points_eau_rattaches_au_moins_un_sentier_et_sentier_sans_point", async () => {
    // Quand — le dépôt référentiel lit les points d'eau de S1 puis de S2.
    const pointsS1 = await listerPointsEauDuSentier(depotReferentiel, ID_S1);
    const pointsS2 = await listerPointsEauDuSentier(depotReferentiel, ID_S2);

    // Alors — S1 : [PE1, PE2] (cardinal = 2).
    expect(pointsS1.length).toBe(2);
    const idsS1 = pointsS1.map((p) => p.id);
    expect(idsS1).toContain(PE1.id);
    expect(idsS1).toContain(PE2.id);

    const luPe1 = pointsS1.find((p) => p.id === PE1.id) as PointEauLu;
    const luPe2 = pointsS1.find((p) => p.id === PE2.id) as PointEauLu;

    // Et — PE1 : position valide + rattachement à S1 + nom « Source du Bras ».
    expect(lireLatitude(luPe1)).toBeCloseTo(PE1.lat, 5);
    expect(lireLongitude(luPe1)).toBeCloseTo(PE1.lon, 5);
    expect(lireSentierIds(luPe1)).toContain(ID_S1);
    expect(lireSentierIds(luPe1).length).toBeGreaterThanOrEqual(1);
    expect(luPe1.nom).toBe(PE1.nom);

    // Et — PE2 : position valide + rattachement à S1 ; nom = null admis.
    expect(lireLatitude(luPe2)).toBeCloseTo(PE2.lat, 5);
    expect(lireLongitude(luPe2)).toBeCloseTo(PE2.lon, 5);
    expect(lireSentierIds(luPe2)).toContain(ID_S1);
    expect(lireSentierIds(luPe2).length).toBeGreaterThanOrEqual(1);
    expect(luPe2.nom).toBeNull();

    // Et — S2 (cas limite 1) : liste vide [] (cardinal = 0), sans erreur.
    expect(pointsS2).toEqual([]);
    expect(pointsS2.length).toBe(0);
  });
});
