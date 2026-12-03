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

/** Identifiants / alias — Données CASE. */
const ID_S_A = uuidTest("S_A");
const ID_S_B = uuidTest("S_B");
const ID_S_C = uuidTest("S_C");
const ID_S_D = uuidTest("S_D");
const ID_S_E = uuidTest("S_E");

const CODE_SOURCE_ALIAS = "src-onf";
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

const ID_J_A_DEP = uuidTest("ref22-j-a-dep");
const ID_J_A_ARR = uuidTest("ref22-j-a-arr");
const ID_J_B_DEP = uuidTest("ref22-j-b-dep");
const ID_J_B_ARR = uuidTest("ref22-j-b-arr");
const ID_J_C_DEP = uuidTest("ref22-j-c-dep");
const ID_J_C_ARR = uuidTest("ref22-j-c-arr");
const ID_J_D_DEP = uuidTest("ref22-j-d-dep");
const ID_J_D_ARR = uuidTest("ref22-j-d-arr");
const ID_J_E_DEP = uuidTest("ref22-j-e-dep");
const ID_J_E_ARR = uuidTest("ref22-j-e-arr");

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
  readonly activite_id: string;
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
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     ) VALUES (
       $1, 'ONF Réunion', 'État et identifiants des sentiers', 'Quotidienne',
       NULL, 'Licence ouverte', 'Source officielle'
     )
     ON CONFLICT (code_source) DO NOTHING`,
    [CODE_SOURCE_ALIAS],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', 'Sentier S_A', $2::timestamptz)`,
    [ID_S_A, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       1500, 20, 0
     )`,
    [ID_S_A, geoJsonLineStringZ(55.43, -21.05, 55.44, -21.06)],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint(55.43, -21.05, 800), 4326)),
       ($2, ST_SetSRID(ST_MakePoint(55.44, -21.06, 820), 4326))`,
    [ID_J_A_DEP, ID_J_A_ARR],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_J_A_DEP, ID_J_A_ARR, ID_S_A],
  );

  await accesBdd.query(
    `INSERT INTO alias_source (source, alias, activite_id)
     VALUES ($1, $2, $3)`,
    [CODE_SOURCE_ALIAS, ALIAS_EXT_100, ID_S_A],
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
    `SELECT alias, activite_id
       FROM alias_source
      ORDER BY alias, activite_id`,
  );
  return Object.freeze(
    resultat.rows.map((r) =>
      Object.freeze({
        alias: String(r.alias),
        activite_id: String(r.activite_id),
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
      Object.freeze({ alias: ALIAS_EXT_100, activite_id: ID_S_A }),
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
      Object.freeze({ alias: ALIAS_EXT_100, activite_id: ID_S_A }),
      Object.freeze({ alias: ALIAS_EXT_200, activite_id: ID_S_C }),
    ]);
    expect(aliasApres.some((a) => a.alias === ALIAS_EXT_AMBIGU)).toBe(false);
    expect(
      aliasApres.some(
        (a) => a.alias === ALIAS_EXT_100 && a.activite_id === ID_S_B,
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
