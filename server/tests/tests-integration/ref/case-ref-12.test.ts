/**
 * CASE-REF-12 — Identifiant unique d'un point d'eau partagé entre plusieurs
 * sentiers (jonction, cas limite 2) — SPEC-REF-03 AC-3 (REQ-014).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) ;
 * port `SRV-TYP-005` ; forme points d'eau SHD-SCH-012.
 * Hors portée : déduplication visuelle itinéraire (`CASE-CALC-18`) ;
 * refus doublon d'id à l'import (`CASE-REF-14`).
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

/** Sentiers et point d'eau partagé — Données CASE. */
const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_PE_JONCTION = "PE_JONCTION";
const NOM_PE_JONCTION = "Fontaine du Col";
const SENTIER_IDS_ATTENDUS = Object.freeze([ID_S1, ID_S2] as const);

/**
 * Position / géométries minimales (fixtures techniques hors assertions —
 * absentes des Données CASE-REF-12 ; jonction commune S1/S2).
 */
const POS_JONCTION = Object.freeze({ lat: -21.08, lon: 55.45 });
const ID_J_COMMUNE = "ref12-jonction-commune";
const ID_J_S1_DEP = "ref12-jonction-s1-dep";
const ID_J_S2_ARR = "ref12-jonction-s2-arr";

const GEO_S1 = Object.freeze([
  Object.freeze([55.44, -21.07, 900] as const),
  Object.freeze([POS_JONCTION.lon, POS_JONCTION.lat, 950] as const),
]);
const GEO_S2 = Object.freeze([
  Object.freeze([POS_JONCTION.lon, POS_JONCTION.lat, 950] as const),
  Object.freeze([55.46, -21.09, 980] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type PointEauLu = {
  readonly id: string;
  readonly nom?: string | null;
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

async function listerPointsEauDuSentier(
  depot: DepotReferentiel,
  sentierId: string,
): Promise<readonly PointEauLu[]> {
  const liste = await depot.listerPointsEau(sentierId);
  return Array.isArray(liste) ? (liste as readonly PointEauLu[]) : [];
}

async function compterLignesPointEau(
  accesBdd: AccesBdd,
  pointEauId: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS n FROM points_eau WHERE id = $1`,
    [pointEauId],
  );
  const n = resultat.rows[0]?.n;
  return typeof n === "number" ? n : Number(n ?? 0);
}

async function chargerPointEauPartageJonction(
  accesBdd: AccesBdd,
): Promise<void> {
  const [s1Dep, s1Arr] = GEO_S1;
  const [, s2Arr] = GEO_S2;

  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'S1 départ', $2, $3),
       ($4, 'Jonction S1/S2', $5, $6),
       ($7, 'S2 arrivée', $8, $9)`,
    [
      ID_J_S1_DEP,
      s1Dep[1],
      s1Dep[0],
      ID_J_COMMUNE,
      POS_JONCTION.lat,
      POS_JONCTION.lon,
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
       ($5, 'Sentier S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326))`,
    [
      ID_S1,
      ID_J_S1_DEP,
      ID_J_COMMUNE,
      geoJsonLineStringZ(GEO_S1),
      ID_S2,
      ID_J_S2_ARR,
      geoJsonLineStringZ(GEO_S2),
    ],
  );

  // Un seul enregistrement PE_JONCTION (unicité PK) rattaché à S1 et S2.
  await accesBdd.query(
    `INSERT INTO points_eau (id, nom, latitude, longitude)
     VALUES ($1, $2, $3, $4)`,
    [ID_PE_JONCTION, NOM_PE_JONCTION, POS_JONCTION.lat, POS_JONCTION.lon],
  );

  await accesBdd.query(
    `INSERT INTO points_eau_sentiers (point_eau_id, sentier_id)
     VALUES ($1, $2), ($1, $3)`,
    [ID_PE_JONCTION, ID_S1, ID_S2],
  );
}

describe("CASE-REF-12 — point d'eau identifiant unique rattaché plusieurs sentiers", () => {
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
    await chargerPointEauPartageJonction(accesBdd);
  });

  it("test_CASE_REF_12_point_eau_identifiant_unique_rattache_plusieurs_sentiers", async () => {
    // Quand — interrogation des points d'eau de S1 puis de S2.
    const pointsS1 = await listerPointsEauDuSentier(depotReferentiel, ID_S1);
    const pointsS2 = await listerPointsEauDuSentier(depotReferentiel, ID_S2);

    const peSurS1 = pointsS1.find((p) => p.id === ID_PE_JONCTION);
    const peSurS2 = pointsS2.find((p) => p.id === ID_PE_JONCTION);

    // Alors — même identifiant unique « PE_JONCTION » dans les deux cas.
    expect(peSurS1).toBeDefined();
    expect(peSurS2).toBeDefined();
    expect(peSurS1!.id).toBe(ID_PE_JONCTION);
    expect(peSurS2!.id).toBe(ID_PE_JONCTION);
    expect(peSurS1!.id).toBe(peSurS2!.id);

    // Et — sentierIds contient à la fois S1 et S2 (Données / Résultat attendu).
    const idsS1 = lireSentierIds(peSurS1!);
    const idsS2 = lireSentierIds(peSurS2!);
    for (const sentierId of SENTIER_IDS_ATTENDUS) {
      expect(idsS1).toContain(sentierId);
      expect(idsS2).toContain(sentierId);
    }

    // Et — table `points_eau` : une seule ligne pour PE_JONCTION (unicité PK).
    const nbLignes = await compterLignesPointEau(accesBdd, ID_PE_JONCTION);
    expect(nbLignes).toBe(1);
  });
});
