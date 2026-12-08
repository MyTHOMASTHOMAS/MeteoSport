/**
 * CASE-REF-23 — Refus à l'import d'un sentier non pilote porteur de
 * critères de sécurité — SPEC-REF-04 AC-10
 * (REQ-023, R-19 ; cas limite 15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) ; contrôles panel /
 * critères `domain/referential` (SRV-DOM-017) ; lecture SRV-LIB-011 ;
 * schémas SRV-CFG-004.
 * Hors portée : modèle unitaire hors panel (`CASE-REF-27`) ;
 * grille générale (`CASE-CALC-24`).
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
import {
  creerReferentialRepository,
  type DepotReferentielLecture,
} from "../../../src/libs/db/referential.repository.js";
import { creerServiceImportReferentiels } from "../../../src/services/referential/referential-import.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

const CHEMIN_FICHIER_IMPORT =
  "server/tests/fixtures/ref/case-ref-23-import.json";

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
const ID_S_PILOTE = uuidTest("S_PILOTE");
const ID_S_HORS_PANEL = uuidTest("S_HORS_PANEL");
const ID_C1 = uuidTest("C1");
const ID_C_INTERDIT = uuidTest("C_INTERDIT");
const ID_PARCOURS_ROCHE_ECRITE = uuidTest("P_ROCHE_ECRITE");

/** Motif exact — Résultat attendu / cas limite 15. */
const MOTIF_CRITERES_RESERVES = "critères réservés au panel pilote";

/** Zones météo injectées (fixture technique pour critères valides). */
const ZONES_METEO = Object.freeze(["Z_MAFATE"]);

const ID_J_PILOTE_DEP = uuidTest("ref23-j-pilote-dep");
const ID_J_PILOTE_ARR = uuidTest("ref23-j-pilote-arr");
const ID_J_HORS_DEP = uuidTest("ref23-j-hors-dep");
const ID_J_HORS_ARR = uuidTest("ref23-j-hors-arr");

const TRACE_PILOTE = Object.freeze([
  Object.freeze([55.44, -20.96, 1200] as const),
  Object.freeze([55.445, -20.968, 1380] as const),
]);
const TRACE_HORS = Object.freeze([
  Object.freeze([55.5, -21.1, 400] as const),
  Object.freeze([55.51, -21.11, 420] as const),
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

type CritereLu = {
  readonly id: string;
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

async function listerCriteresSentier(
  depot: DepotReferentielLecture,
  sentierId: string,
): Promise<readonly CritereLu[]> {
  const sentier = (await depot.lireSentier(sentierId)) as {
    readonly criteresSecurite?: readonly CritereLu[];
    readonly criteres?: readonly CritereLu[];
  } | null;
  if (sentier === null) {
    return Object.freeze([]);
  }
  const liste = sentier.criteresSecurite ?? sentier.criteres ?? [];
  return Object.freeze([...liste]);
}

/**
 * Fichier d'import — Données CASE :
 * S_PILOTE (Roche Écrite) + C1 ; S_HORS_PANEL + C_INTERDIT.
 */
const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_PILOTE_DEP,
      nom: "Départ S_PILOTE",
      position: Object.freeze({ lon: 55.44, lat: -20.96 }),
    }),
    Object.freeze({
      id: ID_J_PILOTE_ARR,
      nom: "Arrivée S_PILOTE",
      position: Object.freeze({ lon: 55.445, lat: -20.968 }),
    }),
    Object.freeze({
      id: ID_J_HORS_DEP,
      nom: "Départ S_HORS_PANEL",
      position: Object.freeze({ lon: 55.5, lat: -21.1 }),
    }),
    Object.freeze({
      id: ID_J_HORS_ARR,
      nom: "Arrivée S_HORS_PANEL",
      position: Object.freeze({ lon: 55.51, lat: -21.11 }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_S_PILOTE,
      nom: "Sentier pilote",
      cotationOfficielle: "T3",
      jonctionDepartId: ID_J_PILOTE_DEP,
      jonctionArriveeId: ID_J_PILOTE_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_PILOTE.map((c) => Object.freeze([...c])),
      }),
      criteresSecurite: Object.freeze([
        Object.freeze({
          id: ID_C1,
          zoneId: "Z_MAFATE",
          sensibilite: "boue",
          valideALaRecette: true,
        }),
      ]),
    }),
    Object.freeze({
      id: ID_S_HORS_PANEL,
      nom: "Sentier hors panel",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_HORS_DEP,
      jonctionArriveeId: ID_J_HORS_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_HORS.map((c) => Object.freeze([...c])),
      }),
      criteresSecurite: Object.freeze([
        Object.freeze({
          id: ID_C_INTERDIT,
          zoneId: "Z_MAFATE",
          sensibilite: "radier",
          valideALaRecette: true,
        }),
      ]),
    }),
  ]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([]),
  parcoursPilotes: Object.freeze([
    Object.freeze({
      id: ID_PARCOURS_ROCHE_ECRITE,
      nom: "Roche Écrite",
      sentierIds: Object.freeze([ID_S_PILOTE]),
    }),
  ]),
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

describe("CASE-REF-23 — refus critères sécurité sur sentier hors panel pilote", () => {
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
      zonesMeteo: ZONES_METEO,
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

  it("test_CASE_REF_23_refus_criteres_securite_sur_sentier_hors_panel_pilote", async () => {
    // Étant donné — fichier S_PILOTE+C1 et S_HORS_PANEL+C_INTERDIT (Données).
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import sur db-test.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — S_PILOTE et C1 importés avec succès.
    expect(await depotReferentiel.lireSentier(ID_S_PILOTE)).not.toBeNull();
    const criteresPilote = await listerCriteresSentier(
      depotReferentiel,
      ID_S_PILOTE,
    );
    expect(criteresPilote.some((c) => c.id === ID_C1)).toBe(true);

    // Et — refus motif exact « critères réservés au panel pilote »
    // (Résultat attendu / cas limite 15).
    const details = extraireDetailsRefus(compteRendu);
    const refus = details.find(
      (d) =>
        d.id === ID_S_HORS_PANEL ||
        d.id === ID_C_INTERDIT ||
        d.motif.toLowerCase().includes(MOTIF_CRITERES_RESERVES.toLowerCase()),
    );
    expect(refus).toBeDefined();
    expect(refus!.motif.toLowerCase()).toContain(
      MOTIF_CRITERES_RESERVES.toLowerCase(),
    );

    // Et — 0 critère enregistré pour S_HORS_PANEL ; C_INTERDIT absent.
    const criteresHors = await listerCriteresSentier(
      depotReferentiel,
      ID_S_HORS_PANEL,
    );
    expect(criteresHors.length).toBe(0);
    expect(criteresHors.some((c) => c.id === ID_C_INTERDIT)).toBe(false);

    // Sentier hors panel porteur de critères : refusé (AC-10).
    expect(await depotReferentiel.lireSentier(ID_S_HORS_PANEL)).toBeNull();
  });
});
