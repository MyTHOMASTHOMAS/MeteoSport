/**
 * CASE-REF-04 — Exclusion d'un sentier absent du référentiel et distinction
 * de noms identiques par ID (R-01, REQ-032) — SPEC-REF-01 AC-4 (cas limite 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service (ADR-011 pts 1, 6, 7, 14) : `db-test` PostGIS +
 * `Horloge` / TZ=UTC ; lecture via `referential.repository` (SRV-LIB-011) /
 * `trail-graph.service` (SRV-SVC-017) ; port `SRV-TYP-005`.
 * Hors portée : exclusion HTTP itinéraire (`CASE-TRAIL-*`), import hors
 * La Réunion (`CASE-REF-16`).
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

/** Sentiers en db-test — Données CASE (homonymes, cas limite 4). */
const ID_PITON_NORD = "sentier-piton-nord";
const ID_PITON_SUD = "sentier-piton-sud";
const NOM_PITON = "Sentier du Piton";

/** Sentier absent — Données / Gherkin (R-01). */
const ID_SAUVAGE_ABSENT = "sentier-sauvage-inconnu";
const NOM_SAUVAGE_ABSENT = "Sentier Sauvage Hors Référentiel";

const ID_J_NORD_DEP = "ref04-jonction-nord-dep";
const ID_J_NORD_ARR = "ref04-jonction-nord-arr";
const ID_J_SUD_DEP = "ref04-jonction-sud-dep";
const ID_J_SUD_ARR = "ref04-jonction-sud-arr";

/**
 * Géométries minimales La Réunion (secteur Piton).
 * Emprise de recherche chevauchant aussi la zone où serait le sentier sauvage.
 */
const GEO_PITON_NORD = Object.freeze([
  Object.freeze([55.47, -21.1, 1800] as const),
  Object.freeze([55.48, -21.11, 1900] as const),
]);
const GEO_PITON_SUD = Object.freeze([
  Object.freeze([55.475, -21.15, 1700] as const),
  Object.freeze([55.485, -21.16, 1850] as const),
]);

/** Emprise secteur (bbox) couvrant nord + sud + zone « sauvage » absente. */
const EMPRISE_SECTEUR = Object.freeze({
  minLongitude: 55.46,
  minLatitude: -21.2,
  maxLongitude: 55.5,
  maxLatitude: -21.05,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type SentierLu = {
  readonly id: string;
  readonly nom: string;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

async function insererSentier(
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
      `Départ ${params.id}`,
      depart[1],
      depart[0],
      params.idJonctionArr,
      `Arrivée ${params.id}`,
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

async function chargerHomonymesPiton(accesBdd: AccesBdd): Promise<void> {
  await insererSentier(accesBdd, {
    id: ID_PITON_NORD,
    nom: NOM_PITON,
    idJonctionDep: ID_J_NORD_DEP,
    idJonctionArr: ID_J_NORD_ARR,
    geometrie: GEO_PITON_NORD,
  });
  await insererSentier(accesBdd, {
    id: ID_PITON_SUD,
    nom: NOM_PITON,
    idJonctionDep: ID_J_SUD_DEP,
    idJonctionArr: ID_J_SUD_ARR,
    geometrie: GEO_PITON_SUD,
  });
  // Aucun INSERT pour ID_SAUVAGE_ABSENT — absent du référentiel (R-01).
}

/**
 * Lecture par id — Résultat attendu CASE `findTrailById` ≡ `lireSentier`
 * (convention FR dépôt SRV-LIB-011 / REF-01..02).
 */
async function findTrailById(
  depot: DepotReferentiel,
  id: string,
): Promise<SentierLu | null> {
  const lu = await depot.lireSentier(id);
  return (lu as SentierLu | null) ?? null;
}

describe("CASE-REF-04 — sentier absent jamais proposé et homonymes distincts par id", () => {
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
    await chargerHomonymesPiton(accesBdd);
  });

  it("test_CASE_REF_04_sentier_absent_jamais_propose_et_homonymes_distingues_par_id", async () => {
    // Quand — lecture par identifiant inconnu (Résultat : findTrailById → null).
    const absent = await findTrailById(depotReferentiel, ID_SAUVAGE_ABSENT);
    expect(absent).toBeNull();

    // Alors — homonymes distincts par id interne (cas limite 4).
    const nord = await findTrailById(depotReferentiel, ID_PITON_NORD);
    const sud = await findTrailById(depotReferentiel, ID_PITON_SUD);
    expect(nord).not.toBeNull();
    expect(sud).not.toBeNull();
    expect((nord as SentierLu).id).toBe(ID_PITON_NORD);
    expect((nord as SentierLu).nom).toBe(NOM_PITON);
    expect((sud as SentierLu).id).toBe(ID_PITON_SUD);
    expect((sud as SentierLu).nom).toBe(NOM_PITON);
    expect((nord as SentierLu).id).not.toBe((sud as SentierLu).id);

    // Et — liste du secteur : cardinal 2, uniquement les deux pitons.
    const listeSecteur = (await depotReferentiel.rechercherSentiersParSecteur(
      EMPRISE_SECTEUR,
    )) as SentierLu[];

    expect(Array.isArray(listeSecteur)).toBe(true);
    expect(listeSecteur.length).toBe(2);

    const ids = listeSecteur.map((s) => s.id).sort();
    expect(ids).toEqual([ID_PITON_NORD, ID_PITON_SUD].sort());

    const noms = new Set(listeSecteur.map((s) => s.nom));
    expect(noms.has(NOM_PITON)).toBe(true);
    expect(noms.has(NOM_SAUVAGE_ABSENT)).toBe(false);

    for (const element of listeSecteur) {
      expect(element.id).not.toBe(ID_SAUVAGE_ABSENT);
      expect(element.nom).not.toBe(NOM_SAUVAGE_ABSENT);
    }
  });
});
