/**
 * CASE-REF-14 — Premier import valide, compte rendu exact, doublons
 * intra-fichier et non-suppression V1 — SPEC-REF-04 AC-1
 * (REQ-032, REQ-023 ; cas limites 4, 6 et 13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; orchestration
 * `referential-import.service` (SRV-SVC-016) + écriture
 * `referential-import.repository` (SRV-LIB-012) + lecture
 * `referential.repository` (SRV-LIB-011) ; contrôles métier via
 * `domain/referential` (SRV-DOM-017..019) ; schémas SRV-CFG-004 ;
 * lecture fichier / rapport SRV-TYP-013 ; CLI SRV-CLI-003 enveloppe le service.
 * Hors portée : mise à jour d'attributs (`CASE-REF-15`) ; forçages R-08 /
 * alertes R-11 (`CASE-REF-17`) ; rejets géométriques / champs
 * (`CASE-REF-16`, `CASE-REF-19`..`23`).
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
 * - `DepotReferentiel` ← `server/src/types/referential-repository.types.js`
 *   (SRV-TYP-005, signature-server-fondations.md)
 * - `LecteurDonneesDemarrage` ← `server/src/types/file-store.types.js`
 *   (SRV-TYP-013)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - schémas d'import ← `server/src/config/referential-import.config.js`
 *   (SRV-CFG-004 ; point d'entrée `config/index.js` SRV-CFG-008)
 * - emprise La Réunion ← SHD-CST-007 (`territory.constants.js`)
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

/** Chemin logique du fichier d'import (lu via SRV-TYP-013). */
const CHEMIN_FICHIER_IMPORT =
  "server/tests/fixtures/ref/case-ref-14-import.json";

/** Échelle de cotation officielle injectée (fixture technique hors Données CASE). */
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

/** Identifiants Lot 1 — Données CASE. */
const ID_S1 = uuidTest("S1");
const ID_S2 = uuidTest("S2");
const ID_S3 = uuidTest("S3");
const ID_S_DUP = uuidTest("S_DUP");
const ID_SP1 = uuidTest("SP1");
const ID_SP2 = uuidTest("SP2");
const ID_PE1 = uuidTest("PE1");
const ID_PE2 = uuidTest("PE2");
const ID_PARCOURS = uuidTest("P_ROCHE_ECRITE");

/** Motif de refus intra-fichier — Résultat attendu / cas limite 4. */
const MOTIF_DOUBLON = "doublon";

/**
 * Compteurs Lot 1 — Résultat attendu CASE.
 * 3 sentiers + 2 spots + 2 points d'eau + 1 parcours = 8 ajoutés ; 2 refusés.
 */
const LOT1_AJOUTES = 8;
const LOT1_MIS_A_JOUR = 0;
const LOT1_REFUSES = 2;

/** Compteurs Lot 2 — Résultat attendu CASE. */
const LOT2_AJOUTES = 0;
const LOT2_MIS_A_JOUR = 2;

/**
 * Jonctions / géométries minimales à La Réunion (fixtures techniques hors
 * assertions métier — absentes des Données CASE ; nécessaires à un import
 * structurellement valide, ADR-007 / SRV-CFG-004).
 */
const JONCTIONS = Object.freeze([
  Object.freeze({
    id: "ref14-j-s1-dep",
    nom: "Départ S1",
    position: Object.freeze({ lon: 55.43, lat: -21.05 }),
  }),
  Object.freeze({
    id: "ref14-j-s1-arr",
    nom: "Arrivée S1",
    position: Object.freeze({ lon: 55.44, lat: -21.06 }),
  }),
  Object.freeze({
    id: "ref14-j-s2-dep",
    nom: "Départ S2",
    position: Object.freeze({ lon: 55.45, lat: -21.07 }),
  }),
  Object.freeze({
    id: "ref14-j-s2-arr",
    nom: "Arrivée S2",
    position: Object.freeze({ lon: 55.46, lat: -21.08 }),
  }),
  Object.freeze({
    id: "ref14-j-s3-dep",
    nom: "Départ S3",
    position: Object.freeze({ lon: 55.47, lat: -21.09 }),
  }),
  Object.freeze({
    id: "ref14-j-s3-arr",
    nom: "Arrivée S3",
    position: Object.freeze({ lon: 55.48, lat: -21.1 }),
  }),
  Object.freeze({
    id: "ref14-j-sdup-dep",
    nom: "Départ S_DUP",
    position: Object.freeze({ lon: 55.49, lat: -21.11 }),
  }),
  Object.freeze({
    id: "ref14-j-sdup-arr",
    nom: "Arrivée S_DUP",
    position: Object.freeze({ lon: 55.5, lat: -21.12 }),
  }),
]);

