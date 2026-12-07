/**
 * CASE-REF-16 — Refus des éléments incomplets ou hors La Réunion (PostGIS)
 * sans bloquer les valides — SPEC-REF-04 AC-3
 * (Contrainte 4 ; cas limites 1 et 2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-002/007) :
 * `db-test` PostGIS + contour La Réunion + `Horloge` / TZ=UTC ;
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) +
 * `referential.repository` (SRV-LIB-011) ; contrôles
 * `domain/referential` (SRV-DOM-017) ; schémas SRV-CFG-004 ;
 * SHD-CST-007 (emprise) ; lecture fichier SRV-TYP-013.
 * Hors portée : altitude partielle (`CASE-REF-20`) ; fichier illisible
 * (`CASE-REF-18`) ; filet affichage cotation (`CASE-TRAIL-25`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceImportReferentiels` ←
 *   `server/src/services/referential/referential-import.service.js`
 *   (SRV-SVC-016, signature-server-services.md)
 * - `creerReferentialImportRepository` ←
 *   `server/src/libs/db/referential-import.repository.js`
 *   (SRV-LIB-012, signature-server-libs.md)
 * - `creerReferentialRepository` ←
 *   `server/src/libs/db/referential.repository.js`
 *   (SRV-LIB-011, signature-server-libs.md)
 * - `DepotReferentiel` ← SRV-TYP-005 ; `LecteurDonneesDemarrage` ← SRV-TYP-013
 * - `Horloge` ← SRV-TYP-001 (`signature-server-fondations.md`)
 * - schémas import ← SRV-CFG-004 ; emprise ← SHD-CST-007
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
  "server/tests/fixtures/ref/case-ref-16-import.json";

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

/** Identifiants valides — Données CASE. */
const ID_S_OK = uuidTest("S_OK");
const ID_SP_OK = uuidTest("SP_OK");
const ID_PE_OK = uuidTest("PE_OK");

/** Identifiants invalides — Données CASE. */
const ID_S_SANS_COTATION = uuidTest("S_SANS_COTATION");
const ID_S_SANS_TRACE = uuidTest("S_SANS_TRACE");
const ID_SP_SANS_POS = uuidTest("SP_SANS_POS");
const ID_PE_SANS_POS = uuidTest("PE_SANS_POS");
const ID_SP_MAURICE = uuidTest("SP_MAURICE");
const ID_S_HORS_CONTOUR = uuidTest("S_HORS_CONTOUR");

/** Position Île Maurice — Données CASE. */
const LAT_MAURICE = -20.16;
const LON_MAURICE = 57.5;

/** Motifs attendus (Résultat attendu / Données CASE). */
const MOTIF_COTATION = "cotation officielle manquante";
const MOTIF_HORS_REUNION = "hors La Réunion";

/** Compteurs — Résultat attendu. */
const AJOUTES = 3;
const REFUSES = 6;

/**
 * Jonctions / géométries à La Réunion (fixtures techniques hors Données CASE
 * pour les éléments structurellement valides — ADR-007 / SRV-CFG-004).
 */
const ID_J_OK_DEP = uuidTest("ref16-j-ok-dep");
const ID_J_OK_ARR = uuidTest("ref16-j-ok-arr");
const ID_J_SANS_COT_DEP = uuidTest("ref16-j-sans-cot-dep");
const ID_J_SANS_COT_ARR = uuidTest("ref16-j-sans-cot-arr");
const ID_J_SANS_TRACE_DEP = uuidTest("ref16-j-sans-trace-dep");
const ID_J_SANS_TRACE_ARR = uuidTest("ref16-j-sans-trace-arr");
const ID_J_HORS_DEP = uuidTest("ref16-j-hors-dep");
const ID_J_HORS_ARR = uuidTest("ref16-j-hors-arr");

const TRACE_S_OK = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);

/**
 * Tracé S_HORS_CONTOUR : un sommet hors contour (mer / hors île) —
 * Données CASE (cas limite 2).
 */
const TRACE_S_HORS_CONTOUR = Object.freeze([
  Object.freeze([55.43, -21.05, 100] as const),
  Object.freeze([57.5, -20.16, 0] as const),
]);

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

