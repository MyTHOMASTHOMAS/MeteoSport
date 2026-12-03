/**
 * CASE-ARCH-17 — Refus bloquant d'une configuration invalide (Zod / métier)
 * ou d'un chevauchement de zones météo (SPEC-ARCH-05 AC-2, REQ-108,
 * SPEC-METEO-02, ADR-002, ADR-003, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md`)
 * - `chargerConfigurationDemarrage` ←
 *   `server/src/services/config/startup-config.service.ts` (SRV-SVC-001,
 *   `signature-server-services.md`) — refus Zod / chevauchement via
 *   `SRV-DOM-009` `zone-overlap.engine.ts` (`signature-server-domain.md`)
 * - Port `LecteurDonneesDemarrage` ← `server/src/types/file-store.types.ts`
 *   (SRV-TYP-013, `signature-server-fondations.md`)
 * - Schémas env / catalogue / GeoJSON ← SRV-CFG-001..003
 *   (`signature-server-config.md`)
 * - Route `GET|PUT /api/admin/parametres` ← SRV-CTL-012
 *   (`signature-server-controllers.md`) ; motif SHD-SCH-013
 *   (`signature-shared.md`)
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001)
 * - `ROLE_ADMINISTRATEUR` ← `@meteosport/shared/constants/role.constants`
 *   (SHD-CST-003, `signature-shared.md`)
 * Helpers hors inventaire (ADR-011) : `creerClientTest`,
 * `creerDependancesTest`, `reinitialiserBaseTest` ← `server/tests/helpers/`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { chargerConfigurationDemarrage } from "../../../src/services/config/startup-config.service.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe (Horloge de test, ADR-011 point 6, TZ=UTC). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Clé d'environnement technique requise (SRV-CFG-001 / env.config.ts). */
const CLE_ENV_REQUISE = "SESSION_SECRET";

/**
 * Scalaire métier âge max fraîcheur REQ-115 (Données : `<= 0`).
 * Catalogue `parameter-catalog.config.ts` (SRV-CFG-002), domaine METEO.
 */
const CLE_AGE_MAX_PREVISIONS = "METEO.age_max_previsions_h";

/**
 * Paliers VMA (Données : recouvrement / trou) — domaine TRAIL / CALC,
 * cohérence croisée catalogue (SRV-CFG-002).
 */
const CLE_PALIERS_VMA = "TRAIL.paliers_vma";

/** Route admin paramètres (SRV-CTL-012). */
const CHEMIN_ADMIN_PARAMETRES = "/api/admin/parametres";

/** Zones en conflit de chevauchement intérieur (message explicite). */
const ZONE_CHEVAUCHE_A = "ZONE-ARCH17-CHEV-A";
const ZONE_CHEVAUCHE_B = "ZONE-ARCH17-CHEV-B";

/** Zones frontière 2D partagée (aire intérieure nulle — Données). */
const ZONE_FRONTIERE_OUEST = "ZONE-ARCH17-FRONT-O";
const ZONE_FRONTIERE_EST = "ZONE-ARCH17-FRONT-E";

/** Tranches altimétriques contiguës (Données : `[0, 1500[` et `[1500, +∞[`). */
const ZONE_ALT_BASSE = "ZONE-ARCH17-ALT-BAS";
const ZONE_ALT_HAUTE = "ZONE-ARCH17-ALT-HAUT";
const ALTITUDE_SEUIL_M = 1500;

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.arch17@exemple.re",
  motDePasse: "Mafate-2025",
});

/** Résultat attendu calculé à la main (CASE-ARCH-17). */
const RESULTAT_ATTENDU = Object.freeze({
  casInvalidesAcceptes: 0,
  chevauchementsAcceptesAuDemarrage: 0,
  fauxPositifsFrontiereContigue: 0,
});

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<unknown>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeParametre = {
  cle: string;
  valeur: unknown;
};

type ResultatDemarrage =
  | { ok: true; config: unknown }
  | { ok: false; motif: string }
  | unknown;

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function extraireMotifRefus(erreur: unknown): string {
  if (typeof erreur === "string") {
    return erreur;
  }
  if (erreur instanceof Error) {
    return erreur.message;
  }
  if (estEnregistrement(erreur)) {
    const motif = erreur.motif ?? erreur.message;
    if (typeof motif === "string") {
      return motif;
    }
  }
  return String(erreur);
}

/**
 * Interprète le contrat de refus démarrage (throw ou Result `{ ok: false }`).
 * Ne simule pas la validation : appelle uniquement le service réel.
 */
