/**
 * CASE-REF-17 — Conservation des forçages R-08 et des alertes R-11
 * lors d'un réimport — SPEC-REF-04 AC-4 (cas limite 5).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; réimport via
 * `referential-import.service` (SRV-SVC-016) +
 * `referential-import.repository` (SRV-LIB-012) qui conserve forçages/
 * alertes ; lecture `referential.repository` (SRV-LIB-011) ;
 * forçages `trail-forcing.repository` (SRV-LIB-015) ;
 * alertes `alert.repository` (SRV-LIB-016) ; constantes SHD-CST-004.
 * Hors portée : CRUD forçages/alertes (`CASE-ADMIN-02`..`04`,
 * `CASE-REF-36`) ; fichier illisible (`CASE-REF-18`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceImportReferentiels` ← SRV-SVC-016
 * - `creerReferentialImportRepository` ← SRV-LIB-012
 * - `creerReferentialRepository` ← SRV-LIB-011
 * - `creerTrailForcingRepository` ← SRV-LIB-015
 * - `creerAlertRepository` ← SRV-LIB-016
 * - `DepotReferentiel` ← SRV-TYP-005 ; `LecteurDonneesDemarrage` ← SRV-TYP-013
 * - `Horloge` ← SRV-TYP-001 ; `ETAT_SENTIER_FERME` ← SHD-CST-004
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_FERME } from "@meteosport/shared/constants/trail.constants.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { DepotReferentiel } from "../../../src/types/referential-repository.types.js";
import { creerAlertRepository } from "../../../src/libs/db/alert.repository.js";
import { creerReferentialImportRepository } from "../../../src/libs/db/referential-import.repository.js";
import { creerReferentialRepository } from "../../../src/libs/db/referential.repository.js";
import { creerTrailForcingRepository } from "../../../src/libs/db/trail-forcing.repository.js";
import { creerServiceImportReferentiels } from "../../../src/services/referential/referential-import.service.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6) — TZ=UTC. */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Échéance future du forçage (fixture technique — doit rester inchangée). */
const EXPIRE_FORCAGE = "2027-01-16T18:00:00.000Z";

const CHEMIN_FICHIER_REIMPORT =
  "server/tests/fixtures/ref/case-ref-17-reimport.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** Identifiants — Données CASE. */
const ID_S1 = "S1";
const ID_SP1 = "SP1";
const ID_AL_S1 = "AL_S1";
const ID_AL_SP1 = "AL_SP1";

/** Cotations / noms — Données CASE. */
const COTATION_AVANT = "T2";
const COTATION_APRES = "T3";
const NOM_SPOT_APRES = "Boucan v2";

/** Message alerte littoral — Données CASE. */
const MESSAGE_AL_SP1 = "Réserve naturelle marine";

/**
 * Auteur / motif forçage (fixtures techniques hors Données CASE —
 * valeurs capturées avant/après pour prouver l'intégrité).
 */
const ID_AUTEUR_ADMIN = "admin-ref17-auteur";
const MOTIF_FORCAGE = "Fermeture d'urgence réimport";

const ID_J_DEP = "ref17-j-s1-dep";
const ID_J_ARR = "ref17-j-s1-arr";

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

type ForcageLu = {
  readonly etat: string;
  readonly auteur_id: string;
  readonly motif: string;
  readonly expire_le: string | Date;
  readonly cree_le: string | Date;
  readonly retire_le: string | Date | null;
  readonly sentier_id: string;
};

type AlerteLue = {
  readonly id: string;
  readonly message?: string | null;
  readonly titre?: string | null;
  readonly retire_le: string | Date | null;
  readonly expire_le?: string | Date | null;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function isoDepuis(valeur: string | Date): string {
  return new Date(valeur).toISOString();
}

async function chargerEtatInitial(accesBdd: AccesBdd): Promise<void> {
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
       $1, 'Sentier S1', $2, $3, $4,
       ST_SetSRID(ST_GeomFromGeoJSON($5), 4326)
     )`,
    [
      ID_S1,
      COTATION_AVANT,
      ID_J_DEP,
      ID_J_ARR,
      geoJsonLineStringZ(TRACE_S1),
    ],
  );

  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, commune)
     VALUES ($1, 'Boucan', $2, $3, NULL)`,
    [ID_SP1, -21.0281, 55.2225],
  );

  // Forçage R-08 actif « fermé » — Données CASE.
  await accesBdd.query(
    `INSERT INTO forcages (
       sentier_id, etat, auteur_id, motif, cree_le, expire_le, retire_le
     ) VALUES ($1, $2, $3, $4, $5, $6, NULL)`,
    [
      ID_S1,
      ETAT_SENTIER_FERME,
      ID_AUTEUR_ADMIN,
      MOTIF_FORCAGE,
      INSTANT_FIXE,
      EXPIRE_FORCAGE,
    ],
  );

  // Alertes R-11 actives AL_S1 et AL_SP1 — Données CASE.
  await accesBdd.query(
    `INSERT INTO alertes (id, message, cree_le, expire_le, retire_le)
     VALUES
       ($1, 'Alerte sentier S1', $3, NULL, NULL),
       ($2, $4, $3, NULL, NULL)`,
    [ID_AL_S1, ID_AL_SP1, INSTANT_FIXE, MESSAGE_AL_SP1],
  );

  await accesBdd.query(
    `INSERT INTO alertes_activites (alerte_id, activite_id)
     VALUES ($1, $2), ($3, $4)`,
    [ID_AL_S1, ID_S1, ID_AL_SP1, ID_SP1],
  );
}

