/**
 * CASE-REF-24 — Conservation lors de l'import de la date de mise à jour
 * source des points d'eau — SPEC-REF-04 AC-11 (REQ-104, R-07).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-005/007) :
 * `db-test` PostGIS + `Horloge.maintenant()` figée / TZ=UTC ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) ; lecture SRV-LIB-011 ;
 * schémas SRV-CFG-004 ; date source SHD-SCH-001 / SHD-SCH-012.
 * Hors portée : péremption / repli R-07 (`CASE-REF-13`, `CASE-CALC-38`).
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

/**
 * Horloge d'exécution d'import — Données CASE
 * (`2026-06-15T09:00:00+04:00`, TZ=UTC → 2026-06-15T05:00:00.000Z).
 */
const INSTANT_IMPORT = "2026-06-15T09:00:00.000+04:00";

/**
 * Date source externe PE_EXTERNE — Données / Résultat attendu
 * (`2026-05-20T14:30:00+04:00` → `2026-05-20T10:30:00.000Z`).
 */
const DATE_SOURCE_EXTERNE = "2026-05-20T14:30:00.000+04:00";
const DATE_SOURCE_EXTERNE_UTC = "2026-05-20T10:30:00.000Z";

const CHEMIN_FICHIER_IMPORT =
  "server/tests/fixtures/ref/case-ref-24-import.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** Identifiants — Données CASE. */
const ID_S1 = "S1";
const ID_PE_EXTERNE = "PE_EXTERNE";
const ID_PE_INTERNE = "PE_INTERNE";

const ID_J_DEP = "ref24-j-s1-dep";
const ID_J_ARR = "ref24-j-s1-arr";

const TRACE_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type CompteRenduImport = {
  readonly ajoutes: number;
  readonly misAJour: number;
  readonly refuses: number;
};

type ServiceImportReferentiels = {
  importer: (cheminFichier: string) => Promise<CompteRenduImport>;
};

type PointEauLu = {
  readonly id: string;
  readonly dateMiseAJourSource?: string | Date | null;
  readonly date_mise_a_jour_source?: string | Date | null;
  readonly dateSource?: string | Date | null;
};

function lireDateSource(point: PointEauLu): string | null {
  const brut =
    point.dateMiseAJourSource ??
    point.date_mise_a_jour_source ??
    point.dateSource;
  if (brut === null || brut === undefined) {
    return null;
  }
  return new Date(brut).toISOString();
}

/**
 * Fichier d'import — Données CASE :
 * S1 + PE_EXTERNE (date source) + PE_INTERNE (date null).
 */
const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_DEP,
      nom: "Départ S1",
      position: Object.freeze({ lon: 55.43, lat: -21.05 }),
    }),
    Object.freeze({
      id: ID_J_ARR,
      nom: "Arrivée S1",
      position: Object.freeze({ lon: 55.44, lat: -21.06 }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_S1,
      nom: "Sentier S1",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_DEP,
      jonctionArriveeId: ID_J_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S1.map((c) => Object.freeze([...c])),
      }),
    }),
  ]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([
    Object.freeze({
      id: ID_PE_EXTERNE,
      nom: "PE externe",
      position: Object.freeze({ lat: -21.05, lon: 55.43 }),
      sentierIds: Object.freeze([ID_S1]),
      dateMiseAJourSource: DATE_SOURCE_EXTERNE,
    }),
    Object.freeze({
      id: ID_PE_INTERNE,
      nom: "PE interne",
      position: Object.freeze({ lat: -21.055, lon: 55.435 }),
      sentierIds: Object.freeze([ID_S1]),
      dateMiseAJourSource: null,
    }),
  ]),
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

describe("CASE-REF-24 — import conserve date mise à jour source points d'eau", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let serviceImport: ServiceImportReferentiels;
  let fichiersParChemin: Map<string, unknown>;
  let rapportsEcrits: { chemin: string; contenu: unknown }[];
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_IMPORT),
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
  });

  it("test_CASE_REF_24_import_conserve_date_mise_a_jour_source_points_eau", async () => {
    // Étant donné — fichier S1 + PE_EXTERNE (date) + PE_INTERNE (null).
    // Horloge = 2026-06-15T09:00:00+04:00 (Données CASE).
    expect(horloge.maintenant().toISOString()).toBe(
      new Date(INSTANT_IMPORT).toISOString(),
    );
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import exécuté.
    await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    const pointsEau = (await depotReferentiel.listerPointsEau(
      ID_S1,
    )) as readonly PointEauLu[];

    const peExterne = pointsEau.find((p) => p.id === ID_PE_EXTERNE);
    const peInterne = pointsEau.find((p) => p.id === ID_PE_INTERNE);
    expect(peExterne).toBeDefined();
    expect(peInterne).toBeDefined();

    // Alors — PE_EXTERNE conserve exactement la date source
    // (pas la date d'import 2026-06-15).
    expect(lireDateSource(peExterne!)).toBe(DATE_SOURCE_EXTERNE_UTC);
    expect(lireDateSource(peExterne!)).not.toBe(
      new Date(INSTANT_IMPORT).toISOString(),
    );

    // Et — PE_INTERNE reste null (zéro date inventée).
    expect(lireDateSource(peInterne!)).toBeNull();
  });
});