async function tenterChargementConfiguration(
  lecteur: LecteurDonneesDemarrage,
): Promise<{ accepte: boolean; motif: string }> {
  try {
    const resultat = (await chargerConfigurationDemarrage({
      lecteurDonnees: lecteur,
    })) as ResultatDemarrage;

    if (
      estEnregistrement(resultat) &&
      "ok" in resultat &&
      resultat.ok === false
    ) {
      return {
        accepte: false,
        motif: extraireMotifRefus(resultat.motif ?? resultat),
      };
    }
    return { accepte: true, motif: "" };
  } catch (erreur: unknown) {
    return { accepte: false, motif: extraireMotifRefus(erreur) };
  }
}

type PolygoneGeoJson = {
  type: "Polygon";
  coordinates: number[][][];
};

type FeatureZoneGeoJson = {
  type: "Feature";
  id: string;
  properties: Record<string, unknown>;
  geometry: PolygoneGeoJson;
};

type FeatureCollectionGeoJson = {
  type: "FeatureCollection";
  features: FeatureZoneGeoJson[];
};

function polygoneCarre(
  xMin: number,
  yMin: number,
  xMax: number,
  yMax: number,
): PolygoneGeoJson {
  return {
    type: "Polygon",
    coordinates: [
      [
        [xMin, yMin],
        [xMax, yMin],
        [xMax, yMax],
        [xMin, yMax],
        [xMin, yMin],
      ],
    ],
  };
}

function featureZone(options: {
  identifiant: string;
  geometry: PolygoneGeoJson;
  altitudeMin?: number;
  altitudeMax?: number | null;
}): FeatureZoneGeoJson {
  const properties: Record<string, unknown> = {
    identifiant: options.identifiant,
    nom: options.identifiant,
    type: "secteur_altitude",
  };
  if (options.altitudeMin !== undefined) {
    properties.altitudeMin = options.altitudeMin;
  }
  if (options.altitudeMax !== undefined) {
    properties.altitudeMax = options.altitudeMax;
  }
  return {
    type: "Feature",
    id: options.identifiant,
    properties,
    geometry: options.geometry,
  };
}

function collectionZones(
  features: readonly FeatureZoneGeoJson[],
): FeatureCollectionGeoJson {
  return {
    type: "FeatureCollection",
    features: [...features],
  };
}

/**
 * Lecteur de démarrage (SRV-TYP-013) : env + GeoJSON injectés, sans I/O réelle.
 */
function creerLecteurDemarrage(options: {
  env: Record<string, string | undefined>;
  decoupageGeoJson: FeatureCollectionGeoJson;
}): LecteurDonneesDemarrage {
  const env = { ...options.env };
  const geojson = structuredClone(options.decoupageGeoJson);
  return {
    lireEnvironnementBrut: () => ({ ...env }),
    lireFichierTexte: async (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return JSON.stringify(geojson);
      }
      return "{}";
    },
    lireFichierJson: async (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return structuredClone(geojson);
      }
      return {};
    },
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

/** Env technique minimal valide (hors clé volontairement absente). */
function envTechniqueValide(
  surcharges: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-arch17-valide-pour-tests",
    COOKIE_SECURE: "false",
    LOG_LEVEL: "silent",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_MODEL: "stub",
    IA_ACTIVE: "false",
    METEO_FRANCE_API_KEY: "stub-mf",
    CHEMIN_DECOUPAGE_METEO: "server/data/weather-zones.geojson",
    ...surcharges,
  };
}

