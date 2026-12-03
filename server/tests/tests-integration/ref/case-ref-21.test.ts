/**
 * CASE-REF-21 — Refus de critère à zone météo inexistante ou de parcours
 * pilote à sentier absent — SPEC-REF-04 AC-8
 * (cas limites 3, 10 et 11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-003/007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; découpage météo injecté
 * `["Z_MAFATE", "Z_CILAOS"]` ; import via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) ; contrôles
 * `domain/referential` (SRV-DOM-017 / SRV-DOM-018) ; lecture SRV-LIB-011 ;
 * schémas SRV-CFG-004 / zones SRV-CFG-003.
 * Hors portée : zone disparue après import (`CASE-REF-29`) ;
 * critères hors panel (`CASE-REF-23`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceImportReferentiels` ← SRV-SVC-016
 * - `creerReferentialImportRepository` ← SRV-LIB-012
 * - `creerReferentialRepository` ← SRV-LIB-011
 * - `DepotReferentiel` ← SRV-TYP-005 ; `LecteurDonneesDemarrage` ← SRV-TYP-013
 * - `Horloge` ← SRV-TYP-001 ; schémas ← SRV-CFG-004 ; zones ← SRV-CFG-003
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
  "server/tests/fixtures/ref/case-ref-21-import.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** Découpage météo paramétré — Données CASE. */
const ZONES_METEO = Object.freeze(["Z_MAFATE", "Z_CILAOS"]);
const ZONE_INEXISTANTE = "Z_INEXISTANTE";

/** Identifiants — Données CASE. */
const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_C_OK = "C_OK";
const ID_C_ZONE_INCONNUE = "C_ZONE_INCONNUE";
const ID_P1 = "P1";
const ID_P2 = "P2";
const ID_SENTIER_FANTOME = "SENTIER_FANTOME";

/** Motifs — Gherkin / Données CASE. */
const MOTIF_ZONE_INEXISTANTE = "zone météo inexistante";
const MOTIF_SENTIER_ABSENT = "sentier absent du référentiel";

/** Compteur refus — Résultat attendu. */
const REFUSES = 2;

const ID_J_S1_DEP = "ref21-j-s1-dep";
const ID_J_S1_ARR = "ref21-j-s1-arr";
const ID_J_S2_DEP = "ref21-j-s2-dep";
const ID_J_S2_ARR = "ref21-j-s2-arr";

const TRACE_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);
const TRACE_S2 = Object.freeze([
  Object.freeze([55.45, -21.07, 700] as const),
  Object.freeze([55.46, -21.08, 720] as const),
]);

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

type CritereLu = {
  readonly id: string;
  readonly zoneId?: string;
  readonly zone_id?: string;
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

/**
 * Fichier d'import — Données CASE :
 * S1 + C_OK / C_ZONE_INCONNUE ; S2 sans critère ; P1 valide ; P2 fantôme.
 */
const FICHIER_IMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_S1_DEP,
      nom: "Départ S1",
      position: Object.freeze({ lon: 55.43, lat: -21.05 }),
    }),
    Object.freeze({
      id: ID_J_S1_ARR,
      nom: "Arrivée S1",
      position: Object.freeze({ lon: 55.44, lat: -21.06 }),
    }),
    Object.freeze({
      id: ID_J_S2_DEP,
      nom: "Départ S2",
      position: Object.freeze({ lon: 55.45, lat: -21.07 }),
    }),
    Object.freeze({
      id: ID_J_S2_ARR,
      nom: "Arrivée S2",
      position: Object.freeze({ lon: 55.46, lat: -21.08 }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_S1,
      nom: "Sentier S1",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_S1_DEP,
      jonctionArriveeId: ID_J_S1_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S1.map((c) => Object.freeze([...c])),
      }),
      criteresSecurite: Object.freeze([
        Object.freeze({
          id: ID_C_OK,
          zoneId: "Z_MAFATE",
          sensibilite: "pluie",
          valideALaRecette: true,
        }),
        Object.freeze({
          id: ID_C_ZONE_INCONNUE,
          zoneId: ZONE_INEXISTANTE,
          sensibilite: "pluie",
          valideALaRecette: true,
        }),
      ]),
    }),
    Object.freeze({
      id: ID_S2,
      nom: "Sentier S2",
      cotationOfficielle: "T2",
      jonctionDepartId: ID_J_S2_DEP,
      jonctionArriveeId: ID_J_S2_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S2.map((c) => Object.freeze([...c])),
      }),
      criteresSecurite: Object.freeze([]),
    }),
  ]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([]),
  parcoursPilotes: Object.freeze([
    Object.freeze({
      id: ID_P1,
      nom: "La Possession -> Mafate",
      sentierIds: Object.freeze([ID_S1, ID_S2]),
    }),
    Object.freeze({
      id: ID_P2,
      nom: "Roche Écrite",
      sentierIds: Object.freeze([ID_S1, ID_SENTIER_FANTOME]),
    }),
  ]),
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

