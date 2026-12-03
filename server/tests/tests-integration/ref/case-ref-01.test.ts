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
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerServiceGrapheSentiers } from "../../../src/services/referential/trail-graph.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/**
 * Échelle de cotation officielle injectée pour le test
 * (Données CASE — en attente de recette source officielle).
 */
const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** Sentier « Roche Écrite » — Données CASE. */
const ID_SENTIER = "roche-ecrite";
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
]);

/** Longueur et dénivelés — Données / Résultat attendu CASE. */
const LONGUEUR_METRES = 3500;
const DENIVELE_POSITIF_M = 420;
const DENIVELE_NEGATIF_M = 80;

const ID_JONCTION_DEPART = "ref01-jonction-depart-roche-ecrite";
const ID_JONCTION_ARRIVEE = "ref01-jonction-arrivee-roche-ecrite";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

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
    return sentier.trace.coordinates;
  }
  if (sentier.sommets !== undefined && Array.isArray(sentier.sommets)) {
    return sentier.sommets.map((s) => {
      const lon = s.longitude ?? s.lon;
      const lat = s.latitude ?? s.lat;
      const alt = s.altitude ?? s.z;
      return [lon, lat, alt] as const;
    });
  }
  return [];
}

function altitudeDuSommet(sommet: readonly number[] | Record<string, unknown>): number | null | undefined {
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
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'Départ Roche Écrite', $2, $3),
       ($4, 'Arrivée Roche Écrite', $5, $6)`,
    [
      ID_JONCTION_DEPART,
      depart[1],
      depart[0],
      ID_JONCTION_ARRIVEE,
      arrivee[1],
      arrivee[0],
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, cotation_officielle,
       jonction_depart_id, jonction_arrivee_id,
       geometrie, longueur_m, denivele_positif_m, denivele_negatif_m
     ) VALUES (
       $1, $2, $3, $4, $5,
       ST_SetSRID(ST_GeomFromGeoJSON($6), 4326),
       $7, $8, $9
     )`,
    [
      ID_SENTIER,
      NOM_SENTIER,
      COTATION_OFFICIELLE,
      ID_JONCTION_DEPART,
      ID_JONCTION_ARRIVEE,
      geoJsonLineStringZ(SOMMETS_TRACE_3D),
      LONGUEUR_METRES,
      DENIVELE_POSITIF_M,
      DENIVELE_NEGATIF_M,
    ],
  );
}

describe("CASE-REF-01 — consultation sentier attributs cotation tracé 3D dénivelés", () => {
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
      expect(obtenu[0]).toBeCloseTo(attendu[0], 5);
      expect(obtenu[1]).toBeCloseTo(attendu[1], 5);
      expect(obtenu[2]).toBe(attendu[2]);
    }

    // Et — longueur et dénivelés (+420 / −80 → valeurs absolues Résultat attendu).
    expect(lu.longueurMetres).toBe(LONGUEUR_METRES);
    expect(lu.denivelePositifM).toBe(DENIVELE_POSITIF_M);
    expect(lu.deniveleNegatifM).toBe(DENIVELE_NEGATIF_M);
  });
});