/** Découpage sans chevauchement (baseline démarrage OK). */
function decoupageSansConflit(): FeatureCollectionGeoJson {
  return collectionZones([
    featureZone({
      identifiant: "ZONE-ARCH17-OK-1",
      geometry: polygoneCarre(55.2, -21.2, 55.3, -21.1),
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
    featureZone({
      identifiant: "ZONE-ARCH17-OK-2",
      geometry: polygoneCarre(55.4, -21.2, 55.5, -21.1),
      altitudeMin: ALTITUDE_SEUIL_M,
      altitudeMax: null,
    }),
  ]);
}

/**
 * Chevauchement intérieur non nul + même tranche d'altitude (Données rejet).
 * Carrés [55.20–55.30] et [55.25–55.35] → aire(intersection) > 0.
 */
function decoupageChevauchementInterieur(): FeatureCollectionGeoJson {
  return collectionZones([
    featureZone({
      identifiant: ZONE_CHEVAUCHE_A,
      geometry: polygoneCarre(55.2, -21.2, 55.3, -21.1),
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
    featureZone({
      identifiant: ZONE_CHEVAUCHE_B,
      geometry: polygoneCarre(55.25, -21.15, 55.35, -21.05),
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
  ]);
}

/**
 * Frontière 2D partagée uniquement (aire intérieure nulle — Données acceptation).
 * Carrés adjacents partageant x = 55.3.
 */
function decoupageFrontiere2dPartagee(): FeatureCollectionGeoJson {
  return collectionZones([
    featureZone({
      identifiant: ZONE_FRONTIERE_OUEST,
      geometry: polygoneCarre(55.2, -21.2, 55.3, -21.1),
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
    featureZone({
      identifiant: ZONE_FRONTIERE_EST,
      geometry: polygoneCarre(55.3, -21.2, 55.4, -21.1),
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
  ]);
}

/**
 * Tranches altimétriques contiguës `[0, 1500[` et `[1500, +∞[` (Données).
 * Même emprise 2D, altitudes semi-ouvertes sans chevauchement.
 */
function decoupageTranchesAltitudeContigues(): FeatureCollectionGeoJson {
  const emprise = polygoneCarre(55.2, -21.2, 55.3, -21.1);
  return collectionZones([
    featureZone({
      identifiant: ZONE_ALT_BASSE,
      geometry: emprise,
      altitudeMin: 0,
      altitudeMax: ALTITUDE_SEUIL_M,
    }),
    featureZone({
      identifiant: ZONE_ALT_HAUTE,
      geometry: structuredClone(emprise),
      altitudeMin: ALTITUDE_SEUIL_M,
      altitudeMax: null,
    }),
  ]);
}

function extraireListeParametres(corps: unknown): EntreeParametre[] {
  if (Array.isArray(corps)) {
    return corps.filter(estEnregistrement) as EntreeParametre[];
  }
  if (!estEnregistrement(corps)) {
    return [];
  }
  const candidats = [corps.parametres, corps.jeu, corps.items];
  for (const candidat of candidats) {
    if (Array.isArray(candidat)) {
      return candidat.filter(estEnregistrement) as EntreeParametre[];
    }
  }
  return [];
}

function lireValeurParametre(
  liste: readonly EntreeParametre[],
  cle: string,
): unknown {
  const trouve = liste.find((entree) => entree.cle === cle);
  expect(trouve, `paramètre seed absent : ${cle}`).toBeDefined();
  return trouve!.valeur;
}

describe("CASE-ARCH-17 — refus configuration invalide et chevauchement zones", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd as AccesBdd;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
  });

  async function creerCompteAdmin(client: ClientTest): Promise<void> {
    const inscription = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_ADMIN.identifiant,
        motDePasse: COMPTE_ADMIN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail"],
      }),
    });
    expect(inscription.status).toBeLessThan(500);

    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR, COMPTE_ADMIN.identifiant],
    );

    const connexion = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_ADMIN.identifiant,
        motDePasse: COMPTE_ADMIN.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  it("test_CASE_ARCH_17_invalid_config_and_zone_overlap_rejection", async () => {
    let casInvalidesAcceptes = 0;
    let chevauchementsAcceptes = 0;
    let fauxPositifsFrontiere = 0;

    // ------------------------------------------------------------------
    // 1) Config Zod invalide au démarrage (env requise manquante)
    // ------------------------------------------------------------------
    // Supprime explicitement la clé pour Zod « required »
    const envSansCle = {
      ...envTechniqueValide(),
    };
    delete envSansCle[CLE_ENV_REQUISE];
    const lecteurSansCle = creerLecteurDemarrage({
      env: envSansCle,
      decoupageGeoJson: decoupageSansConflit(),
    });

    const refusZod = await tenterChargementConfiguration(lecteurSansCle);
    if (refusZod.accepte) {
      casInvalidesAcceptes += 1;
    }
    expect(refusZod.accepte).toBe(false);
    expect(refusZod.motif.length).toBeGreaterThan(0);
    expect(refusZod.motif).toMatch(new RegExp(CLE_ENV_REQUISE, "i"));

    // ------------------------------------------------------------------
    // 2) Chevauchement intérieur GeoJSON + même tranche altitude → refus
    // ------------------------------------------------------------------
    const lecteurChevauchement = creerLecteurDemarrage({
      env: envTechniqueValide(),
      decoupageGeoJson: decoupageChevauchementInterieur(),
    });
    const refusChevauchement =
      await tenterChargementConfiguration(lecteurChevauchement);
    if (refusChevauchement.accepte) {
      chevauchementsAcceptes += 1;
    }
    expect(refusChevauchement.accepte).toBe(false);
    expect(refusChevauchement.motif.length).toBeGreaterThan(0);
    expect(refusChevauchement.motif).toMatch(
      new RegExp(ZONE_CHEVAUCHE_A, "i"),
    );
    expect(refusChevauchement.motif).toMatch(
      new RegExp(ZONE_CHEVAUCHE_B, "i"),
    );

    // ------------------------------------------------------------------
    // 3) Paramètre métier invalide via admin → HTTP 400, ancienne valeur
    // ------------------------------------------------------------------
    const clientAdmin = creerClientTest(adresse);
    await creerCompteAdmin(clientAdmin);

    const lectureInitiale = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "GET",
    });
    expect(lectureInitiale.status).toBe(200);
    const catalogueInitial = extraireListeParametres(
      (await lectureInitiale.json()) as unknown,
    );
    const ageMaxP0 = lireValeurParametre(
      catalogueInitial,
      CLE_AGE_MAX_PREVISIONS,
    );
    expect(ageMaxP0).not.toEqual(0);
    if (typeof ageMaxP0 === "number") {
      expect(ageMaxP0).toBeGreaterThan(0);
    }

    // Scalaire métier <= 0 (Données)
    const refusAgeMax = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          cle: CLE_AGE_MAX_PREVISIONS,
          valeur: 0,
          motif: "tentative invalide CASE-ARCH-17 age max <= 0",
        }),
      ),
    });
    if (refusAgeMax.status !== 400) {
      casInvalidesAcceptes += 1;
    }
    expect(refusAgeMax.status).toBe(400);
    const corpsAgeMax = (await refusAgeMax.json()) as unknown;
    expect(corpsAgeMax).toEqual({ message: expect.any(String) });
    expect(
      (corpsAgeMax as { message: string }).message.length,
    ).toBeGreaterThan(0);
    expect((corpsAgeMax as { message: string }).message).toMatch(
      new RegExp(CLE_AGE_MAX_PREVISIONS, "i"),
    );

    // Palier VMA avec trou / recouvrement (Données)
    const paliersInvalides = Object.freeze([
      Object.freeze({ min: 0, max: 10 }),
      Object.freeze({ min: 12, max: 20 }), // trou en 10–12
    ]);
    const refusVma = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          cle: CLE_PALIERS_VMA,
          valeur: paliersInvalides,
          motif: "tentative invalide CASE-ARCH-17 paliers VMA avec trou",
        }),
      ),
    });
    if (refusVma.status !== 400) {
      casInvalidesAcceptes += 1;
    }
    expect(refusVma.status).toBe(400);
    const corpsVma = (await refusVma.json()) as unknown;
    expect(corpsVma).toEqual({ message: expect.any(String) });
    expect((corpsVma as { message: string }).message.length).toBeGreaterThan(0);
    expect((corpsVma as { message: string }).message).toMatch(
      new RegExp(CLE_PALIERS_VMA, "i"),
    );

    // Anciennes valeurs conservées en base (âge max + paliers VMA)
    const paliersVmaP0 = lireValeurParametre(catalogueInitial, CLE_PALIERS_VMA);
    const lectureApres = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "GET",
    });
    expect(lectureApres.status).toBe(200);
    const catalogueApres = extraireListeParametres(
      (await lectureApres.json()) as unknown,
    );
    expect(
      lireValeurParametre(catalogueApres, CLE_AGE_MAX_PREVISIONS),
    ).toEqual(ageMaxP0);
    expect(lireValeurParametre(catalogueApres, CLE_PALIERS_VMA)).toEqual(
      paliersVmaP0,
    );

    // ------------------------------------------------------------------
    // 4) Limites acceptées — frontière 2D (aire === 0) et tranches contiguës
    // ------------------------------------------------------------------
    const lecteurFrontiere = creerLecteurDemarrage({
      env: envTechniqueValide(),
      decoupageGeoJson: decoupageFrontiere2dPartagee(),
    });
    const acceptFrontiere =
      await tenterChargementConfiguration(lecteurFrontiere);
    if (!acceptFrontiere.accepte) {
      fauxPositifsFrontiere += 1;
    }
    expect(acceptFrontiere.accepte).toBe(true);

    const lecteurAltitude = creerLecteurDemarrage({
      env: envTechniqueValide(),
      decoupageGeoJson: decoupageTranchesAltitudeContigues(),
    });
    const acceptAltitude =
      await tenterChargementConfiguration(lecteurAltitude);
    if (!acceptAltitude.accepte) {
      fauxPositifsFrontiere += 1;
    }
    expect(acceptAltitude.accepte).toBe(true);

    // ------------------------------------------------------------------
    // Résultat attendu (calculé à la main)
    // ------------------------------------------------------------------
    expect(casInvalidesAcceptes).toBe(RESULTAT_ATTENDU.casInvalidesAcceptes);
    expect(chevauchementsAcceptes).toBe(
      RESULTAT_ATTENDU.chevauchementsAcceptesAuDemarrage,
    );
    expect(fauxPositifsFrontiere).toBe(
      RESULTAT_ATTENDU.fauxPositifsFrontiereContigue,
    );
  });
});