async function listerCriteresSentier(
  depot: DepotReferentiel,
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

describe("CASE-REF-21 — refus critère zone inexistante et parcours sentier absent", () => {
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
      zonesMeteo: ZONES_METEO,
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

  it("test_CASE_REF_21_refus_critere_zone_inexistante_et_parcours_pilote_sentier_absent", async () => {
    // Étant donné — découpage ["Z_MAFATE", "Z_CILAOS"] + fichier mixte.
    expect(ZONES_METEO).toEqual(["Z_MAFATE", "Z_CILAOS"]);
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_IMPORT);

    // Quand — import exécuté.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — S1 (C_OK seul), S2 (sans critère), P1 présents.
    expect(await depotReferentiel.lireSentier(ID_S1)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S2)).not.toBeNull();

    const criteresS1 = await listerCriteresSentier(depotReferentiel, ID_S1);
    const idsCriteresS1 = new Set(criteresS1.map((c) => c.id));
    expect(idsCriteresS1.has(ID_C_OK)).toBe(true);
    expect(idsCriteresS1.has(ID_C_ZONE_INCONNUE)).toBe(false);

    const criteresS2 = await listerCriteresSentier(depotReferentiel, ID_S2);
    expect(criteresS2.length).toBe(0);

    const parcoursP1 = await depotReferentiel.lireParcoursPilote(ID_P1);
    expect(parcoursP1).not.toBeNull();

    // Et — C_ZONE_INCONNUE et P2 absents ; refuses = 2.
    expect(await depotReferentiel.lireParcoursPilote(ID_P2)).toBeNull();
    expect(compteRendu.refuses).toBe(REFUSES);

    const details = extraireDetailsRefus(compteRendu);
    expect(details.length).toBe(REFUSES);

    const refusZone = details.find((d) => d.id === ID_C_ZONE_INCONNUE);
    expect(refusZone).toBeDefined();
    expect(
      motifContient(refusZone!.motif, [
        MOTIF_ZONE_INEXISTANTE,
        "zone",
        ZONE_INEXISTANTE,
      ]),
    ).toBe(true);
    expect(
      refusZone!.motif.includes(ZONE_INEXISTANTE) ||
        `${refusZone!.id} ${refusZone!.motif}`.includes(ZONE_INEXISTANTE),
    ).toBe(true);

    const refusParcours = details.find((d) => d.id === ID_P2);
    expect(refusParcours).toBeDefined();
    expect(
      motifContient(refusParcours!.motif, [
        MOTIF_SENTIER_ABSENT,
        "sentier absent",
        "référentiel",
        "referentiel",
      ]),
    ).toBe(true);
    expect(
      refusParcours!.motif.includes(ID_SENTIER_FANTOME) ||
        `${refusParcours!.id} ${refusParcours!.motif}`.includes(
          ID_SENTIER_FANTOME,
        ),
    ).toBe(true);
  });
});
