/**
 * CASE-REF-15 — Réimport mettant à jour un élément existant sans doublon
 * — SPEC-REF-04 AC-2 (REQ-032).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration CLI/service (ADR-011 pts 1, 6, 7, 14 ; ADR-007) :
 * `db-test` PostGIS + `Horloge` / TZ=UTC ; orchestration
 * `referential-import.service` (SRV-SVC-016) + écriture
 * `referential-import.repository` (SRV-LIB-012) + lecture
 * `referential.repository` (SRV-LIB-011) ; schémas SRV-CFG-004 ;
 * lecture fichier / rapport SRV-TYP-013 ; CLI SRV-CLI-003 enveloppe le service.
 * Hors portée : forçages R-08 / alertes R-11 (`CASE-REF-17`) ;
 * conflits d'alias (`CASE-REF-22`).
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
 *   (SRV-CFG-004)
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

/** Chemin logique du fichier de réimport (lu via SRV-TYP-013). */
const CHEMIN_FICHIER_REIMPORT =
  "server/tests/fixtures/ref/case-ref-15-reimport.json";

/** Échelle de cotation officielle injectée (fixture technique). */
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
  const variant = (
    (Number.parseInt(hex.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Identifiants — Données CASE. */
const ID_SENTIER = uuidTest("roche-ecrite");
const NOM_SENTIER = "Roche Écrite";
const COTATION_AVANT = "T2";
const COTATION_APRES = "T3";

const ID_SPOT = uuidTest("boucan");
const NOM_SPOT_AVANT = "Boucan";
const NOM_SPOT_APRES = "Boucan Canot";
const COMMUNE_APRES = "Saint-Paul";

const ID_POINT_EAU = uuidTest("pe-col");
const LAT_PE_AVANT = -21.05;
const LON_PE_AVANT = 55.43;
const LAT_PE_APRES = -21.051;
const LON_PE_APRES = 55.431;

/** Compteurs compte rendu — Résultat attendu CASE. */
const AJOUTES = 0;
const MIS_A_JOUR = 3;
const REFUSES = 0;

/**
 * Jonctions / tracé minimal (fixtures techniques hors Données CASE —
 * nécessaires à un import structurellement valide, ADR-007 / SRV-CFG-004).
 */
const ID_J_DEP = uuidTest("ref15-jonction-roche-dep");
const ID_J_ARR = uuidTest("ref15-jonction-roche-arr");

const TRACE_COORDINATES = Object.freeze([
  Object.freeze([55.43, -21.05, 1200] as const),
  Object.freeze([55.445, -21.068, 1540] as const),
] as const);

/** Forme du compte rendu d'import — ADR-007 point 3 / Résultat attendu. */
type CompteRenduImport = {
  readonly ajoutes: number;
  readonly misAJour: number;
  readonly refuses: number;
};

type ServiceImportReferentiels = {
  importer: (cheminFichier: string) => Promise<CompteRenduImport>;
};

type SentierLu = {
  readonly id: string;
  readonly nom: string;
  readonly cotationOfficielle: string;
};

type SpotLu = {
  readonly id: string;
  readonly nom: string;
  readonly commune?: string | null;
  readonly position?: {
    readonly lat?: number;
    readonly latitude?: number;
    readonly lon?: number;
    readonly longitude?: number;
    /** Point GeoJSON `[lon, lat, alt]` (`PointZ`, SRV-TYP-005). */
    readonly coordinates?: readonly number[];
  };
  readonly latitude?: number;
  readonly lat?: number;
  readonly longitude?: number;
  readonly lon?: number;
};

type PointEauLu = {
  readonly id: string;
  readonly position?: {
    readonly lat?: number;
    readonly latitude?: number;
    readonly lon?: number;
    readonly longitude?: number;
    /** Point GeoJSON `[lon, lat, alt]` (`PointZ`, SRV-TYP-005). */
    readonly coordinates?: readonly number[];
  };
  readonly latitude?: number;
  readonly lat?: number;
  readonly longitude?: number;
  readonly lon?: number;
};

function geoJsonLineStringZ(
  sommets: readonly (readonly [number, number, number])[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: sommets.map(([lon, lat, alt]) => [lon, lat, alt]),
  });
}

function lireLatitude(entite: SpotLu | PointEauLu): number | undefined {
  return (
    entite.position?.lat ??
    entite.position?.latitude ??
    entite.position?.coordinates?.[1] ??
    entite.lat ??
    entite.latitude
  );
}

function lireLongitude(entite: SpotLu | PointEauLu): number | undefined {
  return (
    entite.position?.lon ??
    entite.position?.longitude ??
    entite.position?.coordinates?.[0] ??
    entite.lon ??
    entite.longitude
  );
}

/**
 * État avant réimport — Données CASE (sentier T2, spot Boucan, pe-col).
 */
async function chargerEtatInitial(accesBdd: AccesBdd): Promise<void> {
  const [dep, arr] = TRACE_COORDINATES;

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $5::timestamptz),
       ($3, 'spot_peche', $4, $5::timestamptz)`,
    [ID_SENTIER, NOM_SENTIER, ID_SPOT, NOM_SPOT_AVANT, INSTANT_FIXE],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES (
       $1, 'sentier', $2,
       ST_SetSRID(ST_GeomFromGeoJSON($3), 4326),
       2400, 340, 0
     )`,
    [ID_SENTIER, COTATION_AVANT, geoJsonLineStringZ(TRACE_COORDINATES)],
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
    [ID_J_DEP, ID_J_ARR, ID_SENTIER],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), $4, NULL)`,
    [ID_SPOT, 55.2225, -21.0281, null],
  );

  await accesBdd.query(
    `INSERT INTO point_eau (id, position, nom, source_maj_le)
     VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, 1200), 4326), 'Col', NULL)`,
    [ID_POINT_EAU, LON_PE_AVANT, LAT_PE_AVANT],
  );

  await accesBdd.query(
    `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
     VALUES ($1, $2)`,
    [ID_POINT_EAU, ID_SENTIER],
  );
}

/**
 * Contenu du fichier de réimport — Données CASE
 * (cotation T3, nom Boucan Canot, position pe-col mise à jour).
 */
const FICHIER_REIMPORT = Object.freeze({
  jonctions: Object.freeze([
    Object.freeze({
      id: ID_J_DEP,
      nom: "Départ Roche Écrite",
      position: Object.freeze({ lon: 55.43, lat: -21.05 }),
    }),
    Object.freeze({
      id: ID_J_ARR,
      nom: "Arrivée Roche Écrite",
      position: Object.freeze({ lon: 55.445, lat: -21.068 }),
    }),
  ]),
  sentiers: Object.freeze([
    Object.freeze({
      id: ID_SENTIER,
      nom: NOM_SENTIER,
      cotationOfficielle: COTATION_APRES,
      jonctionDepartId: ID_J_DEP,
      jonctionArriveeId: ID_J_ARR,
      trace: Object.freeze({
        type: "LineString",
        coordinates: TRACE_COORDINATES.map((c) => Object.freeze([...c])),
      }),
    }),
  ]),
  spots: Object.freeze([
    Object.freeze({
      id: ID_SPOT,
      nom: NOM_SPOT_APRES,
      position: Object.freeze({ lat: -21.0281, lon: 55.2225 }),
      commune: COMMUNE_APRES,
    }),
  ]),
  pointsEau: Object.freeze([
    Object.freeze({
      id: ID_POINT_EAU,
      nom: "Col",
      position: Object.freeze({ lat: LAT_PE_APRES, lon: LON_PE_APRES }),
      sentierIds: Object.freeze([ID_SENTIER]),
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

async function compterParId(
  accesBdd: AccesBdd,
  table: "activite" | "sentier" | "spot_peche" | "point_eau",
  id: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS n FROM ${table} WHERE id = $1`,
    [id],
  );
  return Number(resultat.rows[0]?.n ?? 0);
}

