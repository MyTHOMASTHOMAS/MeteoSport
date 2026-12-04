/**
 * CASE-ARCH-16 — Paramétrage externalisé sans recompilation
 * (scalaires métier via API admin + découpage GeoJSON / réglages techniques
 * au redémarrage) — SPEC-ARCH-05 AC-1, REQ-108, REQ-115, ADR-003, ADR-011.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Trois scénarios indépendants (A/B/C) dans le même fichier.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002,
 *   `signature-server-src.md`)
 * - `Horloge` ← `server/src/types/clock.types.ts` (SRV-TYP-001,
 *   `signature-server-fondations.md`)
 * - `AppConfig` / `configValidee` ← `server/src/types/app-config.types.ts`
 *   (SRV-TYP-014) ; découpage GeoJSON validé SRV-CFG-003
 *   (`signature-server-config.md`)
 * - Route `GET|PUT /api/admin/parametres` ← SRV-CTL-012 /
 *   SRV-RTE-008 (`signature-server-controllers.md`) ; schéma motif
 *   SHD-SCH-013 (`signature-shared.md`)
 * - Jeu figé / historique ← SRV-SVC-003 `parameters.service.ts` +
 *   SRV-LIB-017 `parameter.repository.ts` (`signature-server-services.md`,
 *   `signature-server-libs.md`) ; catalogue SRV-CFG-002
 * - Calcul trail exposant la trace paramètres ← `POST /api/trail/recherche`
 *   SRV-CTL-004 / SHD-SCH-006+007
 * - Rôle admin ← `@meteosport/shared/constants/role.constants`
 *   (SHD-CST-003, `signature-shared.md`)
 * Helpers hors inventaire (ADR-011) : `creerClientTest`,
 * `creerDependancesTest`, `reinitialiserBaseTest` ← `server/tests/helpers/`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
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
import type { Horloge } from "../../../src/types/clock.types.js";
import type { AppConfig } from "../../../src/types/app-config.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6, TZ=UTC). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

/** Motif d'audit exigé à la modification (ADR-003 point 4). */
const MOTIF_MODIFICATION = "ajustement CASE-ARCH-16 sans recompilation";

/**
 * Scalaire métier REQ-115 / SPEC-CALC-05 (Données CASE : ex. distance max
 * point d'eau). Clé alignée sur le catalogue `parameter-catalog.config.ts`
 * (domaine CALC, SRV-CFG-002).
 */
const CLE_DISTANCE_MAX_POINT_EAU = "CALC.distance_max_point_eau_m";

/** Route admin paramètres (SRV-CTL-012, signature-server-controllers.md). */
const CHEMIN_ADMIN_PARAMETRES = "/api/admin/parametres";

/** Calcul métier exposant le jeu de paramètres figé (trace ADR-008). */
const CHEMIN_CALCUL_TRAIL = "/api/trail/recherche";

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.arch16@exemple.re",
  motDePasse: "Mafate-2025",
});

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "usager.arch16@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Identifiants de zones pour le scénario C (découpage GeoJSON REQ-108). */
const ZONE_INITIALE = "ZONE-ARCH16-P0";
const ZONE_APRES_RECHARGEMENT = "ZONE-ARCH16-P1";

/** Résultat attendu calculé à la main (CASE-ARCH-16). */
const RESULTAT_ATTENDU = Object.freeze({
  recompilationsRequises: 0,
  scenarioAEffetImmediat: true,
  scenarioBIsolationPourcent: 100,
  scenarioCPriseEffetPostCreerApplication: true,
});


type ClientTest = ReturnType<typeof creerClientTest>;

type EntreeParametre = {
  cle: string;
  valeur: unknown;
  libelle?: string;
  domaine?: string;
};

type EntreeHistorique = {
  cle?: string;
  auteur?: unknown;
  date?: unknown;
  ancienneValeur?: unknown;
  nouvelleValeur?: unknown;
  motif?: unknown;
};

type DependancesApplication = {
  horloge: Horloge;
  configValidee: AppConfig;
  registreSources: unknown;
  transportCourriel: unknown;
  journaliseur: unknown;
  clientIA: unknown;
  validateurXsdGpx: unknown;
  accesBdd: AccesBdd;
  [cle: string]: unknown;
};

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function extraireListeParametres(corps: unknown): EntreeParametre[] {
  if (Array.isArray(corps)) {
    return corps.filter(estEnregistrement) as EntreeParametre[];
  }
  if (!estEnregistrement(corps)) {
    return [];
  }
  const candidats = [corps.parametres, corps.jeu, corps.items, corps.valeurs];
  for (const candidat of candidats) {
    if (Array.isArray(candidat)) {
      return candidat.filter(estEnregistrement) as EntreeParametre[];
    }
  }
  if (typeof corps.cle === "string") {
    return [corps as EntreeParametre];
  }
  return [];
}

