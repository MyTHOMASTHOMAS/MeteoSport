/**
 * CASE-REF-22 — Chargement de la table d'alias et refus non bloquant des
 * conflits intra-fichier et inter-imports — SPEC-REF-04 AC-9
 * (cas limites 12 et 12 bis).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-002/007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012, alias avec sentiers) ;
 * contrôles unicité alias `domain/referential` (SRV-DOM-017) ;
 * lecture SRV-LIB-011 ; schémas SRV-CFG-004.
 * Hors portée : rattachement état externe via alias (`CASE-REF-33`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceImportReferentiels` ← SRV-SVC-016
 * - `creerReferentialImportRepository` ← SRV-LIB-012
 * - `creerReferentialRepository` ← SRV-LIB-011
 * - `DepotReferentiel` ← SRV-TYP-005 ; `LecteurDonneesDemarrage` ← SRV-TYP-013
 * - `Horloge` ← SRV-TYP-001 ; schémas ← SRV-CFG-004
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerReferentialImportRepository } from "../../../src/libs/db/referential-import.repository.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerServiceImportReferentiels } from "../../../src/services/referential/referential-import.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

const CHEMIN_FICHIER_IMPORT =
  "server/tests/fixtures/ref/case-ref-22-import.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** Identifiants / alias — Données CASE. */
const ID_S_A = "S_A";
const ID_S_B = "S_B";
const ID_S_C = "S_C";
const ID_S_D = "S_D";
const ID_S_E = "S_E";

const ALIAS_EXT_100 = "EXT-100";
const ALIAS_EXT_200 = "EXT-200";
const ALIAS_EXT_AMBIGU = "EXT-AMBIGU";

/** Motifs — Gherkin / Données CASE. */
const MOTIF_CORRESPONDANCE_AMBIGUE = "correspondance ambiguë";
const MOTIF_ALIAS_DEJA_UTILISE =
  "alias déjà utilisé par un autre élément en base";

/** Compte rendu — Résultat attendu : 2 + 1 refus d'alias. */
const REFUS_ALIAS_AMBIGUS = 2;
const REFUS_ALIAS_INTER_IMPORT = 1;

const ID_J_A_DEP = "ref22-j-a-dep";
const ID_J_A_ARR = "ref22-j-a-arr";
const ID_J_B_DEP = "ref22-j-b-dep";
const ID_J_B_ARR = "ref22-j-b-arr";
const ID_J_C_DEP = "ref22-j-c-dep";
const ID_J_C_ARR = "ref22-j-c-arr";
const ID_J_D_DEP = "ref22-j-d-dep";
const ID_J_D_ARR = "ref22-j-d-arr";
const ID_J_E_DEP = "ref22-j-e-dep";
const ID_J_E_ARR = "ref22-j-e-arr";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type LigneRefus = {
  readonly id?: string;
  readonly identifiant?: string;
  readonly alias?: string;
  readonly motif: string;
};

type CompteRenduImport = {
  readonly ajoutes: number;
  readonly misAJour: number;
  readonly refuses: number;
  readonly detailsRefus?: readonly LigneRefus[];
  readonly refusesDetails?: readonly LigneRefus[];
  readonly aliasRefuses?: readonly LigneRefus[];
};

type ServiceImportReferentiels = {
  importer: (cheminFichier: string) => Promise<CompteRenduImport>;
};

type AliasLu = {
  readonly alias: string;
  readonly element_id: string;
};

function geoJsonLineStringZ(
  lon0: number,
  lat0: number,
  lon1: number,
  lat1: number,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: [
      [lon0, lat0, 800],
      [lon1, lat1, 820],
    ],
  });
}

function creerSentierImport(params: {
  readonly id: string;
  readonly jonctionDepartId: string;
  readonly jonctionArriveeId: string;
  readonly lon0: number;
  readonly lat0: number;
  readonly lon1: number;
  readonly lat1: number;
  readonly aliasSource?: string;
}) {
  return Object.freeze({
    id: params.id,
    nom: `Sentier ${params.id}`,
    cotationOfficielle: "T2",
    jonctionDepartId: params.jonctionDepartId,
    jonctionArriveeId: params.jonctionArriveeId,
    aliasSource: params.aliasSource,
    trace: Object.freeze({
      type: "LineString",
      coordinates: Object.freeze([
        Object.freeze([params.lon0, params.lat0, 800]),
        Object.freeze([params.lon1, params.lat1, 820]),
      ]),
    }),
  });
}

