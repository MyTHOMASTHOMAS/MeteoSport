/**
 * CASE-REF-01 — Consultation complète d'un sentier du référentiel interne
 * (id, nom, cotation officielle, tracé 3D et dénivelés) — SPEC-REF-01 AC-1
 * (REQ-032 ; déduction d'équipe altitudes/dénivelés → REQ-005 / SPEC-CALC-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) /
 * `trail-graph.service` (SRV-SVC-017) ; port `SRV-TYP-005`.
 * Hors portée : refus import sans cotation/altitude (`CASE-REF-16`/`20`),
 * affichage cotation UI (`CASE-TRAIL-23`..`25`), panel pilote (`CASE-REF-02`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `creerServiceGrapheSentiers` ← `server/src/services/referential/trail-graph.service.js`
 *   (SRV-SVC-017, signature-server-services.md)
 * - types port ← `server/src/types/referential-repository.types.js` (SRV-TYP-005)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - géométries GeoJSON à altitude ← SHD-SCH-001 (signature-shared.md)
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerServiceGrapheSentiers } from "../../../src/services/referential/trail-graph.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/**
 * Échelle de cotation officielle injectée pour le test
 * (Données CASE — en attente de recette source officielle).
 */
const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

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

/** Sentier « Roche Écrite » — Données CASE. */
const ID_SENTIER = uuidTest("roche-ecrite");
const NOM_SENTIER = "Roche Écrite";
const COTATION_OFFICIELLE = "T3";

/**
 * Sommets du tracé 3D (WGS 84 + altitude m) — Données CASE.
 * Ordre GeoJSON : [longitude, latitude, altitude].
 */
const SOMMETS_TRACE_3D = Object.freeze([
  Object.freeze([55.44, -20.96, 1200] as const),
  Object.freeze([55.445, -20.968, 1620] as const),
  Object.freeze([55.448, -20.972, 1540] as const),
] as const);

/** Longueur et dénivelés — Données / Résultat attendu CASE. */
const LONGUEUR_METRES = 3500;
const DENIVELE_POSITIF_M = 420;
const DENIVELE_NEGATIF_M = 80;

const ID_JONCTION_DEPART = uuidTest("ref01-jonction-depart-roche-ecrite");
const ID_JONCTION_ARRIVEE = uuidTest("ref01-jonction-arrivee-roche-ecrite");

