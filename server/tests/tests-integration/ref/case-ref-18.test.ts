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

/** État initial db-test — Données CASE. */
const ID_S1 = uuidTest("S1");
const ID_S2 = uuidTest("S2");
const ID_SP1 = uuidTest("SP1");
const ID_PE1 = uuidTest("PE1");

/**
 * Fichier syntaxiquement corrompu / illisible — Données CASE :
 * `{ "sentiers": [ { invalide `
 */
const CONTENU_ILLISIBLE = '{ "sentiers": [ { invalide ';

/** Fichier complètement vide — Données CASE. */
const CONTENU_VIDE = "";

const ID_J_S1_DEP = uuidTest("ref18-j-s1-dep");
const ID_J_S1_ARR = uuidTest("ref18-j-s1-arr");
const ID_J_S2_DEP = uuidTest("ref18-j-s2-dep");
const ID_J_S2_ARR = uuidTest("ref18-j-s2-arr");

const GEO_S1 = Object.freeze([
  Object.freeze([55.43, -21.05, 800] as const),
  Object.freeze([55.44, -21.06, 820] as const),
] as const);
const GEO_S2 = Object.freeze([
  Object.freeze([55.45, -21.07, 700] as const),
  Object.freeze([55.46, -21.08, 720] as const),
] as const);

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
  readonly sentiers: string;
  readonly spots: string;
  readonly pointsEau: string;
  readonly criteres: string;
  readonly alias: string;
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
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'Sentier S1', $4::timestamptz),
       ($2, 'sentier', 'Sentier S2', $4::timestamptz),
       ($3, 'spot_peche', 'Spot SP1', $4::timestamptz)`,
    [ID_S1, ID_S2, ID_SP1, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1500, 20, 0),
       ($3, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1500, 20, 0)`,
    [ID_S1, geoJsonLineStringZ(GEO_S1), ID_S2, geoJsonLineStringZ(GEO_S2)],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $11, $12), 4326)),
       ($13, ST_SetSRID(ST_MakePoint($14, $15, $16), 4326))`,
    [
      ID_J_S1_DEP,
      s1Dep[0],
      s1Dep[1],
      s1Dep[2],
      ID_J_S1_ARR,
      s1Arr[0],
      s1Arr[1],
      s1Arr[2],
      ID_J_S2_DEP,
      s2Dep[0],
      s2Dep[1],
      s2Dep[2],
      ID_J_S2_ARR,
      s2Arr[0],
      s2Arr[1],
      s2Arr[2],
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $5), ($2, $5), ($3, $6), ($4, $6)`,
    [ID_J_S1_DEP, ID_J_S1_ARR, ID_J_S2_DEP, ID_J_S2_ARR, ID_S1, ID_S2],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)`,
    [ID_SP1, 55.2225, -21.0281],
  );

  await accesBdd.query(
    `INSERT INTO point_eau (id, position, nom, source_maj_le)
     VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, 800), 4326), 'PE1', NULL)`,
    [ID_PE1, 55.43, -21.05],
  );

  await accesBdd.query(
    `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
     VALUES ($1, $2)`,
    [ID_PE1, ID_S1],
  );
}

async function capturerInstantane(
  accesBdd: AccesBdd,
): Promise<InstantaneReferentiel> {
  const sentiers = await accesBdd.query(
    `SELECT a.id, a.nom, a.maj_le, s.cotation,
            ST_AsGeoJSON(s.trace) AS trace,
            s.longueur, s.denivele_positif, s.denivele_negatif
       FROM activite a
       JOIN sentier s ON s.id = a.id
      ORDER BY a.id`,
  );
  const spots = await accesBdd.query(
    `SELECT a.id, a.nom, a.maj_le,
            ST_AsGeoJSON(sp.position) AS position,
            sp.commune, sp.secteur_pluie_zone_id
       FROM activite a
       JOIN spot_peche sp ON sp.id = a.id
      ORDER BY a.id`,
  );
  const pointsEau = await accesBdd.query(
    `SELECT pe.id, pe.nom, ST_AsGeoJSON(pe.position) AS position,
            pe.source_maj_le, pes.sentier_id
       FROM point_eau pe
       LEFT JOIN point_eau_sentier pes ON pes.point_eau_id = pe.id
      ORDER BY pe.id, pes.sentier_id`,
  );
  const criteres = await accesBdd.query(
    `SELECT id, sentier_id, sensibilite, condition, zone_id, valide_recette
       FROM critere_securite
      ORDER BY id`,
  );
  const alias = await accesBdd.query(
    `SELECT source, alias, activite_id
       FROM alias_source
      ORDER BY source, alias`,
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