function motifContient(motif: string, fragments: readonly string[]): boolean {
  const normalise = motif.toLowerCase();
  return fragments.some((f) => normalise.includes(f.toLowerCase()));
}

const FICHIER_IMPORT_MIXTE = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_OK_DEP,
      nom: "Départ S_OK",
      position: Object.freeze({ lon: 55.43, lat: -21.05 }),
    }),
    Object.freeze({
      id: ID_J_OK_ARR,
      nom: "Arrivée S_OK",
      position: Object.freeze({ lon: 55.44, lat: -21.06 }),
    }),
    Object.freeze({
      id: ID_J_SANS_COT_DEP,
      nom: "Départ sans cotation",
      position: Object.freeze({ lon: 55.45, lat: -21.07 }),
    }),
    Object.freeze({
      id: ID_J_SANS_COT_ARR,
      nom: "Arrivée sans cotation",
      position: Object.freeze({ lon: 55.46, lat: -21.08 }),
    }),
    Object.freeze({
      id: ID_J_SANS_TRACE_DEP,
      nom: "Départ sans tracé",
      position: Object.freeze({ lon: 55.47, lat: -21.09 }),
    }),
    Object.freeze({
      id: ID_J_SANS_TRACE_ARR,
      nom: "Arrivée sans tracé",
      position: Object.freeze({ lon: 55.48, lat: -21.1 }),
    }),
    Object.freeze({
      id: ID_J_HORS_DEP,
      nom: "Départ hors contour",
      position: Object.freeze({ lon: 55.43, lat: -21.05 }),
    }),
    Object.freeze({
      id: ID_J_HORS_ARR,
      nom: "Arrivée hors contour",
      position: Object.freeze({ lon: LON_MAURICE, lat: LAT_MAURICE }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_S_OK,
      nom: "Sentier OK",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_OK_DEP,
      jonctionArriveeId: ID_J_OK_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S_OK.map((c) => Object.freeze([...c])),
      }),
    }),
    Object.freeze({
      id: ID_S_SANS_COTATION,
      nom: "Sentier sans cotation",
      cotationOfficielle: null,
      jonctionDepartId: ID_J_SANS_COT_DEP,
      jonctionArriveeId: ID_J_SANS_COT_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: Object.freeze([
          Object.freeze([55.45, -21.07, 700]),
          Object.freeze([55.46, -21.08, 720]),
        ]),
      }),
    }),
    Object.freeze({
      id: ID_S_SANS_TRACE,
      nom: "Sentier sans tracé",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_SANS_TRACE_DEP,
      jonctionArriveeId: ID_J_SANS_TRACE_ARR,
      trace: null,
    }),
    Object.freeze({
      id: ID_S_HORS_CONTOUR,
      nom: "Sentier hors contour",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_HORS_DEP,
      jonctionArriveeId: ID_J_HORS_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S_HORS_CONTOUR.map((c) => Object.freeze([...c])),
      }),
    }),
  ]),
  spots: Object.freeze([
    Object.freeze({
      id: ID_SP_OK,
      nom: "Spot OK",
      position: Object.freeze({ lat: -21.0281, lon: 55.2225 }),
      commune: null,
    }),
    Object.freeze({
      id: ID_SP_SANS_POS,
      nom: "Spot sans position",
      position: null,
      commune: null,
    }),
    Object.freeze({
      id: ID_SP_MAURICE,
      nom: "Spot Île Maurice",
      position: Object.freeze({ lat: LAT_MAURICE, lon: LON_MAURICE }),
      commune: null,
    }),
  ]),
  pointsEau: Object.freeze([
    Object.freeze({
      id: ID_PE_OK,
      nom: null,
      position: Object.freeze({ lat: -21.05, lon: 55.43 }),
      sentierIds: Object.freeze([ID_S_OK]),
    }),
    Object.freeze({
      id: ID_PE_SANS_POS,
      nom: "PE sans position",
      position: null,
      sentierIds: Object.freeze([ID_S_OK]),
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

describe("CASE-REF-16 — refus incomplets ou hors La Réunion sans bloquer valides", () => {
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

  it("test_CASE_REF_16_refus_elements_incomplets_ou_hors_la_reunion_sans_bloquer_valides", async () => {
    // Étant donné — db-test PostGIS + fichier mixte (Données CASE).
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT_MIXTE);

    // Quand — import exécuté.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — 3 ajoutés / 6 refusés (Résultat attendu).
    expect(compteRendu.ajoutes).toBe(AJOUTES);
    expect(compteRendu.refuses).toBe(REFUSES);

    // Et — uniquement S_OK, SP_OK, PE_OK présents en base.
    expect(await depotReferentiel.lireSentier(ID_S_OK)).not.toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP_OK)).not.toBeNull();

    const pointsEau = (await depotReferentiel.listerPointsEau(
      ID_S_OK,
    )) as readonly { readonly id: string; readonly nom?: string | null }[];
    const peOk = pointsEau.find((p) => p.id === ID_PE_OK);
    expect(peOk).toBeDefined();
    expect(peOk!.nom ?? null).toBeNull();

    // Et — aucun élément invalide inséré.
    expect(await depotReferentiel.lireSentier(ID_S_SANS_COTATION)).toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_SANS_TRACE)).toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S_HORS_CONTOUR)).toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP_SANS_POS)).toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP_MAURICE)).toBeNull();

    const idsPointsEau = new Set(pointsEau.map((p) => p.id));
    expect(idsPointsEau.has(ID_PE_SANS_POS)).toBe(false);

    // Et — 6 motifs distincts précisant id + cause (Résultat attendu).
    const details = extraireDetailsRefus(compteRendu);
    expect(details.length).toBe(REFUSES);

    const idsRefuses = new Set(details.map((d) => d.id));
    expect(idsRefuses.has(ID_S_SANS_COTATION)).toBe(true);
    expect(idsRefuses.has(ID_S_SANS_TRACE)).toBe(true);
    expect(idsRefuses.has(ID_SP_SANS_POS)).toBe(true);
    expect(idsRefuses.has(ID_PE_SANS_POS)).toBe(true);
    expect(idsRefuses.has(ID_SP_MAURICE)).toBe(true);
    expect(idsRefuses.has(ID_S_HORS_CONTOUR)).toBe(true);

    const refusCotation = details.find((d) => d.id === ID_S_SANS_COTATION);
    expect(refusCotation).toBeDefined();
    expect(
      motifContient(refusCotation!.motif, [
        MOTIF_COTATION,
        "cotation",
        "manquante",
      ]),
    ).toBe(true);

    const refusHorsSpot = details.find((d) => d.id === ID_SP_MAURICE);
    expect(refusHorsSpot).toBeDefined();
    expect(
      motifContient(refusHorsSpot!.motif, [
        MOTIF_HORS_REUNION,
        "hors",
        "Réunion",
        "Reunion",
      ]),
    ).toBe(true);

    const refusHorsSentier = details.find((d) => d.id === ID_S_HORS_CONTOUR);
    expect(refusHorsSentier).toBeDefined();
    expect(
      motifContient(refusHorsSentier!.motif, [
        MOTIF_HORS_REUNION,
        "hors",
        "Réunion",
        "Reunion",
      ]),
    ).toBe(true);

    const refusSansTrace = details.find((d) => d.id === ID_S_SANS_TRACE);
    expect(refusSansTrace).toBeDefined();
    expect(
      motifContient(refusSansTrace!.motif, [
        "tracé",
        "trace",
        "absent",
        "manqu",
      ]),
    ).toBe(true);

    const refusSpotSansPos = details.find((d) => d.id === ID_SP_SANS_POS);
    expect(refusSpotSansPos).toBeDefined();
    expect(
      motifContient(refusSpotSansPos!.motif, ["position", "absente", "manqu"]),
    ).toBe(true);

    const refusPeSansPos = details.find((d) => d.id === ID_PE_SANS_POS);
    expect(refusPeSansPos).toBeDefined();
    expect(
      motifContient(refusPeSansPos!.motif, ["position", "absente", "manqu"]),
    ).toBe(true);
  });
});