/** Forme lue attendue (Résultat attendu CASE — propriétés `referential.repository`). */
type SentierCompletLu = {
  readonly id: string;
  readonly nom: string;
  readonly cotationOfficielle: string;
  readonly trace?: {
    readonly type?: string;
    readonly coordinates?: readonly (readonly number[])[];
  };
  readonly sommets?: readonly {
    readonly longitude?: number;
    readonly latitude?: number;
    readonly altitude?: number | null;
    readonly lon?: number;
    readonly lat?: number;
    readonly z?: number | null;
  }[];
  readonly longueurMetres: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

/**
 * Extrait les sommets 3D depuis la forme renvoyée par le dépôt
 * (GeoJSON `trace.coordinates` ou liste `sommets`).
 */
function extraireSommets(
  sentier: SentierCompletLu,
): readonly (readonly number[])[] {
  if (
    sentier.trace?.coordinates !== undefined &&
    Array.isArray(sentier.trace.coordinates)
  ) {
    const coordonnees: NonNullable<SentierCompletLu["trace"]>["coordinates"] =
      sentier.trace.coordinates;
    return coordonnees;
  }
  if (sentier.sommets !== undefined && Array.isArray(sentier.sommets)) {
    const sommets: NonNullable<SentierCompletLu["sommets"]> = sentier.sommets;
    return sommets.map((s) => {
      const lon = s.longitude ?? s.lon;
      const lat = s.latitude ?? s.lat;
      const alt = s.altitude ?? s.z;
      // Valeurs éventuellement absentes : les assertions du test les vérifient.
      return [lon, lat, alt] as readonly number[];
    });
  }
  return [];
}

function altitudeDuSommet(
  sommet: readonly number[] | Record<string, unknown>,
): number | null | undefined {
  if (Array.isArray(sommet)) {
    return sommet.length >= 3 ? (sommet[2] as number) : null;
  }
  const enregistre = sommet as {
    altitude?: number | null;
    z?: number | null;
  };
  if ("altitude" in enregistre) {
    return enregistre.altitude;
  }
  if ("z" in enregistre) {
    return enregistre.z;
  }
  return null;
}

async function chargerSentierRocheEcrite(accesBdd: AccesBdd): Promise<void> {
  const [depart, , arrivee] = SOMMETS_TRACE_3D;
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [ID_SENTIER, NOM_SENTIER, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', $2,
       ST_SetSRID(ST_GeomFromGeoJSON($3), 4326),
       $4, $5, $6
     )`,
    [
      ID_SENTIER,
      COTATION_OFFICIELLE,
      geoJsonLineStringZ(SOMMETS_TRACE_3D),
      LONGUEUR_METRES,
      DENIVELE_POSITIF_M,
      DENIVELE_NEGATIF_M,
    ],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [
      ID_JONCTION_DEPART,
      depart[0],
      depart[1],
      depart[2],
      ID_JONCTION_ARRIVEE,
      arrivee[0],
      arrivee[1],
      arrivee[2],
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_JONCTION_DEPART, ID_JONCTION_ARRIVEE, ID_SENTIER],
  );
}

describe("CASE-REF-01 — consultation sentier attributs cotation tracé 3D dénivelés", () => {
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

    depotReferentiel = creerReferentialRepository({
      accesBdd,
      echelleCotationOfficielle: ECHELLE_COTATION_OFFICIELLE,
    });

    // Service graphe (SRV-SVC-017) : construit en mémoire à partir du dépôt.
    creerServiceGrapheSentiers({
      depotReferentiel,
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
    await chargerSentierRocheEcrite(accesBdd);
  });

  it("test_CASE_REF_01_consultation_sentier_attributs_cotation_trace_3d_deniveles", async () => {
    // Quand — le service / dépôt de référentiel lit les données complètes.
    const sentier = (await depotReferentiel.lireSentier(
      ID_SENTIER,
    )) as SentierCompletLu | null;

    expect(sentier).not.toBeNull();
    const lu = sentier as SentierCompletLu;

    // Alors — identifiant interne, nom et cotation officielle (échelle injectée).
    expect(lu.id).toBe(ID_SENTIER);
    expect(lu.nom).toBe(NOM_SENTIER);
    expect(lu.cotationOfficielle).toBe(COTATION_OFFICIELLE);
    expect(ECHELLE_COTATION_OFFICIELLE).toContain(lu.cotationOfficielle);

    // Et — tracé 3D : altitude (Z) présente sur chacun des sommets.
    const sommets = extraireSommets(lu);
    expect(sommets.length).toBe(SOMMETS_TRACE_3D.length);

    const sommetsSansAltitude = sommets.filter((sommet) => {
      const altitude = altitudeDuSommet(sommet);
      return altitude === null || altitude === undefined;
    });
    expect(sommetsSansAltitude.length).toBe(0);

    for (let i = 0; i < SOMMETS_TRACE_3D.length; i += 1) {
      const attendu = SOMMETS_TRACE_3D[i];
      const obtenu = sommets[i];
      expect(obtenu![0]).toBeCloseTo(attendu![0], 5);
      expect(obtenu![1]).toBeCloseTo(attendu![1], 5);
      expect(obtenu![2]).toBe(attendu![2]);
    }

    // Et — longueur et dénivelés (+420 / −80 → valeurs absolues Résultat attendu).
    expect(lu.longueurMetres).toBe(LONGUEUR_METRES);
    expect(lu.denivelePositifM).toBe(DENIVELE_POSITIF_M);
    expect(lu.deniveleNegatifM).toBe(DENIVELE_NEGATIF_M);
  });
});
