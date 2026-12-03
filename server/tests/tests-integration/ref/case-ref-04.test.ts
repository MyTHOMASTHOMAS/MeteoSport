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
  const variant = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(
    16,
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Sentiers en db-test — Données CASE (homonymes, cas limite 4). */
const ID_PITON_NORD = uuidTest("sentier-piton-nord");
const ID_PITON_SUD = uuidTest("sentier-piton-sud");
const NOM_PITON = "Sentier du Piton";

/** Sentier absent — Données / Gherkin (R-01). */
const ID_SAUVAGE_ABSENT = uuidTest("sentier-sauvage-inconnu");
const NOM_SAUVAGE_ABSENT = "Sentier Sauvage Hors Référentiel";

const ID_J_NORD_DEP = uuidTest("ref04-jonction-nord-dep");
const ID_J_NORD_ARR = uuidTest("ref04-jonction-nord-arr");
const ID_J_SUD_DEP = uuidTest("ref04-jonction-sud-dep");
const ID_J_SUD_ARR = uuidTest("ref04-jonction-sud-arr");

/**
 * Géométries minimales La Réunion (secteur Piton).
 * Emprise de recherche chevauchant aussi la zone où serait le sentier sauvage.
 */
const GEO_PITON_NORD = Object.freeze([
  Object.freeze([55.47, -21.1, 1800] as const),
  Object.freeze([55.48, -21.11, 1900] as const),
] as const);
const GEO_PITON_SUD = Object.freeze([
  Object.freeze([55.475, -21.15, 1700] as const),
  Object.freeze([55.485, -21.16, 1850] as const),
] as const);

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
    readonly geometrie: readonly [
      readonly [number, number, number],
      readonly [number, number, number],
    ];
  },
): Promise<void> {
  const [depart, arrivee] = params.geometrie;
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [params.id, params.nom, INSTANT_FIXE],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       1500, 120, 0
     )`,
    [params.id, geoJsonLineStringZ(params.geometrie)],
  );
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [
      params.idJonctionDep,
      depart[0],
      depart[1],
      depart[2],
      params.idJonctionArr,
      arrivee[0],
      arrivee[1],
      arrivee[2],
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [params.idJonctionDep, params.idJonctionArr, params.id],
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
