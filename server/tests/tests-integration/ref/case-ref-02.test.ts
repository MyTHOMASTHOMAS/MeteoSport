/**
 * CASE-REF-02 — Identification des sentiers appartenant au panel pilote et
 * distinction hors panel (REQ-023) — SPEC-REF-01 AC-2 (cas limite 3).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) /
 * `trail-graph.service` (SRV-SVC-017) ; port `SRV-TYP-005`.
 * Hors portée : description ordonnée des 3 parcours / critères
 * (`CASE-REF-25`..`30`), usage trajet choisi vs conseillé (`CASE-TRAIL-*`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerReferentialRepository` ← `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `creerServiceGrapheSentiers` ← `server/src/services/referential/trail-graph.service.js`
 *   (SRV-SVC-017, signature-server-services.md)
 * - `DepotReferentiel` ← `server/src/types/referential-repository.types.js`
 *   (SRV-TYP-005, signature-server-fondations.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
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

/** Sentiers — Données CASE. */
const ID_S1 = "S1";
const NOM_S1 = "Roche Écrite";
const ID_S2 = "S2";
const NOM_S2 = "Canalisation Orangers";
const ID_S3 = "S3";
const NOM_S3 = "Sentier Hors Panel";

/**
 * Parcours pilotes — Données CASE (`SPEC-REF-05`).
 * Appartenance dérivée de la composition (SPEC-REF-01 « Ce qui n'est pas défini »).
 */
const ID_PARCOURS_ROCHE_ECRITE = "parcours-roche-ecrite";
const ID_PARCOURS_POSSESSION_MAFATE = "parcours-possession-mafate";

const ID_J_S1_DEP = "ref02-jonction-s1-dep";
const ID_J_S1_ARR = "ref02-jonction-s1-arr";
const ID_J_S2_DEP = "ref02-jonction-s2-dep";
const ID_J_S2_ARR = "ref02-jonction-s2-arr";
const ID_J_S3_DEP = "ref02-jonction-s3-dep";
const ID_J_S3_ARR = "ref02-jonction-s3-arr";

/** Positions WGS 84 minimales (La Réunion) pour géométries seed. */
const GEO_S1 = Object.freeze([
  Object.freeze([55.44, -20.96, 1200] as const),
  Object.freeze([55.445, -20.968, 1620] as const),
]);
const GEO_S2 = Object.freeze([
  Object.freeze([55.27, -20.93, 200] as const),
  Object.freeze([55.29, -20.94, 350] as const),
]);
const GEO_S3 = Object.freeze([
  Object.freeze([55.5, -21.1, 100] as const),
  Object.freeze([55.51, -21.11, 120] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

/** Forme lue attendue — propriété `estPanelPilote` (Résultat attendu CASE). */
type SentierPanelLu = {
  readonly id: string;
  readonly nom: string;
  readonly estPanelPilote: boolean;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

async function insererJonctionEtSentier(
  accesBdd: AccesBdd,
  params: {
    readonly id: string;
    readonly nom: string;
    readonly idJonctionDep: string;
    readonly idJonctionArr: string;
    readonly geometrie: readonly (readonly [number, number, number])[];
  },
): Promise<void> {
  const [depart, arrivee] = params.geometrie;
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, $2, $3, $4),
       ($5, $6, $7, $8)`,
    [
      params.idJonctionDep,
      `Départ ${params.nom}`,
      depart[1],
      depart[0],
      params.idJonctionArr,
      `Arrivée ${params.nom}`,
      arrivee[1],
      arrivee[0],
    ],
  );
  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, $2, $3, $4, ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)
     )`,
    [
      params.id,
      params.nom,
      params.idJonctionDep,
      params.idJonctionArr,
      geoJsonLineStringZ(params.geometrie),
    ],
  );
}

/**
 * Charge S1/S2/S3 et les compositions de parcours pilotes (Données CASE).
 * Tables déduites d'ADR-002 / SRV-LIB-011 (parcours pilotes + sentiers ordonnés).
 */
async function chargerReferentielPanel(accesBdd: AccesBdd): Promise<void> {
  await insererJonctionEtSentier(accesBdd, {
    id: ID_S1,
    nom: NOM_S1,
    idJonctionDep: ID_J_S1_DEP,
    idJonctionArr: ID_J_S1_ARR,
    geometrie: GEO_S1,
  });
  await insererJonctionEtSentier(accesBdd, {
    id: ID_S2,
    nom: NOM_S2,
    idJonctionDep: ID_J_S2_DEP,
    idJonctionArr: ID_J_S2_ARR,
    geometrie: GEO_S2,
  });
  await insererJonctionEtSentier(accesBdd, {
    id: ID_S3,
    nom: NOM_S3,
    idJonctionDep: ID_J_S3_DEP,
    idJonctionArr: ID_J_S3_ARR,
    geometrie: GEO_S3,
  });

  await accesBdd.query(
    `INSERT INTO parcours_pilotes (id, nom)
     VALUES
       ($1, 'Roche Écrite'),
       ($2, 'La Possession -> Mafate')`,
    [ID_PARCOURS_ROCHE_ECRITE, ID_PARCOURS_POSSESSION_MAFATE],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilotes_sentiers (parcours_id, sentier_id, ordre)
     VALUES
       ($1, $2, 1),
       ($3, $4, 1)`,
    [ID_PARCOURS_ROCHE_ECRITE, ID_S1, ID_PARCOURS_POSSESSION_MAFATE, ID_S2],
  );
}

describe("CASE-REF-02 — identification sentiers panel pilote et hors panel", () => {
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
    await chargerReferentielPanel(accesBdd);
  });

  it("test_CASE_REF_02_identification_sentiers_panel_pilote_et_hors_panel", async () => {
    // Quand — l'application interroge le référentiel des sentiers.
    const s1 = (await depotReferentiel.lireSentier(ID_S1)) as SentierPanelLu | null;
    const s2 = (await depotReferentiel.lireSentier(ID_S2)) as SentierPanelLu | null;
    const s3 = (await depotReferentiel.lireSentier(ID_S3)) as SentierPanelLu | null;

    // Alors — S1 et S2 appartiennent au panel pilote.
    expect(s1).not.toBeNull();
    expect(s2).not.toBeNull();
    expect((s1 as SentierPanelLu).id).toBe(ID_S1);
    expect((s1 as SentierPanelLu).nom).toBe(NOM_S1);
    expect((s1 as SentierPanelLu).estPanelPilote).toBe(true);
    expect((s2 as SentierPanelLu).id).toBe(ID_S2);
    expect((s2 as SentierPanelLu).nom).toBe(NOM_S2);
    expect((s2 as SentierPanelLu).estPanelPilote).toBe(true);

    // Et — S3 hors panel (cas limite 3) mais toujours présent / lisible.
    expect(s3).not.toBeNull();
    expect((s3 as SentierPanelLu).id).toBe(ID_S3);
    expect((s3 as SentierPanelLu).nom).toBe(NOM_S3);
    expect((s3 as SentierPanelLu).estPanelPilote).toBe(false);
  });
});
