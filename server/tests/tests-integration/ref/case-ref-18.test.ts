/**
 * CASE-REF-18 — Fichier d'import illisible ou vide : refus total et
 * référentiel inchangé — SPEC-REF-04 AC-5 (cas limite 7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; import via
 * `referential-import.service` (SRV-SVC-016) + écriture transactionnelle
 * `referential-import.repository` (SRV-LIB-012) ; lecture
 * `referential.repository` (SRV-LIB-011) ; schémas SRV-CFG-004 ;
 * lecture fichier SRV-TYP-013 (texte brut / JSON).
 * Hors portée : rejet partiel élément invalide (`CASE-REF-16`) ;
 * premier import vide (`CASE-REF-14`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceImportReferentiels` ←
 *   `server/src/services/referential/referential-import.service.js`
 *   (SRV-SVC-016, signature-server-services.md)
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

const CHEMIN_FICHIER_ILLISIBLE =
  "server/tests/fixtures/ref/case-ref-18-illisible.json";
const CHEMIN_FICHIER_VIDE =
  "server/tests/fixtures/ref/case-ref-18-vide.json";

const ECHELLE_COTATION_OFFICIELLE = Object.freeze(["T1", "T2", "T3", "T4"]);

/** État initial db-test — Données CASE. */
const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_SP1 = "SP1";
const ID_PE1 = "PE1";

/**
 * Fichier syntaxiquement corrompu / illisible — Données CASE :
 * `{ "sentiers": [ { invalide `
 */
const CONTENU_ILLISIBLE = '{ "sentiers": [ { invalide ';

/** Fichier complètement vide — Données CASE. */
const CONTENU_VIDE = "";

const ID_J_S1_DEP = "ref18-j-s1-dep";
const ID_J_S1_ARR = "ref18-j-s1-arr";
const ID_J_S2_DEP = "ref18-j-s2-dep";
const ID_J_S2_ARR = "ref18-j-s2-arr";

