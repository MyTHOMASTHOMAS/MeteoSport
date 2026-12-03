/**
 * CASE-REF-19 — Refus d'un point d'eau sans sentier ou au-delà de la
 * distance maximale du tracé (PostGIS) — SPEC-REF-04 AC-6 (cas limite 8).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-002/003/007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; paramètre
 * `distanceMaxPointEauMetres = 500` ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) ; contrôles distance
 * `domain/referential` (SRV-DOM-017) ; lecture SRV-LIB-011 ;
 * schémas SRV-CFG-004 ; catalogue paramètres SRV-CFG-002.
 * Hors portée : sélection itinéraire (`CASE-CALC-18`) ;
 * hors contour La Réunion (`CASE-REF-16`).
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
  "server/tests/fixtures/ref/case-ref-19-import.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/**
 * Paramètre injecté — Données CASE
 * (`distanceMaxPointEauMetres = 500`, en attente confirmation client).
 */
const DISTANCE_MAX_POINT_EAU_METRES = 500;

/** Sentier préexistant — Données / Gherkin. */
const ID_S1 = "S1";
const ID_S_INEXISTANT = "S_INEXISTANT";

/** Points d'eau — Données CASE. */
const ID_PE_PROCHE = "PE_PROCHE";
const ID_PE_SANS_SENTIER = "PE_SANS_SENTIER";
const ID_PE_SENTIER_ABSENT = "PE_SENTIER_ABSENT";
const ID_PE_TROP_LOIN = "PE_TROP_LOIN";

/** Motifs attendus — Données CASE. */
const MOTIF_SENTIER_MANQUANT = "sentier manquant";
const MOTIF_SENTIER_INTROUVABLE = "sentier de rattachement introuvable";
const MOTIF_DISTANCE_DEPASSEE = "distance maximale dépassée";


/** Compteurs — Résultat attendu (points d'eau). */
const AJOUTES_POINTS_EAU = 1;
const REFUSES_POINTS_EAU = 3;

const ID_J_DEP = "ref19-j-s1-dep";
const ID_J_ARR = "ref19-j-s1-arr";

/**
 * Tracé S1 est-ouest à lat ≈ -21.05 (fixture technique).
 * PE_PROCHE / PE_TROP_LOIN placés perpendiculairement pour viser
 * ≈ 180 m et ≈ 1 200 m (Données CASE, ST_Distance sphéroïde).
 */
const TRACE_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.05, 820] as const),
]);

/** ≈ 180 m au nord du tracé (111 320 m/° lat). */
const POS_PE_PROCHE = Object.freeze({
  lon: 55.435,
  lat: -21.05 + 180 / 111_320,
});

/** ≈ 1 200 m au nord du tracé. */
const POS_PE_TROP_LOIN = Object.freeze({
  lon: 55.435,
  lat: -21.05 + 1_200 / 111_320,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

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

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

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

async function chargerSentierS1(accesBdd: AccesBdd): Promise<void> {
  const [dep, arr] = TRACE_S1;

  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'Départ S1', $2, $3),
       ($4, 'Arrivée S1', $5, $6)`,
    [ID_J_DEP, dep[1], dep[0], ID_J_ARR, arr[1], arr[0]],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, cotation_officielle,
       jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES (
       $1, 'Sentier S1', 'T2', $2, $3,
       ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)
     )`,
    [ID_S1, ID_J_DEP, ID_J_ARR, geoJsonLineStringZ(TRACE_S1)],
  );
}

/**
 * Fichier d'import — Données CASE (4 points d'eau).
 * Le sentier S1 est déjà en base (Gherkin).
 */
const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([]),
  sentiers: Object.freeze([]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([
    Object.freeze({
      id: ID_PE_PROCHE,
      nom: "PE proche",
      position: Object.freeze({
        lat: POS_PE_PROCHE.lat,
        lon: POS_PE_PROCHE.lon,
      }),
      sentierIds: Object.freeze([ID_S1]),
    }),
    Object.freeze({
      id: ID_PE_SANS_SENTIER,
      nom: "PE sans sentier",
      position: Object.freeze({ lat: -21.05, lon: 55.435 }),
      sentierIds: Object.freeze([] as string[]),
    }),
    Object.freeze({
      id: ID_PE_SENTIER_ABSENT,
      nom: "PE sentier absent",
      position: Object.freeze({ lat: -21.05, lon: 55.435 }),
      sentierIds: Object.freeze([ID_S_INEXISTANT]),
    }),
    Object.freeze({
      id: ID_PE_TROP_LOIN,
      nom: "PE trop loin",
      position: Object.freeze({
        lat: POS_PE_TROP_LOIN.lat,
        lon: POS_PE_TROP_LOIN.lon,
      }),
      sentierIds: Object.freeze([ID_S1]),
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

describe("CASE-REF-19 — refus point d'eau sans sentier ou hors distance max", () => {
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
      distanceMaxPointEauMetres: DISTANCE_MAX_POINT_EAU_METRES,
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
    await chargerSentierS1(accesBdd);
  });

  it("test_CASE_REF_19_refus_point_eau_sans_sentier_ou_hors_distance_max", async () => {
    // Étant donné — S1 en db-test + distanceMax = 500 m (Données CASE).
    expect(DISTANCE_MAX_POINT_EAU_METRES).toBe(500);
    expect(await depotReferentiel.lireSentier(ID_S1)).not.toBeNull();

    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import des 4 points d'eau.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — 1 ajouté (PE_PROCHE) / 3 refusés (Résultat attendu).
    expect(compteRendu.ajoutes).toBe(AJOUTES_POINTS_EAU);
    expect(compteRendu.refuses).toBe(REFUSES_POINTS_EAU);

    const pointsEau = (await depotReferentiel.listerPointsEau(
      ID_S1,
    )) as readonly { readonly id: string }[];
    const idsEnBase = new Set(pointsEau.map((p) => p.id));

    expect(idsEnBase.has(ID_PE_PROCHE)).toBe(true);
    expect(idsEnBase.has(ID_PE_SANS_SENTIER)).toBe(false);
    expect(idsEnBase.has(ID_PE_SENTIER_ABSENT)).toBe(false);
    expect(idsEnBase.has(ID_PE_TROP_LOIN)).toBe(false);

    // Et — motifs respectifs sans bloquer PE_PROCHE.
    const details = extraireDetailsRefus(compteRendu);
    expect(details.length).toBe(REFUSES_POINTS_EAU);

    const refusSansSentier = details.find((d) => d.id === ID_PE_SANS_SENTIER);
    expect(refusSansSentier).toBeDefined();
    expect(
      motifContient(refusSansSentier!.motif, [
        MOTIF_SENTIER_MANQUANT,
        "sentier manquant",
        "manquant",
      ]),
    ).toBe(true);

    const refusAbsent = details.find((d) => d.id === ID_PE_SENTIER_ABSENT);
    expect(refusAbsent).toBeDefined();
    expect(
      motifContient(refusAbsent!.motif, [
        MOTIF_SENTIER_INTROUVABLE,
        "introuvable",
        "rattachement",
      ]),
    ).toBe(true);

    const refusTropLoin = details.find((d) => d.id === ID_PE_TROP_LOIN);
    expect(refusTropLoin).toBeDefined();
    expect(
      motifContient(refusTropLoin!.motif, [
        MOTIF_DISTANCE_DEPASSEE,
        "distance",
        "dépassée",
        "depassee",
        "maximale",
      ]),
    ).toBe(true);

    // Aucun détail de refus pour PE_PROCHE.
    expect(details.some((d) => d.id === ID_PE_PROCHE)).toBe(false);
  });
});