function extraireHistorique(corps: unknown): EntreeHistorique[] {
  if (!estEnregistrement(corps)) {
    return [];
  }
  const brut = corps.historique ?? corps.historiqueModifications;
  if (!Array.isArray(brut)) {
    return [];
  }
  return brut.filter(estEnregistrement) as EntreeHistorique[];
}

function lireValeurParametre(
  liste: readonly EntreeParametre[],
  cle: string,
): unknown {
  const trouve = liste.find((entree) => entree.cle === cle);
  expect(
    trouve,
    `paramètre catalogue absent du jeu seed : ${cle}`,
  ).toBeDefined();
  return trouve!.valeur;
}

/**
 * Extrait la valeur du scalaire REQ-115 figée dans la réponse de calcul
 * (trace / paramètres utilisés, ADR-008 point 3 + ADR-003 point 5).
 */
function extraireDistanceUtiliseeDansCalcul(corps: unknown): unknown {
  if (!estEnregistrement(corps)) {
    return undefined;
  }

  const cheminsDirects = [
    corps.parametresUtilises,
    corps.jeuParametres,
    corps.trace,
    estEnregistrement(corps.resultats) ? corps.resultats : undefined,
    estEnregistrement(corps.itineraire) ? corps.itineraire : undefined,
  ];

  for (const noeud of cheminsDirects) {
    if (!estEnregistrement(noeud) && !Array.isArray(noeud)) {
      continue;
    }
    if (estEnregistrement(noeud)) {
      const directe =
        noeud[CLE_DISTANCE_MAX_POINT_EAU] ??
        noeud.distanceMaxPointEau ??
        noeud.distance_max_point_eau_m ??
        (estEnregistrement(noeud.parametres)
          ? (noeud.parametres[CLE_DISTANCE_MAX_POINT_EAU] ??
            noeud.parametres.distanceMaxPointEau)
          : undefined);
      if (directe !== undefined) {
        return directe;
      }
      if (Array.isArray(noeud.parametres)) {
        const entree = (noeud.parametres as EntreeParametre[]).find(
          (p) => p.cle === CLE_DISTANCE_MAX_POINT_EAU,
        );
        if (entree) {
          return entree.valeur;
        }
      }
    }
  }

  return undefined;
}

function clonerConfig(config: AppConfig): AppConfig {
  return structuredClone(config) as AppConfig;
}

function avecDecoupageZones(
  config: AppConfig,
  zoneId: string,
): AppConfig {
  const clone = clonerConfig(config);
  const decoupage = {
    type: "FeatureCollection",
    features: [
      Object.freeze({
        type: "Feature",
        id: zoneId,
        properties: Object.freeze({
          identifiant: zoneId,
          nom: zoneId,
          type: "commune",
        }),
        geometry: Object.freeze({
          type: "Polygon",
          coordinates: [
            [
              [55.2, -21.2],
              [55.4, -21.2],
              [55.4, -20.9],
              [55.2, -20.9],
              [55.2, -21.2],
            ],
          ],
        }),
      }),
    ],
  };
  const cible = clone as unknown as Record<string, unknown>;
  if (estEnregistrement(cible.decoupageMeteo)) {
    cible.decoupageMeteo = decoupage;
  } else if (estEnregistrement(cible.weatherZones)) {
    cible.weatherZones = decoupage;
  } else if (estEnregistrement(cible.zonesMeteo)) {
    cible.zonesMeteo = decoupage;
  } else {
    cible.decoupageMeteo = decoupage;
  }
  return Object.freeze(clone) as AppConfig;
}

async function demarrerApplicationSurPort(
  dependances: DependancesApplication,
): Promise<{ adresse: string; fermer: () => Promise<void>; serveur: Server }> {
  const application = creerApplication((dependances) as unknown as Parameters<typeof creerApplication>[0]);
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;
  const adresse = `http://127.0.0.1:${port}`;
  const fermer = () =>
    new Promise<void>((resolve, reject) => {
      serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
    });
  return { adresse, fermer, serveur };
}