/** Fichier de réimport — Données CASE (cotation T3, nom Boucan v2). */
const FICHIER_REIMPORT = Object.freeze({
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
      cotationOfficielle: COTATION_APRES,
      jonctionDepartId: ID_J_DEP,
      jonctionArriveeId: ID_J_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_S1.map((c) => Object.freeze([...c])),
      }),
    }),
  ]),
  spots: Object.freeze([
    Object.freeze({
      id: ID_SP1,
      nom: NOM_SPOT_APRES,
      position: Object.freeze({ lat: -21.0281, lon: 55.2225 }),
      commune: null,
    }),
  ]),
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

async function lireForcageActif(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<ForcageLu | undefined> {
  const resultat = await accesBdd.query(
    `SELECT auteur_id, cree_le, motif, expire_le, retire_le, etat, sentier_id
       FROM forcages
      WHERE sentier_id = $1
        AND retire_le IS NULL
      ORDER BY cree_le DESC
      LIMIT 1`,
    [sentierId],
  );
  return resultat.rows[0] as ForcageLu | undefined;
}

async function lireAlerte(
  accesBdd: AccesBdd,
  alerteId: string,
): Promise<AlerteLue | undefined> {
  const resultat = await accesBdd.query(
    `SELECT id, message, titre, retire_le, expire_le, cree_le
       FROM alertes
      WHERE id = $1`,
    [alerteId],
  );
  return resultat.rows[0] as AlerteLue | undefined;
}

async function lireActivitesAlerte(
  accesBdd: AccesBdd,
  alerteId: string,
): Promise<readonly string[]> {
  const resultat = await accesBdd.query(
    `SELECT activite_id
       FROM alertes_activites
      WHERE alerte_id = $1
      ORDER BY activite_id`,
    [alerteId],
  );
  return Object.freeze(resultat.rows.map((r) => String(r.activite_id)));
}

describe("CASE-REF-17 — réimport conserve forçages R-08 et alertes R-11", () => {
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

    // Dépôts forçage / alertes (SRV-LIB-015 / 016) — lecture de conservation.
    creerTrailForcingRepository({ accesBdd });
    creerAlertRepository({ accesBdd });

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
    await chargerEtatInitial(accesBdd);
  });

  it("test_CASE_REF_17_reimport_conserve_forcages_r08_et_alertes_r11", async () => {
    // Étant donné — S1 forcé fermé + AL_S1 ; SP1 + AL_SP1 (Données CASE).
    const forcageAvant = await lireForcageActif(accesBdd, ID_S1);
    expect(forcageAvant).toBeDefined();
    expect(String(forcageAvant!.etat)).toBe(ETAT_SENTIER_FERME);

    const alS1Avant = await lireAlerte(accesBdd, ID_AL_S1);
    const alSp1Avant = await lireAlerte(accesBdd, ID_AL_SP1);
    expect(alS1Avant).toBeDefined();
    expect(alSp1Avant).toBeDefined();
    expect(String(alSp1Avant!.message ?? alSp1Avant!.titre)).toBe(
      MESSAGE_AL_SP1,
    );
    expect(await lireActivitesAlerte(accesBdd, ID_AL_S1)).toEqual([ID_S1]);
    expect(await lireActivitesAlerte(accesBdd, ID_AL_SP1)).toEqual([ID_SP1]);

    fichiersParChemin.set(CHEMIN_FICHIER_REIMPORT, FICHIER_REIMPORT);

    // Quand — réimport met à jour cotation S1 et nom SP1.
    await serviceImport.importer(CHEMIN_FICHIER_REIMPORT);

    // Alors — attributs référentiels mis à jour (Résultat attendu).
    const sentier = (await depotReferentiel.lireSentier(ID_S1)) as {
      readonly cotationOfficielle: string;
    } | null;
    expect(sentier).not.toBeNull();
    expect(sentier!.cotationOfficielle).toBe(COTATION_APRES);

    const spot = (await depotReferentiel.lireSpot(ID_SP1)) as {
      readonly nom: string;
    } | null;
    expect(spot).not.toBeNull();
    expect(spot!.nom).toBe(NOM_SPOT_APRES);

    // Et — forçage R-08 intact (état, auteur, motif, échéance).
    const forcageApres = await lireForcageActif(accesBdd, ID_S1);
    expect(forcageApres).toBeDefined();
    expect(forcageApres!.retire_le).toBeNull();
    expect(String(forcageApres!.etat)).toBe(ETAT_SENTIER_FERME);
    expect(String(forcageApres!.auteur_id)).toBe(
      String(forcageAvant!.auteur_id),
    );
    expect(String(forcageApres!.motif)).toBe(String(forcageAvant!.motif));
    expect(isoDepuis(forcageApres!.expire_le)).toBe(
      isoDepuis(forcageAvant!.expire_le),
    );
    expect(isoDepuis(forcageApres!.cree_le)).toBe(
      isoDepuis(forcageAvant!.cree_le),
    );

    // Et — alertes AL_S1 et AL_SP1 intactes et toujours rattachées.
    const alS1Apres = await lireAlerte(accesBdd, ID_AL_S1);
    const alSp1Apres = await lireAlerte(accesBdd, ID_AL_SP1);
    expect(alS1Apres).toBeDefined();
    expect(alSp1Apres).toBeDefined();
    expect(alS1Apres!.retire_le).toBeNull();
    expect(alSp1Apres!.retire_le).toBeNull();
    expect(String(alSp1Apres!.message ?? alSp1Apres!.titre)).toBe(
      MESSAGE_AL_SP1,
    );
    expect(await lireActivitesAlerte(accesBdd, ID_AL_S1)).toEqual([ID_S1]);
    expect(await lireActivitesAlerte(accesBdd, ID_AL_SP1)).toEqual([ID_SP1]);
  });
});
