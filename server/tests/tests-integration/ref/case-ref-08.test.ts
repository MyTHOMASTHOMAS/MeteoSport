/**
 * CASE-REF-08 — Exclusion d'un spot de pêche absent du référentiel interne
 * (REQ-032) — SPEC-REF-02 AC-3.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) ;
 * port `SRV-TYP-005`.
 * Hors portée : recommandation / critères météo (`CASE-PECHE-*`) ;
 * refus import hors La Réunion (`CASE-REF-16`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` ← `server/src/types/referential-repository.types.js`
 *   (SRV-TYP-005, signature-server-fondations.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Spots présents en db-test — Données CASE. */
const ID_SP1 = "SP1";
const NOM_SP1 = "Boucan";
const ID_SP2 = "SP2";
const NOM_SP2 = "Saint-Leu";

/** Identifiant interrogé absent — Données / Résultat attendu CASE. */
const ID_ABSENT = "spot-cap-lahoussaye";

/**
 * Coordonnées minimales La Réunion (fixtures techniques pour INSERT,
 * hors assertions — absentes des Données CASE-REF-08).
 */
const POS_SP1 = Object.freeze({ lat: -21.0281, lon: 55.2225 });
const POS_SP2 = Object.freeze({ lat: -21.17, lon: 55.288 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type SpotLu = {
  readonly id: string;
  readonly nom: string;
};

/**
 * Lecture par id — Résultat attendu CASE `findSpotById` ≡ `lireSpot`
 * (convention FR dépôt SRV-LIB-011 / CASE-REF-06).
 */
async function findSpotById(
  depot: DepotReferentiel,
  id: string,
): Promise<SpotLu | null> {
  const lu = await depot.lireSpot(id);
  return (lu as SpotLu | null) ?? null;
}

/**
 * Liste des spots — Résultat attendu CASE `listSpots` ≡ `listerSpots`
 * (convention FR dépôt SRV-LIB-011).
 */
async function listSpots(depot: DepotReferentiel): Promise<SpotLu[]> {
  const liste = await depot.listerSpots();
  return Array.isArray(liste) ? (liste as SpotLu[]) : [];
}

async function chargerSpotsReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude)
     VALUES
       ($1, $2, $3, $4),
       ($5, $6, $7, $8)`,
    [
      ID_SP1,
      NOM_SP1,
      POS_SP1.lat,
      POS_SP1.lon,
      ID_SP2,
      NOM_SP2,
      POS_SP2.lat,
      POS_SP2.lon,
    ],
  );
  // Aucun INSERT pour ID_ABSENT — lieu connu localement mais hors référentiel.
}

describe("CASE-REF-08 — spot absent du référentiel jamais retourné", () => {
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

  it("test_CASE_REF_08_spot_absent_du_referentiel_jamais_retourne", async () => {
    // Quand — lecture par identifiant absent (Résultat : findSpotById → null).
    const absent = await findSpotById(depotReferentiel, ID_ABSENT);
    expect(absent).toBeNull();

    // Alors — liste des spots disponibles : uniquement SP1 et SP2 (cardinal 2).
    const liste = await listSpots(depotReferentiel);
    expect(Array.isArray(liste)).toBe(true);
    expect(liste.length).toBe(2);

    const ids = liste.map((s) => s.id).sort();
    expect(ids).toEqual([ID_SP1, ID_SP2].sort());

    // Et — jamais « spot-cap-lahoussaye » inventé ni synthétisé.
    expect(ids).not.toContain(ID_ABSENT);
    for (const element of liste) {
      expect(element.id).not.toBe(ID_ABSENT);
      expect(element.nom).not.toBe(ID_ABSENT);
    }

    // Présence des seuls spots du référentiel (Données).
    const parId = new Map(liste.map((s) => [s.id, s]));
    expect(parId.get(ID_SP1)?.nom).toBe(NOM_SP1);
    expect(parId.get(ID_SP2)?.nom).toBe(NOM_SP2);
  });
});
