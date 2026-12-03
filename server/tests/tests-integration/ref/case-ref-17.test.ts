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

/** Identifiants — Données CASE. */
const ID_S1 = uuidTest("S1");
const ID_SP1 = uuidTest("SP1");
const ID_AL_S1 = uuidTest("AL_S1");
const ID_AL_SP1 = uuidTest("AL_SP1");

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
const ID_AUTEUR_ADMIN = uuidTest("admin-ref17-auteur");
const EMAIL_AUTEUR_ADMIN = "admin.ref17@exemple.re";
const ID_FORCAGE = uuidTest("ref17-forcage-s1");
const MOTIF_FORCAGE = "Fermeture d'urgence réimport";

const ID_J_DEP = uuidTest("ref17-j-s1-dep");
const ID_J_ARR = uuidTest("ref17-j-s1-arr");

const TRACE_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
] as const);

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
  readonly id: string;
  readonly etat_force: string;
  readonly auteur_id: string | null;
  readonly motif: string;
  readonly expire_le: string | Date | null;
  readonly pose_le: string | Date;
  readonly retire_le: string | Date | null;
  readonly sentier_id: string;
};

type AlerteLue = {
  readonly id: string;
  readonly contenu: string;
  readonly debut: string | Date;
  readonly retire_le: string | Date | null;
  readonly expire_le: string | Date | null;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function isoDepuis(valeur: string | Date | null): string {
  if (valeur === null) {
    return "";
  }
  return new Date(valeur).toISOString();
}

async function chargerEtatInitial(accesBdd: AccesBdd): Promise<void> {
  const [dep, arr] = TRACE_S1;

  await accesBdd.query(
    `INSERT INTO role (code_role, libelle_role)
     VALUES ('administrateur', 'Administrateur')
     ON CONFLICT (code_role) DO NOTHING`,
  );

  await accesBdd.query(
    `INSERT INTO compte (
       id, email, mot_de_passe_empreinte, attestation_15_ans,
       inscrit_le, cgu_version, cgu_acceptees_le, echecs_connexion, bloque_jusqu_a
     ) VALUES (
       $1, $2, 'hash-factice-admin-ref17', TRUE,
       $3::timestamptz, 'v1', $3::timestamptz, 0, NULL
     )`,
    [ID_AUTEUR_ADMIN, EMAIL_AUTEUR_ADMIN, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    ["administrateur", EMAIL_AUTEUR_ADMIN],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'Sentier S1', $3::timestamptz),
       ($2, 'spot_peche', 'Boucan', $3::timestamptz)`,
    [ID_S1, ID_SP1, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', $2,
       ST_SetSRID(ST_GeomFromGeoJSON($3), 4326),
       1500, 20, 0
     )`,
    [ID_S1, COTATION_AVANT, geoJsonLineStringZ(TRACE_S1)],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [ID_J_DEP, dep[0], dep[1], dep[2], ID_J_ARR, arr[0], arr[1], arr[2]],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_J_DEP, ID_J_ARR, ID_S1],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)`,
    [ID_SP1, 55.2225, -21.0281],
  );

  // Forçage R-08 actif « fermé » — Données CASE.
  await accesBdd.query(
    `INSERT INTO forcage_etat (
       id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
     ) VALUES ($1, $2, $3, $4::timestamptz, $5::timestamptz, NULL, $6, $7)`,
    [
      ID_FORCAGE,
      ID_S1,
      ETAT_SENTIER_FERME,
      INSTANT_FIXE,
      EXPIRE_FORCAGE,
      MOTIF_FORCAGE,
      ID_AUTEUR_ADMIN,
    ],
  );

  // Alertes R-11 actives AL_S1 et AL_SP1 — Données CASE.
  await accesBdd.query(
    `INSERT INTO alerte (id, debut, expire_le, retire_le, contenu)
     VALUES
       ($1, $3::timestamptz, NULL, NULL, 'Alerte sentier S1'),
       ($2, $3::timestamptz, NULL, NULL, $4)`,
    [ID_AL_S1, ID_AL_SP1, INSTANT_FIXE, MESSAGE_AL_SP1],
  );

  await accesBdd.query(
    `INSERT INTO alerte_activite (alerte_id, activite_id)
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
    `SELECT id, auteur_id, pose_le, motif, expire_le, retire_le, etat_force, sentier_id
       FROM forcage_etat
      WHERE sentier_id = $1
        AND retire_le IS NULL
      ORDER BY pose_le DESC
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
    `SELECT id, contenu, retire_le, expire_le, debut
       FROM alerte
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
       FROM alerte_activite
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
    expect(String(forcageAvant!.etat_force)).toBe(ETAT_SENTIER_FERME);

    const alS1Avant = await lireAlerte(accesBdd, ID_AL_S1);
    const alSp1Avant = await lireAlerte(accesBdd, ID_AL_SP1);
    expect(alS1Avant).toBeDefined();
    expect(alSp1Avant).toBeDefined();
    expect(alSp1Avant!.contenu).toBe(MESSAGE_AL_SP1);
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
    expect(String(forcageApres!.etat_force)).toBe(ETAT_SENTIER_FERME);
    expect(String(forcageApres!.auteur_id)).toBe(
      String(forcageAvant!.auteur_id),
    );
    expect(String(forcageApres!.motif)).toBe(String(forcageAvant!.motif));
    expect(forcageApres!.expire_le).not.toBeNull();
    expect(isoDepuis(forcageApres!.expire_le)).toBe(
      isoDepuis(forcageAvant!.expire_le),
    );
    expect(isoDepuis(forcageApres!.pose_le)).toBe(
      isoDepuis(forcageAvant!.pose_le),
    );

    // Et — alertes AL_S1 et AL_SP1 intactes et toujours rattachées.
    const alS1Apres = await lireAlerte(accesBdd, ID_AL_S1);
    const alSp1Apres = await lireAlerte(accesBdd, ID_AL_SP1);
    expect(alS1Apres).toBeDefined();
    expect(alSp1Apres).toBeDefined();
    expect(alS1Apres!.retire_le).toBeNull();
    expect(alSp1Apres!.retire_le).toBeNull();
    expect(alSp1Apres!.contenu).toBe(MESSAGE_AL_SP1);
    expect(await lireActivitesAlerte(accesBdd, ID_AL_S1)).toEqual([ID_S1]);
    expect(await lireActivitesAlerte(accesBdd, ID_AL_SP1)).toEqual([ID_SP1]);
  });
});