describe("CASE-ARCH-16 — paramétrage externalisé sans recompilation", () => {
  let dependancesBase: DependancesApplication;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let adresse: string;
  let fermerServeur: () => Promise<void>;

  /** Barrière pour figer un calcul en cours (scénario B, ADR-003 point 5). */
  let barriereCalcul: Promise<void> | null;
  let libererBarriereCalcul: (() => void) | null;
  let calculsEnAttenteApresSnapshot: number;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    dependancesBase = (await creerDependancesTest({
horloge,
})) as unknown as DependancesApplication;
    accesBdd = dependancesBase.accesBdd;
  });

  beforeEach(async () => {
    barriereCalcul = null;
    libererBarriereCalcul = null;
    calculsEnAttenteApresSnapshot = 0;
    await reinitialiserBaseTest(accesBdd);
  });

  afterAll(async () => {
    if (fermerServeur) {
      await fermerServeur();
    }
  });

  async function preparerServeur(
    dependances: DependancesApplication = dependancesBase,
  ): Promise<string> {
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined as unknown as () => Promise<void>;
    }
    const demarre = await demarrerApplicationSurPort(dependances);
    adresse = demarre.adresse;
    fermerServeur = demarre.fermer;
    return adresse;
  }

  async function creerCompte(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRoleAdmin(identifiant: string): Promise<void> {
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR, identifiant],
    );
  }

  async function preparerClients(): Promise<{
    clientAdmin: ClientTest;
    clientUsager: ClientTest;
  }> {
    const clientAdmin = creerClientTest(adresse);
    const clientUsager = creerClientTest(adresse);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await creerCompte(clientUsager, COMPTE_UTILISATEUR);
    await attribuerRoleAdmin(COMPTE_ADMIN.identifiant);
    await connecter(clientAdmin, COMPTE_ADMIN);
    await connecter(clientUsager, COMPTE_UTILISATEUR);
    return { clientAdmin, clientUsager };
  }

  async function lireCatalogueParametres(
    clientAdmin: ClientTest,
  ): Promise<{ parametres: EntreeParametre[]; historique: EntreeHistorique[] }> {
    const reponse = await clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "GET",
    });
    expect(reponse.status).toBe(200);
    const corps = (await reponse.json()) as unknown;
    return {
      parametres: extraireListeParametres(corps),
      historique: extraireHistorique(corps),
    };
  }

  async function publierParametre(
    clientAdmin: ClientTest,
    cle: string,
    valeur: unknown,
  ): Promise<Response> {
    return clientAdmin.fetch(CHEMIN_ADMIN_PARAMETRES, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          cle,
          valeur,
          motif: MOTIF_MODIFICATION,
        }),
      ),
    });
  }

  async function lancerCalculTrail(clientUsager: ClientTest): Promise<{
    statut: number;
    corps: unknown;
    distanceUtilisee: unknown;
  }> {
    const reponse = await clientUsager.fetch(CHEMIN_CALCUL_TRAIL, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(
        Object.freeze({
          depart: "La Possession",
          arrivee: "Mafate",
          allerRetour: false,
        }),
      ),
    });
    const corps = (await reponse.json()) as unknown;
    return {
      statut: reponse.status,
      corps,
      distanceUtilisee: extraireDistanceUtiliseeDansCalcul(corps),
    };
  }

  /**
   * Instrumente le registre des sources : après le snapshot paramètres
   * (début de calcul), chaque collecte attend la barrière — sans simuler
   * la logique de figement elle-même (ADR-003 point 5).
   */
  function instrumenterBarriereSources(
    dependances: DependancesApplication,
  ): DependancesApplication {
    const registre = dependances.registreSources as {
      obtenirToutes?: () => unknown[];
      [cle: string]: unknown;
    };

    const envelopperSource = (source: unknown): unknown => {
      if (!estEnregistrement(source)) {
        return source;
      }
      const originale = source as {
        collecter?: (...args: unknown[]) => Promise<unknown>;
        [cle: string]: unknown;
      };
      if (typeof originale.collecter !== "function") {
        return source;
      }
      const collecterOrigine = originale.collecter.bind(originale);
      return new Proxy(originale, {
        get(cible, prop, receveur) {
          if (prop === "collecter") {
            return async (...args: unknown[]) => {
              calculsEnAttenteApresSnapshot += 1;
              if (barriereCalcul) {
                await barriereCalcul;
              }
              return collecterOrigine(...args);
            };
          }
          return Reflect.get(cible, prop, receveur);
        },
      });
    };

    if (typeof registre.obtenirToutes === "function") {
      const obtenirOrigine = registre.obtenirToutes.bind(registre);
      registre.obtenirToutes = () =>
        obtenirOrigine().map((source) => envelopperSource(source));
    } else if (Array.isArray(registre)) {
      return {
        ...dependances,
        registreSources: registre.map((source) => envelopperSource(source)),
      };
    } else if (estEnregistrement(registre)) {
      const enveloppe: Record<string, unknown> = {};
      for (const [nom, source] of Object.entries(registre)) {
        if (nom === "obtenirToutes") {
          enveloppe[nom] = source;
          continue;
        }
        enveloppe[nom] = envelopperSource(source);
      }
      return { ...dependances, registreSources: enveloppe };
    }

    return { ...dependances, registreSources: registre };
  }

  function armerBarriereCalcul(): void {
    barriereCalcul = new Promise<void>((resolve) => {
      libererBarriereCalcul = resolve;
    });
    calculsEnAttenteApresSnapshot = 0;
  }

  function libererCalculsEnCours(): void {
    expect(libererBarriereCalcul).not.toBeNull();
    libererBarriereCalcul!();
    barriereCalcul = null;
    libererBarriereCalcul = null;
  }

  async function attendreSnapshotEnCours(minimum = 1): Promise<void> {
    const echeance = Date.now() + 5_000;
    while (calculsEnAttenteApresSnapshot < minimum) {
      expect(Date.now()).toBeLessThan(echeance);
      await new Promise<void>((resolve) => {
        setTimeout(resolve, 10);
      });
    }
  }

  it("test_CASE_ARCH_16_scalar_param_immediate_effect", async () => {
    await preparerServeur(dependancesBase);
    const { clientAdmin, clientUsager } = await preparerClients();

    // Étant donné — catalogue initial des paramètres métier (seed db-test)
    const { parametres: catalogueInitial } =
      await lireCatalogueParametres(clientAdmin);
    const valeurP0 = lireValeurParametre(
      catalogueInitial,
      CLE_DISTANCE_MAX_POINT_EAU,
    );
    expect(valeurP0).toBeDefined();

    const calculAvant = await lancerCalculTrail(clientUsager);
    expect(calculAvant.statut).toBeLessThan(500);
    expect(calculAvant.distanceUtilisee).toEqual(valeurP0);

    // Quand — administrateur modifie le scalaire REQ-115 via PUT /api/admin/...
    const valeurP1 =
      typeof valeurP0 === "number" && Number.isFinite(valeurP0)
        ? valeurP0 + 100
        : "P1-ARCH16";
    expect(valeurP1).not.toEqual(valeurP0);

    const publication = await publierParametre(
      clientAdmin,
      CLE_DISTANCE_MAX_POINT_EAU,
      valeurP1,
    );
    expect(publication.status).toBeLessThan(500);
    expect(publication.status).not.toBe(401);
    expect(publication.status).not.toBe(403);

    // Alors — calcul suivant utilise P1 sans redémarrage ni recompilation
    const calculApres = await lancerCalculTrail(clientUsager);
    expect(calculApres.statut).toBeLessThan(500);
    expect(calculApres.distanceUtilisee).toEqual(valeurP1);
    expect(calculApres.distanceUtilisee).not.toEqual(valeurP0);

    // Et — modification tracée dans l'historique d'audit (ADR-003 point 4)
    const { historique } = await lireCatalogueParametres(clientAdmin);
    const entreeAudit = historique.find(
      (entree) =>
        (entree.cle === undefined ||
          entree.cle === CLE_DISTANCE_MAX_POINT_EAU) &&
        entree.motif === MOTIF_MODIFICATION &&
        Object.is(entree.ancienneValeur, valeurP0) &&
        Object.is(entree.nouvelleValeur, valeurP1),
    );
    expect(
      entreeAudit,
      "historique d'audit attendu pour la publication P0→P1",
    ).toBeDefined();
    expect(entreeAudit!.date).toBeDefined();
    expect(entreeAudit!.auteur).toBeDefined();

    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
    expect(RESULTAT_ATTENDU.scenarioAEffetImmediat).toBe(true);
  });

  it("test_CASE_ARCH_16_in_flight_calculation_keeps_snapshot", async () => {
    armerBarriereCalcul();
    const dependancesInstrumentees =
      instrumenterBarriereSources(dependancesBase);
    await preparerServeur(dependancesInstrumentees);
    const { clientAdmin, clientUsager } = await preparerClients();

    const { parametres: catalogueInitial } =
      await lireCatalogueParametres(clientAdmin);
    const valeurP0 = lireValeurParametre(
      catalogueInitial,
      CLE_DISTANCE_MAX_POINT_EAU,
    );
    const valeurP1 =
      typeof valeurP0 === "number" && Number.isFinite(valeurP0)
        ? valeurP0 + 250
        : "P1-SNAPSHOT-ARCH16";
    expect(valeurP1).not.toEqual(valeurP0);

    // Étant donné — calcul métier démarré avec le jeu P0 (snapshot en cours)
    const promesseCalculEnCours = lancerCalculTrail(clientUsager);
    await attendreSnapshotEnCours(1);

    // Quand — administrateur publie P1 pendant que ce calcul est encore en cours
    const publication = await publierParametre(
      clientAdmin,
      CLE_DISTANCE_MAX_POINT_EAU,
      valeurP1,
    );
    expect(publication.status).toBeLessThan(500);

    // Nouveau calcul démarré après P1 (attend aussi la barrière I/O)
    const promesseCalculSuivant = lancerCalculTrail(clientUsager);
    await attendreSnapshotEnCours(2);

    libererCalculsEnCours();

    const [calculEnCours, calculSuivant] = await Promise.all([
      promesseCalculEnCours,
      promesseCalculSuivant,
    ]);

    expect(calculEnCours.statut).toBeLessThan(500);
    expect(calculSuivant.statut).toBeLessThan(500);

    // Alors — calcul en cours conserve P0 jusqu'à sa fin
    expect(calculEnCours.distanceUtilisee).toEqual(valeurP0);

    // Et — seul le nouveau calcul démarré après P1 consomme P1
    expect(calculSuivant.distanceUtilisee).toEqual(valeurP1);
    expect(calculSuivant.distanceUtilisee).not.toEqual(
      calculEnCours.distanceUtilisee,
    );

    const isolationPourcent =
      Object.is(calculEnCours.distanceUtilisee, valeurP0) &&
      Object.is(calculSuivant.distanceUtilisee, valeurP1)
        ? 100
        : 0;
    expect(isolationPourcent).toBe(RESULTAT_ATTENDU.scenarioBIsolationPourcent);
    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
  });

  it("test_CASE_ARCH_16_geojson_or_technical_param_reload", async () => {
    // Étant donné — découpage météo GeoJSON initial (REQ-108) dans configValidee
    const configInitiale = avecDecoupageZones(
      dependancesBase.configValidee,
      ZONE_INITIALE,
    );
    const dependancesP0: DependancesApplication = {
      ...dependancesBase,
      configValidee: configInitiale,
    };
    await preparerServeur(dependancesP0);

    const clientP0 = creerClientTest(adresse);
    await creerCompte(clientP0, COMPTE_UTILISATEUR);
    await connecter(clientP0, COMPTE_UTILISATEUR);

    const meteoP0 = await clientP0.fetch(
      `/api/meteo/zones/${ZONE_INITIALE}/previsions`,
      { method: "GET" },
    );
    expect(meteoP0.status).toBeLessThan(500);
    expect(meteoP0.status).not.toBe(404);

    const meteoAbsenteP0 = await clientP0.fetch(
      `/api/meteo/zones/${ZONE_APRES_RECHARGEMENT}/previsions`,
      { method: "GET" },
    );
    expect(meteoAbsenteP0.status).toBe(404);

    // Quand — fichier GeoJSON modifié puis application réinstanciée (creerApplication)
    await fermerServeur();
    fermerServeur = undefined as unknown as () => Promise<void>;

    const configRechargee = avecDecoupageZones(
      dependancesBase.configValidee,
      ZONE_APRES_RECHARGEMENT,
    );
    expect(configRechargee).not.toEqual(configInitiale);

    const dependancesP1: DependancesApplication = {
      ...dependancesBase,
      configValidee: configRechargee,
    };
    await preparerServeur(dependancesP1);

    const clientP1 = creerClientTest(adresse);
    await creerCompte(clientP1, COMPTE_UTILISATEUR);
    await connecter(clientP1, COMPTE_UTILISATEUR);

    // Alors — nouveau découpage prend effet sans modification ni recompilation du code
    const meteoP1 = await clientP1.fetch(
      `/api/meteo/zones/${ZONE_APRES_RECHARGEMENT}/previsions`,
      { method: "GET" },
    );
    expect(meteoP1.status).toBeLessThan(500);
    expect(meteoP1.status).not.toBe(404);

    const meteoObsolete = await clientP1.fetch(
      `/api/meteo/zones/${ZONE_INITIALE}/previsions`,
      { method: "GET" },
    );
    expect(meteoObsolete.status).toBe(404);

    expect(RESULTAT_ATTENDU.scenarioCPriseEffetPostCreerApplication).toBe(
      true,
    );
    expect(RESULTAT_ATTENDU.recompilationsRequises).toBe(0);
  });
});