function creerSentierImport(params: {
  readonly id: string;
  readonly nom: string;
  readonly jonctionDepartId: string;
  readonly jonctionArriveeId: string;
  readonly coordinates: readonly (readonly [number, number, number])[];
}) {
  return Object.freeze({
    id: params.id,
    nom: params.nom,
    cotationOfficielle: "T2",
    jonctionDepartId: params.jonctionDepartId,
    jonctionArriveeId: params.jonctionArriveeId,
    trace: Object.freeze({
      type: "LineString",
      coordinates: params.coordinates.map((c) => Object.freeze([...c])),
    }),
  });
}

const SENTIER_S1 = creerSentierImport({
  id: ID_S1,
  nom: "Sentier S1",
  jonctionDepartId: "ref14-j-s1-dep",
  jonctionArriveeId: "ref14-j-s1-arr",
  coordinates: [
    [55.43, -21.05, 800],
    [55.44, -21.06, 820],
  ],
});

const SENTIER_S2 = creerSentierImport({
  id: ID_S2,
  nom: "Sentier S2",
  jonctionDepartId: "ref14-j-s2-dep",
  jonctionArriveeId: "ref14-j-s2-arr",
  coordinates: [
    [55.45, -21.07, 700],
    [55.46, -21.08, 720],
  ],
});

const SENTIER_S3 = creerSentierImport({
  id: ID_S3,
  nom: "Sentier S3",
  jonctionDepartId: "ref14-j-s3-dep",
  jonctionArriveeId: "ref14-j-s3-arr",
  coordinates: [
    [55.47, -21.09, 600],
    [55.48, -21.1, 620],
  ],
});

/** Première occurrence du doublon S_DUP — Données CASE. */
const SENTIER_S_DUP_A = creerSentierImport({
  id: ID_S_DUP,
  nom: "Sentier doublon A",
  jonctionDepartId: "ref14-j-sdup-dep",
  jonctionArriveeId: "ref14-j-sdup-arr",
  coordinates: [
    [55.49, -21.11, 500],
    [55.5, -21.12, 520],
  ],
});

/** Seconde occurrence du même identifiant — Données CASE (cas limite 4). */
const SENTIER_S_DUP_B = creerSentierImport({
  id: ID_S_DUP,
  nom: "Sentier doublon B",
  jonctionDepartId: "ref14-j-sdup-dep",
  jonctionArriveeId: "ref14-j-sdup-arr",
  coordinates: [
    [55.49, -21.11, 500],
    [55.5, -21.12, 520],
  ],
});

const SPOT_SP1 = Object.freeze({
  id: ID_SP1,
  nom: "Spot SP1",
  position: Object.freeze({ lat: -21.0281, lon: 55.2225 }),
  commune: "Saint-Paul",
});

const SPOT_SP2 = Object.freeze({
  id: ID_SP2,
  nom: "Spot SP2",
  position: Object.freeze({ lat: -21.0295, lon: 55.223 }),
  commune: null,
});

/** Points d'eau rattachés à S1 (fixture de rattachement hors Données CASE). */
const POINT_EAU_PE1 = Object.freeze({
  id: ID_PE1,
  nom: "Point d'eau PE1",
  position: Object.freeze({ lat: -21.05, lon: 55.43 }),
  sentierIds: Object.freeze([ID_S1]),
});

const POINT_EAU_PE2 = Object.freeze({
  id: ID_PE2,
  nom: "Point d'eau PE2",
  position: Object.freeze({ lat: -21.055, lon: 55.435 }),
  sentierIds: Object.freeze([ID_S1]),
});

/** Parcours pilote composé de S1 — Données CASE. */
const PARCOURS_ROCHE_ECRITE = Object.freeze({
  id: ID_PARCOURS,
  nom: "Roche Écrite",
  sentierIds: Object.freeze([ID_S1]),
});

/**
 * Lot 1 (initial) — Données CASE :
 * 3 sentiers valides + 2 occurrences S_DUP + 2 spots + 2 PE + 1 parcours.
 */
const FICHIER_LOT_1 = Object.freeze({
  jonctions: JONCTIONS,
  sentiers: Object.freeze([
    SENTIER_S1,
    SENTIER_S2,
    SENTIER_S3,
    SENTIER_S_DUP_A,
    SENTIER_S_DUP_B,
  ]),
  spots: Object.freeze([SPOT_SP1, SPOT_SP2]),
  pointsEau: Object.freeze([POINT_EAU_PE1, POINT_EAU_PE2]),
  parcoursPilotes: Object.freeze([PARCOURS_ROCHE_ECRITE]),
});

/**
 * Lot 2 (absent du fichier) — Données CASE :
 * S1 et S2 seuls ; S3, spots, points d'eau et parcours omis.
 */