const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
]);
const GEO_S2 = Object.freeze([
  Object.freeze([55.45, -21.07, 700] as const),
  Object.freeze([55.46, -21.08, 720] as const),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

/**
 * Compte rendu d'échec explicite — Résultat attendu CASE / ADR-007
 * (refus en entier avant écriture ou rollback).
 */
type CompteRenduImport = {
  readonly ajoutes?: number;
  readonly misAJour?: number;
  readonly refuses?: number;
  readonly echec?: boolean;
  readonly refuseEnEntier?: boolean;
  readonly statut?: string;
  readonly motif?: string;
  readonly message?: string;
  readonly erreur?: string;
};

type ServiceImportReferentiels = {
  importer: (cheminFichier: string) => Promise<CompteRenduImport>;
};

/** Instantané des tables référentielles — invariance exacte. */
type InstantaneReferentiel = {
  readonly sentiers: readonly string;
  readonly spots: readonly string;
  readonly pointsEau: readonly string;
  readonly criteres: readonly string;
  readonly alias: readonly string;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

async function chargerEtatInitial(accesBdd: AccesBdd): Promise<void> {
  const [s1Dep, s1Arr] = GEO_S1;
  const [s2Dep, s2Arr] = GEO_S2;

  await accesBdd.query(
    `INSERT INTO jonctions (id, nom, latitude, longitude)
     VALUES
       ($1, 'S1 départ', $2, $3),
       ($4, 'S1 arrivée', $5, $6),
       ($7, 'S2 départ', $8, $9),
       ($10, 'S2 arrivée', $11, $12)`,
    [
      ID_J_S1_DEP,
      s1Dep[1],
      s1Dep[0],
      ID_J_S1_ARR,
      s1Arr[1],
      s1Arr[0],
      ID_J_S2_DEP,
      s2Dep[1],
      s2Dep[0],
      ID_J_S2_ARR,
      s2Arr[1],
      s2Arr[0],
    ],
  );

  await accesBdd.query(
    `INSERT INTO sentiers (
       id, nom, cotation_officielle,
       jonction_depart_id, jonction_arrivee_id, geometrie
     ) VALUES
       ($1, 'Sentier S1', 'T2', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
       ($5, 'Sentier S2', 'T2', $6, $7, ST_SetSRID(ST_GeomFromGeoJSON($8), 4326))`,
    [
      ID_S1,
      ID_J_S1_DEP,
      ID_J_S1_ARR,
      geoJsonLineStringZ(GEO_S1),
      ID_S2,
      ID_J_S2_DEP,
      ID_J_S2_ARR,
      geoJsonLineStringZ(GEO_S2),
    ],
  );

  await accesBdd.query(
    `INSERT INTO spots (id, nom, latitude, longitude, commune)
     VALUES ($1, 'Spot SP1', $2, $3, NULL)`,
    [ID_SP1, -21.0281, 55.2225],
  );

  await accesBdd.query(
    `INSERT INTO points_eau (id, nom, latitude, longitude)
     VALUES ($1, 'PE1', $2, $3)`,
    [ID_PE1, -21.05, 55.43],
  );

  await accesBdd.query(
    `INSERT INTO points_eau_sentiers (point_eau_id, sentier_id)
     VALUES ($1, $2)`,
    [ID_PE1, ID_S1],
  );
}

async function capturerInstantane(
  accesBdd: AccesBdd,
): Promise<InstantaneReferentiel> {
  const sentiers = await accesBdd.query(
    `SELECT id, nom, cotation_officielle
       FROM sentiers
      ORDER BY id`,
  );
  const spots = await accesBdd.query(
    `SELECT id, nom, latitude, longitude, commune
       FROM spots
      ORDER BY id`,
  );
  const pointsEau = await accesBdd.query(
    `SELECT pe.id, pe.nom, pe.latitude, pe.longitude, pes.sentier_id
       FROM points_eau pe
       LEFT JOIN points_eau_sentiers pes ON pes.point_eau_id = pe.id
      ORDER BY pe.id, pes.sentier_id`,
  );
  const criteres = await accesBdd.query(
    `SELECT *
       FROM criteres_securite
      ORDER BY 1`,
  );
  const alias = await accesBdd.query(
    `SELECT *
       FROM alias_sources
      ORDER BY 1`,
  );

  return Object.freeze({
    sentiers: JSON.stringify(sentiers.rows),
    spots: JSON.stringify(spots.rows),
    pointsEau: JSON.stringify(pointsEau.rows),
    criteres: JSON.stringify(criteres.rows),
    alias: JSON.stringify(alias.rows),
  });
}

function estRefusEnEntier(compteRendu: CompteRenduImport): boolean {
  if (compteRendu.echec === true || compteRendu.refuseEnEntier === true) {
    return true;
  }
  const statut = String(compteRendu.statut ?? "").toLowerCase();
  if (
    statut.includes("refus") ||
    statut.includes("echec") ||
    statut.includes("échec") ||
    statut.includes("erreur")
  ) {
    return true;
  }
  const motif = String(
    compteRendu.motif ?? compteRendu.message ?? compteRendu.erreur ?? "",
  ).toLowerCase();
  return (
    motif.length > 0 &&
    (motif.includes("illisible") ||
      motif.includes("vide") ||
      motif.includes("invalide") ||
      motif.includes("corrompu") ||
      motif.includes("refus") ||
      motif.includes("syntaxe"))
  );
}

function creerLecteurImport(
  fichiersTexte: ReadonlyMap<string, string>,
  rapportsEcrits: { chemin: string; contenu: unknown }[],
): LecteurDonneesDemarrage {
  return {
    lireEnvironnementBrut: () => ({}),
    lireFichierTexte: async (chemin: string) => {
      if (!fichiersTexte.has(chemin)) {
        throw new Error(`Fichier d'import introuvable: ${chemin}`);
      }
      return fichiersTexte.get(chemin) as string;
    },
    lireFichierJson: async (chemin: string) => {
      if (!fichiersTexte.has(chemin)) {
        throw new Error(`Fichier d'import introuvable: ${chemin}`);
      }
      const texte = fichiersTexte.get(chemin) as string;
      return JSON.parse(texte) as unknown;
    },
    ecrireRapport: async (chemin: string, contenu: unknown) => {
      rapportsEcrits.push({ chemin, contenu });
    },
  } as LecteurDonneesDemarrage;
}

describe("CASE-REF-18 — fichier illisible ou vide laisse référentiel inchangé", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let depotReferentiel: DepotReferentiel;
  let serviceImport: ServiceImportReferentiels;
  let fichiersTexte: Map<string, string>;
  let rapportsEcrits: { chemin: string; contenu: unknown }[];
  let fermerDependances: (() => Promise<void>) | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;
    fermerDependances = dependances.fermer;

    fichiersTexte = new Map();
    rapportsEcrits = [];

    const lecteur = creerLecteurImport(fichiersTexte, rapportsEcrits);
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
    fichiersTexte.clear();
    rapportsEcrits.length = 0;
    await chargerEtatInitial(accesBdd);
  });

  it("test_CASE_REF_18_fichier_import_illisible_ou_vide_laisse_referentiel_inchange", async () => {
    // Étant donné — db-test pré-peuplée S1, S2, SP1, PE1 (Données CASE).
    const instantaneInitial = await capturerInstantane(accesBdd);
    expect(await depotReferentiel.lireSentier(ID_S1)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S2)).not.toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP1)).not.toBeNull();

    // --- 1) Fichier syntaxiquement corrompu / illisible ---
    fichiersTexte.set(CHEMIN_FICHIER_ILLISIBLE, CONTENU_ILLISIBLE);

    let compteRenduIllisible: CompteRenduImport | undefined;
    let erreurIllisible: unknown;
    try {
      compteRenduIllisible = await serviceImport.importer(
        CHEMIN_FICHIER_ILLISIBLE,
      );
    } catch (erreur) {
      erreurIllisible = erreur;
    }

    // Alors — import illisible refusé en entier (compte rendu ou erreur explicite).
    if (erreurIllisible !== undefined) {
      expect(erreurIllisible).toBeDefined();
      const messageErreur = String(
        (erreurIllisible as { message?: string })?.message ?? erreurIllisible,
      );
      expect(messageErreur.length).toBeGreaterThan(0);
    } else {
      expect(compteRenduIllisible).toBeDefined();
      expect(estRefusEnEntier(compteRenduIllisible!)).toBe(true);
      expect(compteRenduIllisible!.ajoutes ?? 0).toBe(0);
      expect(compteRenduIllisible!.misAJour ?? 0).toBe(0);
    }

    const apresIllisible = await capturerInstantane(accesBdd);
    expect(apresIllisible).toEqual(instantaneInitial);

    // --- 2) Fichier complètement vide ---
    fichiersTexte.set(CHEMIN_FICHIER_VIDE, CONTENU_VIDE);

    let compteRenduVide: CompteRenduImport | undefined;
    let erreurVide: unknown;
    try {
      compteRenduVide = await serviceImport.importer(CHEMIN_FICHIER_VIDE);
    } catch (erreur) {
      erreurVide = erreur;
    }

    // Alors — import vide refusé en entier.
    if (erreurVide !== undefined) {
      expect(erreurVide).toBeDefined();
      const messageErreur = String(
        (erreurVide as { message?: string })?.message ?? erreurVide,
      );
      expect(messageErreur.length).toBeGreaterThan(0);
    } else {
      expect(compteRenduVide).toBeDefined();
      expect(estRefusEnEntier(compteRenduVide!)).toBe(true);
      expect(compteRenduVide!.ajoutes ?? 0).toBe(0);
      expect(compteRenduVide!.misAJour ?? 0).toBe(0);
    }

    // Et — état complet inchangé (sentiers, spots, points d'eau, critères, alias).
    const apresVide = await capturerInstantane(accesBdd);
    expect(apresVide).toEqual(instantaneInitial);
    expect(await depotReferentiel.lireSentier(ID_S1)).not.toBeNull();
    expect(await depotReferentiel.lireSentier(ID_S2)).not.toBeNull();
    expect(await depotReferentiel.lireSpot(ID_SP1)).not.toBeNull();
  });
});