function extraireRefusAlias(
  compteRendu: CompteRenduImport,
): readonly LigneRefus[] {
  const dedies = compteRendu.aliasRefuses ?? [];
  const generiques = [
    ...(compteRendu.detailsRefus ?? []),
    ...(compteRendu.refusesDetails ?? []),
  ].filter((l) => {
    const motif = l.motif.toLowerCase();
    return (
      motif.includes("alias") ||
      motif.includes("ambigu") ||
      motif.includes("correspondance")
    );
  });
  return Object.freeze([...dedies, ...generiques]);
}

function motifContient(motif: string, fragments: readonly string[]): boolean {
  const normalise = motif.toLowerCase();
  return fragments.some((f) => normalise.includes(f.toLowerCase()));
}

async function chargerSentierSA(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'S_A départ', -21.05, 55.43),
       ($2, 'S_A arrivée', -21.06, 55.44)`,
    [ID_J_A_DEP, ID_J_A_ARR],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, cotation_officielle,
       jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, 'Sentier S_A', 'T2', $2, $3,
       ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)
     )`,
    [
      ID_S_A,
      ID_J_A_DEP,
      ID_J_A_ARR,
      geoJsonLineStringZ(55.43, -21.05, 55.44, -21.06),
    ],
  );

  await accesBdd.query(
    `INSERT INTO alias_sources (alias, element_id)
     VALUES ($1, $2)`,
    [ALIAS_EXT_100, ID_S_A],
  );
}

const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_B_DEP,
      nom: "S_B départ",
      position: Object.freeze({ lon: 55.45, lat: -21.07 }),
    }),
    Object.freeze({
      id: ID_J_B_ARR,
      nom: "S_B arrivée",
      position: Object.freeze({ lon: 55.46, lat: -21.08 }),
    }),
    Object.freeze({
      id: ID_J_C_DEP,
      nom: "S_C départ",
      position: Object.freeze({ lon: 55.47, lat: -21.09 }),
    }),
    Object.freeze({
      id: ID_J_C_ARR,
      nom: "S_C arrivée",
      position: Object.freeze({ lon: 55.48, lat: -21.1 }),
    }),
    Object.freeze({
      id: ID_J_D_DEP,
      nom: "S_D départ",
      position: Object.freeze({ lon: 55.49, lat: -21.11 }),
    }),
    Object.freeze({
      id: ID_J_D_ARR,
      nom: "S_D arrivée",
      position: Object.freeze({ lon: 55.5, lat: -21.12 }),
    }),
    Object.freeze({
      id: ID_J_E_DEP,
      nom: "S_E départ",
      position: Object.freeze({ lon: 55.51, lat: -21.13 }),
    }),
    Object.freeze({
      id: ID_J_E_ARR,
      nom: "S_E arrivée",
      position: Object.freeze({ lon: 55.52, lat: -21.14 }),
    }),
  ]),
  sentiers: Object.freeze([
    creerSentierImport({
      id: ID_S_C,
      jonctionDepartId: ID_J_C_DEP,
      jonctionArriveeId: ID_J_C_ARR,
      lon0: 55.47,
      lat0: -21.09,
      lon1: 55.48,
      lat1: -21.1,
      aliasSource: ALIAS_EXT_200,
    }),
    creerSentierImport({
      id: ID_S_D,
      jonctionDepartId: ID_J_D_DEP,
      jonctionArriveeId: ID_J_D_ARR,
      lon0: 55.49,
      lat0: -21.11,
      lon1: 55.5,
      lat1: -21.12,
      aliasSource: ALIAS_EXT_AMBIGU,
    }),
    creerSentierImport({
      id: ID_S_E,
      jonctionDepartId: ID_J_E_DEP,
      jonctionArriveeId: ID_J_E_ARR,
      lon0: 55.51,
      lat0: -21.13,
      lon1: 55.52,
      lat1: -21.14,
      aliasSource: ALIAS_EXT_AMBIGU,
    }),
    creerSentierImport({
      id: ID_S_B,
      jonctionDepartId: ID_J_B_DEP,
      jonctionArriveeId: ID_J_B_ARR,
      lon0: 55.45,
      lat0: -21.07,
      lon1: 55.46,
      lat1: -21.08,
      aliasSource: ALIAS_EXT_100,
    }),
  ]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([]),
  parcoursPilotes: Object.freeze([]),
});