const FICHIER_LOT_2 = Object.freeze({
  jonctions: Object.freeze([
    JONCTIONS[0],
    JONCTIONS[1],
    JONCTIONS[2],
    JONCTIONS[3],
  ]),
  sentiers: Object.freeze([SENTIER_S1, SENTIER_S2]),
  spots: Object.freeze([]),
  pointsEau: Object.freeze([]),
  parcoursPilotes: Object.freeze([]),
});

/** Forme du compte rendu d'import — Résultat attendu CASE / ADR-007 point 3. */
type CompteRenduImport = {
  readonly ajoutes: number;
  readonly misAJour: number;
  readonly refuses: number;
  readonly absentsDuFichier?: readonly string[];
  readonly detailsRefus?: readonly {
    readonly id?: string;
    readonly identifiant?: string;
    readonly motif: string;
  }[];
  readonly refusesDetails?: readonly {
    readonly id?: string;
    readonly identifiant?: string;
    readonly motif: string;
  }[];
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

describe("CASE-REF-14 — premier import compte rendu doublons et non-suppression", () => {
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

  it("test_CASE_REF_14_premier_import_compte_rendu_doublons_et_non_suppression", async () => {
    // Étant donné — tables référentielles vides + Lot 1 (Données CASE).
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_LOT_1);

    // Quand — premier import (service / CLI SRV-SVC-016 / SRV-CLI-003).
    const compteRenduLot1 = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    // Alors — compte rendu Lot 1 exact (Résultat attendu).
    expect(compteRenduLot1.ajoutes).toBe(LOT1_AJOUTES);
    expect(compteRenduLot1.misAJour).toBe(LOT1_MIS_A_JOUR);
    expect(compteRenduLot1.refuses).toBe(LOT1_REFUSES);

    // Et — 3 sentiers, 2 spots, 2 points d'eau, 1 parcours pilote insérés.
    const s1 = await depotReferentiel.lireSentier(ID_S1);
    const s2 = await depotReferentiel.lireSentier(ID_S2);
    const s3 = await depotReferentiel.lireSentier(ID_S3);
    expect(s1).not.toBeNull();
    expect(s2).not.toBeNull();
    expect(s3).not.toBeNull();

    const sp1 = await depotReferentiel.lireSpot(ID_SP1);
    const sp2 = await depotReferentiel.lireSpot(ID_SP2);
    expect(sp1).not.toBeNull();
    expect(sp2).not.toBeNull();

    const pointsEau = (await depotReferentiel.listerPointsEau()) as readonly {
      readonly id: string;
    }[];
    const idsPointsEau = new Set(pointsEau.map((p) => p.id));
    expect(idsPointsEau.has(ID_PE1)).toBe(true);
    expect(idsPointsEau.has(ID_PE2)).toBe(true);

    const parcours = await depotReferentiel.lireParcoursPilote(ID_PARCOURS);
    expect(parcours).not.toBeNull();

    // Et — 2 occurrences S_DUP refusées motif « doublon » ; 0 ligne en base
    // (cas limite 4).
    const detailsRefusLot1 = extraireDetailsRefus(compteRenduLot1);
    const refusSDup = detailsRefusLot1.filter(
      (ligne) => ligne.id === ID_S_DUP && ligne.motif === MOTIF_DOUBLON,
    );
    expect(refusSDup.length).toBe(2);

    const sDup = await depotReferentiel.lireSentier(ID_S_DUP);
    expect(sDup).toBeNull();

    // Et — Lot 2 : S1 et S2 seuls (S3 / spots / PE / parcours omis).
    fichiersParChemin.set(CHEMIN_FICHIER_IMPORT, FICHIER_LOT_2);
    const compteRenduLot2 = await serviceImport.importer(CHEMIN_FICHIER_IMPORT);

    expect(compteRenduLot2.ajoutes).toBe(LOT2_AJOUTES);
    expect(compteRenduLot2.misAJour).toBe(LOT2_MIS_A_JOUR);

    // Et — S3 signalé absent du fichier, non supprimé (cas limites 6 et 13).
    const absents = compteRenduLot2.absentsDuFichier ?? [];
    expect(absents).toContain(ID_S3);

    const s3ApresLot2 = await depotReferentiel.lireSentier(ID_S3);
    expect(s3ApresLot2).not.toBeNull();

    // Et — aucune suppression automatique des autres éléments omis.
    expect(await depotReferentiel.lireSpot(ID_SP1)).not.toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP2)).not.toBeNull();
    const pointsEauApres =
      (await depotReferentiel.listerPointsEau()) as readonly {
        readonly id: string;
      }[];
    const idsPeApres = new Set(pointsEauApres.map((p) => p.id));
    expect(idsPeApres.has(ID_PE1)).toBe(true);
    expect(idsPeApres.has(ID_PE2)).toBe(true);
    expect(
      await depotReferentiel.lireParcoursPilote(ID_PARCOURS),
    ).not.toBeNull();
  });
});
