/**
 * CASE-REF-20 — Refus à l'import d'un sentier sans altitude sur une partie
 * de son tracé — SPEC-REF-04 AC-7 (cas limite 9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) ; contrôle altitude
 * `domain/referential` (SRV-DOM-017) ; lecture SRV-LIB-011 ;
 * schémas LineString à altitude SRV-CFG-004.
 * Hors portée : filets moteurs altitude (`CASE-CALC-01`, `09`, `15`, `39`).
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
import { creerReferentialImportRepository } from "../../../src/libs/db/referential-import.repository.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerServiceImportReferentiels } from "../../../src/services/referential/referential-import.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

const CHEMIN_FICHIER_IMPORT =
  "server/tests/fixtures/ref/case-ref-20-import.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/**
 * UUID déterministe dérivé d'une clé lisible : les clés du MPD sont des UUID
 * (identifiants des Données CASE convertis, comme dans les autres CASE-REF).
 */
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

/** Identifiants — Données CASE. */
const ID_S_VALIDE = uuidTest("S_VALIDE");
const ID_S_SANS_ALTITUDE = uuidTest("S_SANS_ALTITUDE");

/** Compteurs — Résultat attendu. */
const AJOUTES = 1;
const REFUSES = 1;

/**
 * Sommets GeoJSON — Données CASE.
 * S_VALIDE : tous avec Z ; S_SANS_ALTITUDE : 2e sommet 2D sans Z.
 */
const TRACE_S_VALIDE = Object.freeze([
  Object.freeze([55.44, -20.96, 1200] as const),
  Object.freeze([55.445, -20.968, 1380] as const),
]);

const TRACE_S_SANS_ALTITUDE = Object.freeze([
  Object.freeze([55.44, -20.96, 1200] as const),
  Object.freeze([55.445, -20.968] as const),
]);

/**
 * Jonctions (fixtures techniques hors Données CASE — structure import
 * ADR-007 / SRV-CFG-004).
 */
const ID_J_VALIDE_DEP = uuidTest("ref20-j-valide-dep");
const ID_J_VALIDE_ARR = uuidTest("ref20-j-valide-arr");
const ID_J_SANS_ALT_DEP = uuidTest("ref20-j-sans-alt-dep");
const ID_J_SANS_ALT_ARR = uuidTest("ref20-j-sans-alt-arr");

type LigneRefus = {
  readonly id?: string;
  readonly identifiant?: string;
  readonly motif: string;
};

type CompteRenduImport = {
  readonly ajoutes: number;
  readonly misAJour: number;
  readonly refuses: number;
  readonly detailsRefus?: readonly LigneRefus[];
  readonly refusesDetails?: readonly LigneRefus[];
};

type ServiceImportReferentiels = {
  importer: (cheminFichier: string) => Promise<CompteRenduImport>;
};

function extraireDetailsRefus(
  compteRendu: CompteRenduImport,
): readonly { readonly id: string; readonly motif: string }[] {
  const bruts = compteRendu.detailsRefus ?? compteRendu.refusesDetails ?? [];
  return Object.freeze(
    bruts.map((ligne) =>
      Object.freeze({
        id: String(ligne.id ?? ligne.identifiant ?? ""),
        motif: ligne.motif,
      }),
    ),
  );
}

const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_VALIDE_DEP,
      nom: "Départ S_VALIDE",
      position: Object.freeze({ lon: 55.44, lat: -20.96 }),
    }),
    Object.freeze({
      id: ID_J_VALIDE_ARR,
      nom: "Arrivée S_VALIDE",
      position: Object.freeze({ lon: 55.445, lat: -20.968 }),
    }),
    Object.freeze({
      id: ID_J_SANS_ALT_DEP,
      nom: "Départ S_SANS_ALTITUDE",
      position: Object.freeze({ lon: 55.44, lat: -20.96 }),
    }),
    Object.freeze({
      id: ID_J_SANS_ALT_ARR,
      nom: "Arrivée S_SANS_ALTITUDE",
      position: Object.freeze({ lon: 55.445, lat: -20.968 }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_S_VALIDE,
      nom: "Sentier valide",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_VALIDE_DEP,
      jonctionArriveeId: ID_J_VALIDE_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S_VALIDE.map((c) => Object.freeze([...c])),
      }),
    }),
    Object.freeze({
      id: ID_S_SANS_ALTITUDE,
      nom: "Sentier sans altitude",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_SANS_ALT_DEP,
      jonctionArriveeId: ID_J_SANS_ALT_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S_SANS_ALTITUDE.map((c) => Object.freeze([...c])),
      }),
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
    lireFichierTexte: (chemin: string) => {
      const contenu = fichiersParChemin.get(chemin);
      if (contenu === undefined) {
        return Promise.reject(
          new Error(`Fichier d'import introuvable: ${chemin}`),
        );
      }
      return Promise.resolve(JSON.stringify(contenu));
    },
    lireFichierJson: (chemin: string) => {
      const contenu = fichiersParChemin.get(chemin);
      if (contenu === undefined) {
        return Promise.reject(
          new Error(`Fichier d'import introuvable: ${chemin}`),
        );
      }
      return Promise.resolve(structuredClone(contenu));
    },
    ecrireRapport: (chemin: string, contenu: unknown) => {
      rapportsEcrits.push({ chemin, contenu });
      return Promise.resolve();
    },
  };
}

describe("CASE-REF-20 — refus import sentier sans altitude", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: ReturnType<typeof creerReferentialRepository>;
  let serviceImport: ServiceImportReferentiels;
  let fichiersParChemin: Map<string, unknown>;
  let rapportsEcrits: { chemin: string; contenu: unknown }[];
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(() => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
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
    });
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

  it("test_CASE_REF_20_refus_import_sentier_sans_altitude", async () => {
    // Étant donné — fichier avec S_VALIDE (3D) et S_SANS_ALTITUDE (2e sommet 2D).
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import sur db-test.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — 1 ajouté / 1 refusé (Résultat attendu).
    expect(compteRendu.ajoutes).toBe(AJOUTES);
    expect(compteRendu.refuses).toBe(REFUSES);

    expect(await depotReferentiel.lireSentier(ID_S_VALIDE)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_SANS_ALTITUDE)).toBeNull();

    // Et — motif explicite : contient « S_SANS_ALTITUDE » et « altitude »
    // (Résultat attendu CASE).
    const details = extraireDetailsRefus(compteRendu);
    const refus = details.find((d) => d.id === ID_S_SANS_ALTITUDE);
    expect(refus).toBeDefined();
    const texteMotif = `${refus!.id} ${refus!.motif}`;
    expect(texteMotif).toContain(ID_S_SANS_ALTITUDE);
    expect(texteMotif.toLowerCase()).toContain("altitude");
    expect(refus!.motif.toLowerCase()).toContain("altitude");
  });
});
