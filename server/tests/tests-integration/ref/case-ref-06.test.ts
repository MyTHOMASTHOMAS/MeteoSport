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
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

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

/** Spots en db-test — Données CASE. */
const SP1 = Object.freeze({
  id: uuidTest("SP1"),
  nom: "Boucan Nord",
  lat: -21.0281,
  lon: 55.2225,
  commune: "Saint-Paul",
});

/** SP2 : très proche de SP1 (~165 m), commune absente (cas limites 1 et 5). */
const SP2 = Object.freeze({
  id: uuidTest("SP2"),
  nom: "Boucan Sud",
  lat: -21.0295,
  lon: 55.223,
  commune: null,
});

/** SP3 : intérieur des terres, toujours à La Réunion (cas limite 7). */
const SP3 = Object.freeze({
  id: uuidTest("SP3"),
  nom: "Bassin Boeuf",
  lat: -21.015,
  lon: 55.605,
  commune: "Sainte-Suzanne",
});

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
    /** Point GeoJSON `[lon, lat, alt]` (`PointZ`, SRV-TYP-005). */
    readonly coordinates?: readonly number[];
  };
  readonly latitude?: number;
  readonly lat?: number;
  readonly longitude?: number;
  readonly lon?: number;
};

function lireLatitude(spot: SpotLu): number | undefined {
  return (
    spot.position?.lat ??
    spot.position?.latitude ??
    spot.position?.coordinates?.[1] ??
    spot.lat ??
    spot.latitude
  );
}

function lireLongitude(spot: SpotLu): number | undefined {
  return (
    spot.position?.lon ??
    spot.position?.longitude ??
    spot.position?.coordinates?.[0] ??
    spot.lon ??
    spot.longitude
  );
}

function lireCommune(spot: SpotLu): string | null | undefined {
  return spot.commune;
}

async function chargerSpotsReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'spot_peche', $2, $7::timestamptz),
       ($3, 'spot_peche', $4, $7::timestamptz),
       ($5, 'spot_peche', $6, $7::timestamptz)`,
    [SP1.id, SP1.nom, SP2.id, SP2.nom, SP3.id, SP3.nom, INSTANT_FIXE],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), $4, NULL),
       ($5, 'spot_peche', ST_SetSRID(ST_MakePoint($6, $7, 0), 4326), $8, NULL),
       ($9, 'spot_peche', ST_SetSRID(ST_MakePoint($10, $11, 0), 4326), $12, NULL)`,
    [
      SP1.id,
      SP1.lon,
      SP1.lat,
      SP1.commune,
      SP2.id,
      SP2.lon,
      SP2.lat,
      SP2.commune,
      SP3.id,
      SP3.lon,
      SP3.lat,
      SP3.commune,
    ],
  );
}

describe("CASE-REF-06 — consultation spot position précise et commune facultative", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: ReturnType<typeof creerReferentialRepository>;
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(() => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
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
