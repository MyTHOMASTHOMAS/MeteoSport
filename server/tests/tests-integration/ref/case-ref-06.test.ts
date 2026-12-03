/**
 * CASE-REF-06 — Consultation d'un spot de pêche : identifiant, nom,
 * position précise (WGS 84) et commune facultative — SPEC-REF-02 AC-1
 * (REQ-032 ; cas limites 1, 5 et 7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) ;
 * port `SRV-TYP-005`.
 * Hors portée : refus import hors La Réunion / sans position (`CASE-REF-16`) ;
 * absence d'attribut de technique (`CASE-REF-07`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` ← `server/src/types/referential-repository.types.js`
 *   (SRV-TYP-005, signature-server-fondations.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - forme page spot / référentiel ← SHD-SCH-012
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

/** Spots en db-test — Données CASE. */
const SP1 = Object.freeze({
  id: "SP1",
  nom: "Boucan Nord",
  lat: -21.0281,
  lon: 55.2225,
  commune: "Saint-Paul",
});

/** SP2 : très proche de SP1 (~165 m), commune absente (cas limites 1 et 5). */
const SP2 = Object.freeze({
  id: "SP2",
  nom: "Boucan Sud",
  lat: -21.0295,
  lon: 55.223,
  commune: null,
});

/** SP3 : intérieur des terres, toujours à La Réunion (cas limite 7). */
const SP3 = Object.freeze({
  id: "SP3",
  nom: "Bassin Boeuf",
  lat: -21.015,
  lon: 55.605,
  commune: "Sainte-Suzanne",
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

/** Forme lue attendue (Résultat attendu CASE — propriétés dépôt référentiel). */
type SpotLu = {
  readonly id: string;
  readonly nom: string;
  readonly commune?: string | null;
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
};

function lireLatitude(spot: SpotLu): number | undefined {
  return spot.position?.lat ?? spot.position?.latitude ?? spot.lat ?? spot.latitude;
}

function lireLongitude(spot: SpotLu): number | undefined {
  return spot.position?.lon ?? spot.position?.longitude ?? spot.lon ?? spot.longitude;
}

function lireCommune(spot: SpotLu): string | null | undefined {
  return spot.commune;
}

async function chargerSpotsReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, commune)
     VALUES
       ($1, $2, $3, $4, $5),
       ($6, $7, $8, $9, $10),
       ($11, $12, $13, $14, $15)`,
    [
      SP1.id,
      SP1.nom,
      SP1.lat,
      SP1.lon,
      SP1.commune,
      SP2.id,
      SP2.nom,
      SP2.lat,
      SP2.lon,
      SP2.commune,
      SP3.id,
      SP3.nom,
      SP3.lat,
      SP3.lon,
      SP3.commune,
    ],
  );
}

describe("CASE-REF-06 — consultation spot position précise et commune facultative", () => {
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
    await chargerSpotsReferentiel(accesBdd);
  });

  it("test_CASE_REF_06_consultation_spot_position_precise_et_commune_facultative", async () => {
    // Quand — le service / dépôt référentiel consulte les spots.
    const spot1 = (await depotReferentiel.lireSpot(SP1.id)) as SpotLu | null;
    const spot2 = (await depotReferentiel.lireSpot(SP2.id)) as SpotLu | null;
    const spot3 = (await depotReferentiel.lireSpot(SP3.id)) as SpotLu | null;

    // Alors — SP1 : id, nom, position précise et commune « Saint-Paul ».
    expect(spot1).not.toBeNull();
    const lu1 = spot1 as SpotLu;
    expect(lu1.id).toBe(SP1.id);
    expect(lu1.nom).toBe(SP1.nom);
    expect(lireLatitude(lu1)).toBeCloseTo(SP1.lat, 5);
    expect(lireLongitude(lu1)).toBeCloseTo(SP1.lon, 5);
    expect(lireCommune(lu1)).toBe(SP1.commune);

    // Et — SP2 distinct de SP1, commune = null sans erreur (cas limites 1 et 5).
    expect(spot2).not.toBeNull();
    const lu2 = spot2 as SpotLu;
    expect(lu2.id).toBe(SP2.id);
    expect(lu2.id).not.toBe(lu1.id);
    expect(lu2.nom).toBe(SP2.nom);
    expect(lireLatitude(lu2)).toBeCloseTo(SP2.lat, 5);
    expect(lireLongitude(lu2)).toBeCloseTo(SP2.lon, 5);
    expect(lireLatitude(lu2)).not.toBeCloseTo(SP1.lat, 5);
    expect(lireLongitude(lu2)).not.toBeCloseTo(SP1.lon, 5);
    expect(lireCommune(lu2)).toBeNull();

    // Et — SP3 lisible (intérieur des terres, position à La Réunion — cas limite 7).
    expect(spot3).not.toBeNull();
    const lu3 = spot3 as SpotLu;
    expect(lu3.id).toBe(SP3.id);
    expect(lu3.nom).toBe(SP3.nom);
    expect(lireLatitude(lu3)).toBeCloseTo(SP3.lat, 5);
    expect(lireLongitude(lu3)).toBeCloseTo(SP3.lon, 5);
  });
});