describe("CASE-REF-15 — réimport mise à jour en place sans doublon", () => {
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
    await chargerEtatInitial(accesBdd);
  });

  it("test_CASE_REF_15_reimport_mise_a_jour_en_place_sans_doublon", async () => {
    // Étant donné — sentier T2, spot Boucan, pe-col déjà en db-test (Données).
    fichiersParChemin.set(CHEMIN_FICHIER_REIMPORT, FICHIER_REIMPORT);

    // Quand — réimport des trois mêmes identifiants avec valeurs corrigées.
    const compteRendu = await serviceImport.importer(CHEMIN_FICHIER_REIMPORT);

    // Alors — aucun doublon (COUNT = 1 pour chaque id).
    expect(await compterParId(accesBdd, "sentier", ID_SENTIER)).toBe(1);
    expect(await compterParId(accesBdd, "spot_peche", ID_SPOT)).toBe(1);
    expect(await compterParId(accesBdd, "point_eau", ID_POINT_EAU)).toBe(1);

    // Et — nouvelles valeurs effectives (Résultat attendu).
    const sentier = (await depotReferentiel.lireSentier(
      ID_SENTIER,
    )) as SentierLu | null;
    expect(sentier).not.toBeNull();
    expect(sentier!.cotationOfficielle).toBe(COTATION_APRES);
    expect(sentier!.nom).toBe(NOM_SENTIER);

    const spot = (await depotReferentiel.lireSpot(ID_SPOT)) as SpotLu | null;
    expect(spot).not.toBeNull();
    expect(spot!.nom).toBe(NOM_SPOT_APRES);
    expect(spot!.commune).toBe(COMMUNE_APRES);

    const pointsEau = (await depotReferentiel.listerPointsEau(
      ID_SENTIER,
    )) as readonly PointEauLu[];
    const peCol = pointsEau.find((p) => p.id === ID_POINT_EAU);
    expect(peCol).toBeDefined();
    expect(lireLatitude(peCol!)).toBeCloseTo(LAT_PE_APRES, 5);
    expect(lireLongitude(peCol!)).toBeCloseTo(LON_PE_APRES, 5);

    // Et — compte rendu : 0 ajouté, 3 mis à jour, 0 refusé.
    expect(compteRendu.ajoutes).toBe(AJOUTES);
    expect(compteRendu.misAJour).toBe(MIS_A_JOUR);
    expect(compteRendu.refuses).toBe(REFUSES);
  });
});
