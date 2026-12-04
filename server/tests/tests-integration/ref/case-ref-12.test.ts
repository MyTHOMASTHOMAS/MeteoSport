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
import {
  creerReferentialRepository,
  type DepotReferentielLecture,
} from "../../../src/libs/db/referential.repository.js";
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

/** Sentiers et point d'eau partagé — Données CASE. */
const ID_S1 = uuidTest("S1");
const ID_S2 = uuidTest("S2");
const ID_PE_JONCTION = uuidTest("PE_JONCTION");
const NOM_PE_JONCTION = "Fontaine du Col";
const SENTIER_IDS_ATTENDUS = Object.freeze([ID_S1, ID_S2] as const);

/**
 * Position / géométries minimales (fixtures techniques hors assertions —
 * absentes des Données CASE-REF-12 ; jonction commune S1/S2).
 */
const POS_JONCTION = Object.freeze({ lat: -21.08, lon: 55.45 });
const ID_J_COMMUNE = uuidTest("ref12-jonction-commune");
const ID_J_S1_DEP = uuidTest("ref12-jonction-s1-dep");
const ID_J_S2_ARR = uuidTest("ref12-jonction-s2-arr");

const GEO_S1 = Object.freeze([
  Object.freeze([55.44, -21.07, 900] as const),
  Object.freeze([POS_JONCTION.lon, POS_JONCTION.lat, 950] as const),
] as const);
const GEO_S2 = Object.freeze([
  Object.freeze([POS_JONCTION.lon, POS_JONCTION.lat, 950] as const),
  Object.freeze([55.46, -21.09, 980] as const),
] as const);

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
  // Variables typées : Array.isArray sur un tableau readonly réduit les éléments à any.
  if (Array.isArray(point.sentierIds)) {
    const ids: readonly string[] = point.sentierIds;
    return ids;
  }
  if (Array.isArray(point.sentiersIds)) {
    const ids: readonly string[] = point.sentiersIds;
    return ids;
  }
  if (Array.isArray(point.sentiers)) {
    const sentiers: NonNullable<PointEauLu["sentiers"]> = point.sentiers;
    return sentiers.map((s: string | { readonly id?: string }) =>
      typeof s === "string" ? s : String(s?.id ?? ""),
    );
  }
  return Object.freeze([]);
}

async function listerPointsEauDuSentier(
  depot: DepotReferentielLecture,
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
    `SELECT COUNT(*)::int AS n FROM point_eau WHERE id = $1`,
    [pointEauId],
  );
  const n = resultat.rows[0]?.n;
  return typeof n === "number" ? n : Number(n ?? 0);
}

async function chargerPointEauPartageJonction(
  accesBdd: AccesBdd,
): Promise<void> {
  const [s1Dep] = GEO_S1;
  const [, s2Arr] = GEO_S2;

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'Sentier S1', $3::timestamptz),
       ($2, 'sentier', 'Sentier S2', $3::timestamptz)`,
    [ID_S1, ID_S2, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1500, 50, 0),
       ($3, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1500, 30, 0)`,
    [ID_S1, geoJsonLineStringZ(GEO_S1), ID_S2, geoJsonLineStringZ(GEO_S2)],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, 950), 4326)),
       ($8, ST_SetSRID(ST_MakePoint($9, $10, $11), 4326))`,
    [
      ID_J_S1_DEP,
      s1Dep[0],
      s1Dep[1],
      s1Dep[2],
      ID_J_COMMUNE,
      POS_JONCTION.lon,
      POS_JONCTION.lat,
      ID_J_S2_ARR,
      s2Arr[0],
      s2Arr[1],
      s2Arr[2],
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $4), ($2, $4), ($2, $5), ($3, $5)`,
    [ID_J_S1_DEP, ID_J_COMMUNE, ID_J_S2_ARR, ID_S1, ID_S2],
  );

  // Un seul enregistrement PE_JONCTION (unicité PK) rattaché à S1 et S2.
  await accesBdd.query(
    `INSERT INTO point_eau (id, position, nom, source_maj_le)
     VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, 950), 4326), $4, NULL)`,
    [ID_PE_JONCTION, POS_JONCTION.lon, POS_JONCTION.lat, NOM_PE_JONCTION],
  );

  await accesBdd.query(
    `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
     VALUES ($1, $2), ($1, $3)`,
    [ID_PE_JONCTION, ID_S1, ID_S2],
  );
}

describe("CASE-REF-12 — point d'eau identifiant unique rattaché plusieurs sentiers", () => {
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

    // Et — table `point_eau` : une seule ligne pour PE_JONCTION (unicité PK).
    const nbLignes = await compterLignesPointEau(accesBdd, ID_PE_JONCTION);
    expect(nbLignes).toBe(1);
  });
});