function creerLecteurImport(
  fichiersParChemin: ReadonlyMap<string, unknown>,
  rapportsEcrits: { chemin: string; contenu: unknown }[],
): LecteurDonneesDemarrage {
  return {
    lireEnvironnementBrut: () => ({}),
    lireFichierTexte: async (chemin: string) => {
      const contenu = fichiersParChemin.get(chemin);
      if (contenu === undefined) {
        throw new Error(`Fichier d'import introuvable: ${chemin}`);
      }
      return JSON.stringify(contenu);
    },
    lireFichierJson: async (chemin: string) => {
      const contenu = fichiersParChemin.get(chemin);
      if (contenu === undefined) {
        throw new Error(`Fichier d'import introuvable: ${chemin}`);
      }
      return structuredClone(contenu);
    },
    ecrireRapport: async (chemin: string, contenu: unknown) => {
      rapportsEcrits.push({ chemin, contenu });
    },
  } as LecteurDonneesDemarrage;
}

async function listerAliasSources(
  accesBdd: AccesBdd,
): Promise<readonly AliasLu[]> {
  const resultat = await accesBdd.query(
    `SELECT alias, element_id
       FROM alias_sources
      ORDER BY alias, element_id`,
  );
  return Object.freeze(
    resultat.rows.map((r) =>
      Object.freeze({
        alias: String(r.alias),
        element_id: String(r.element_id),
      }),
    ),
  );
}

describe("CASE-REF-22 — table alias refus non bloquant conflits fichier et base", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let serviceImport: ServiceImportReferentiels;
  let fichiersParChemin: Map<string, unknown>;
  let rapportsEcrits: { chemin: string; contenu: unknown }[];
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    fichiersParChemin = new Map();
    rapportsEcrits = [];

    const lecteur = creerLecteurImport(fichiersParChemin, rapportsEcrits);
    const depotImport = creerReferentialImportRepository({ accesBdd });
    depotReferentiel = creerReferentialRepository({
      accesBdd,
      echelleCotationOfficielle: ECHELLE_COTATION_OFFICIELLE,
    });

    serviceImport = creerServiceImportReferentiels({
      horloge,
      depotImport,
      depotReferentiel,
      lecteurDonnees: lecteur,
      echelleCotationOfficielle: ECHELLE_COTATION_OFFICIELLE,
    }) as ServiceImportReferentiels;
  });

  afterAll(async () => {
    if (fermerDependances !== undefined) {
      await fermerDependances();
    }
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    fichiersParChemin.clear();
    rapportsEcrits.length = 0;
    await chargerSentierSA(accesBdd);
  });

  it("test_CASE_REF_22_table_alias_refus_non_bloquant_conflits_fichier_et_base", async () => {
    // Étant donné — S_A porte déjà EXT-100 en db-test (Données CASE).
    const aliasAvant = await listerAliasSources(accesBdd);
    expect(aliasAvant).toEqual([
      Object.freeze({ alias: ALIAS_EXT_100, element_id: ID_S_A }),
    ]);

    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import du lot (S_C, S_D, S_E, S_B).
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — 4 éléments chargés (non bloquant).
    expect(await depotReferentiel.lireSentier(ID_S_C)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_D)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_E)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_B)).not.toBeNull();

    // Et — table alias : uniquement EXT-100→S_A et EXT-200→S_C.
    const aliasApres = await listerAliasSources(accesBdd);
    expect(aliasApres).toEqual([
      Object.freeze({ alias: ALIAS_EXT_100, element_id: ID_S_A }),
      Object.freeze({ alias: ALIAS_EXT_200, element_id: ID_S_C }),
    ]);
    expect(aliasApres.some((a) => a.alias === ALIAS_EXT_AMBIGU)).toBe(false);
    expect(
      aliasApres.some(
        (a) => a.alias === ALIAS_EXT_100 && a.element_id === ID_S_B,
      ),
    ).toBe(false);

    // Et — compte rendu : 2 refus ambiguïté + 1 refus inter-import.
    const refusAlias = extraireRefusAlias(compteRendu);
    const refusAmbigus = refusAlias.filter((l) =>
      motifContient(l.motif, [
        MOTIF_CORRESPONDANCE_AMBIGUE,
        "correspondance ambiguë",
        "ambigu",
      ]),
    );
    expect(refusAmbigus.length).toBe(REFUS_ALIAS_AMBIGUS);

    const refusInterImport = refusAlias.filter((l) =>
      motifContient(l.motif, [
        MOTIF_ALIAS_DEJA_UTILISE,
        "déjà utilisé",
        "deja utilise",
        "autre élément",
        "autre element",
        "en base",
      ]),
    );
    expect(refusInterImport.length).toBe(REFUS_ALIAS_INTER_IMPORT);
  });
});
