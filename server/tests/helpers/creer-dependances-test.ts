/**
 * Dépendances de `creerApplication` pour les tests d'intégration
 * (`ADR-011` points 2, 6 et 13) : mêmes briques que la production
 * (`creerDependancesProduction`) sur la base `db-test`, avec horloge injectée,
 * sources externes simulées, courriel en mémoire, journal silencieux et IA
 * désactivée par défaut. Aucun appel réseau réel vers une API externe, sauf
 * demande explicite `adaptateursHttpReels` (réseau alors intercepté par le test).
 *
 * Synchrone : `accesBdd` est utilisable aussitôt ; le schéma et la graine du
 * test sont appliqués avant la première requête.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  calculerQuotasSources,
  schemaDecoupageMeteo,
  schemaEnvironnement,
  schemaTableBaremePeche,
  schemaTableComparateur,
  schemaTableEquipement,
  schemaTableRavitaillement,
  schemaTableTempsParcours,
  schemaTableVerdict,
  sourcesAppellees,
} from "../../src/config/index.js";
import { creerDependancesProduction } from "../../src/dependencies.js";
import type { DependancesApplication } from "../../src/app.js";
import { creerHorlogeSysteme } from "../../src/libs/clock/system-clock.lib.js";
import { creerAccesBdd } from "../../src/libs/db/pg-pool.lib.js";
import { creerParameterRepository } from "../../src/libs/db/parameter.repository.js";
import { creerJournaliseurStructure } from "../../src/libs/logging/structured-logger.lib.js";
import {
  creerServiceParametres,
  type ServiceParametres,
} from "../../src/services/config/parameters.service.js";
import { figerDecoupage } from "../../src/services/config/startup-config-zones.service.js";
import {
  creerServiceRegistreSources,
  type DescripteurCatalogueSource,
  type ServiceRegistreSources,
} from "../../src/services/meteo/source-registry.service.js";
import {
  creerServiceCollecteMeteo,
  type ServiceCollecteMeteo,
} from "../../src/services/meteo/weather-collection.service.js";
import type {
  AppConfig,
  QuotaSource,
  TablesRegles,
} from "../../src/types/app-config.types.js";
import type { Horloge } from "../../src/types/clock.types.js";
import type { AccesBdd } from "../../src/types/database.types.js";
import type { LecteurDonneesDemarrage } from "../../src/types/file-store.types.js";
import type {
  Journaliseur,
  NiveauJournal,
} from "../../src/types/logger.types.js";
import type { SourceExterne } from "../../src/types/weather-source.types.js";
import {
  assurerSchema,
  enregistrerGraine,
  type ExecuteurTest,
  RACINE_SERVEUR,
  semerBase,
  URL_BASE_TEST,
} from "./base-test.js";
import {
  creerTransportCourrielMemoire,
  type TransportCourrielMemoire,
} from "./transport-courriel-memoire.js";

/** Options acceptées par `creerDependancesTest`. */
export interface OptionsDependancesTest {
  /** Horloge pilotée (`ADR-011` point 6) ; horloge système sinon. */
  readonly horloge?: Horloge;
  /** Accès existant (relance d'application sur la même base). */
  readonly accesBdd?: ExecuteurTest;
  /**
   * Configuration validée imposée (relance avec réglages modifiés) : souvent
   * un clone retouché d'une configuration produite par ce module.
   */
  readonly configValidee?: AppConfig | Readonly<Record<string, unknown>>;
  /** Journaliseur imposé (capture mémoire). */
  readonly journaliseur?: Journaliseur;
  /** Niveau du journaliseur par défaut (`silent` sinon). */
  readonly niveauJournal?: NiveauJournal | "silent";
  /**
   * Sources externes simulées (doubles partiels de `SourceExterne`) : liste
   * dans l'ordre de collecte, dictionnaire par rôle, ou registre complet.
   */
  readonly registreSources?:
    | ServiceRegistreSources
    | readonly unknown[]
    | Readonly<Record<string, unknown>>;
  /** Métadonnées des sources (gratuité, couverture, cadence, quotas). */
  readonly catalogueSources?: Readonly<
    Record<
      string,
      Omit<DescripteurCatalogueSource, "typesDonnees"> & {
        readonly typesDonnees?: readonly string[];
      }
    >
  >;
  /** Ordre de collecte imposé (identifiants de sources). */
  readonly ordreCollecte?: readonly string[];
  /** Base vidée de données externes : assurée par `reinitialiserBaseTest`. */
  readonly cacheExterneVide?: boolean;
  /** Paramètres métier semés en base (clé → valeur). */
  readonly parametresMetier?: Readonly<Record<string, unknown>>;
  /** Tables de règles substituées à celles de `server/data/regles`. */
  readonly tablesRegles?: Readonly<Record<string, unknown>>;
  /** Lecteur de données (environnement + fichiers) simulé. */
  readonly lecteurDonnees?: LecteurDonneesDemarrage;
  /**
   * Découpage météo substitué à `server/data/weather-zones.geojson` (validé
   * par le même schéma que la production) : zones propres au scénario.
   */
  readonly decoupageMeteo?: unknown;
  /** Connecteurs HTTP réels de production (réseau intercepté par le test). */
  readonly adaptateursHttpReels?: boolean;
  /**
   * Avec `adaptateursHttpReels`, active aussi le connecteur des vigilances
   * Météo-France (clé d'API fictive) ; défaut : absent, comme sans clé.
   */
  readonly vigilancesMeteoFrance?: boolean;
  /** Active le client d'IA locale (désactivé par défaut). */
  readonly iaActive?: boolean;
  /** Plafonds de quota substitués. */
  readonly quotas?: Readonly<Record<string, QuotaSource>>;
  /** Durée d'inactivité de session (jours) semée en base. */
  readonly dureeInactiviteSessionJours?: number;
  /** Variante groupée de `dureeInactiviteSessionJours`. */
  readonly configSession?: { readonly dureeInactiviteJours?: number };
  /** Seuil d'échecs de connexion semé en base. */
  readonly seuilEchecsConnexion?: number;
  /** Durée de blocage (minutes) semée en base. */
  readonly dureeBlocageMinutes?: number;
  /** Variante groupée des réglages d'authentification. */
  readonly configAuth?: {
    readonly seuilEchecsConnexion?: number;
    readonly dureeBlocageMinutes?: number;
  };
}

/** Dépendances de test : celles de l'application et les points de pilotage. */
export type DependancesTest = DependancesApplication & {
  readonly transportCourriel: TransportCourrielMemoire;
  readonly serviceCollecte: ServiceCollecteMeteo;
  readonly declencherCollecte: () => Promise<void>;
  readonly serviceParametres: ServiceParametres;
  readonly serviceRegistre: ServiceRegistreSources;
  readonly parametresMetier: Readonly<Record<string, unknown>>;
  readonly lecteurDonnees: LecteurDonneesDemarrage | undefined;
  readonly fermer: () => Promise<void>;
};

const SECRET_SESSION_TEST = "secret-de-session-des-tests-meteosport";

/**
 * Lit et valide une table de règles JSON.
 *
 * @param fichier - Nom du fichier sous `server/data/regles`.
 * @param schema - Schéma Zod de la table.
 * @returns La table validée.
 */
function lireTable<T>(
  fichier: string,
  schema: { readonly parse: (v: unknown) => T },
): T {
  const brut: unknown = JSON.parse(
    fs.readFileSync(path.join(RACINE_SERVEUR, "data/regles", fichier), "utf8"),
  );
  return schema.parse(brut);
}

/**
 * Construit la configuration technique de test, synchrone, depuis les mêmes
 * schémas et fichiers que la production.
 *
 * @param options - Options du test.
 * @returns La configuration validée et figée.
 */
function construireConfigTest(options: OptionsDependancesTest): AppConfig {
  const env = schemaEnvironnement.parse({
    NODE_ENV: "test",
    APP_ORIGIN: "http://127.0.0.1:8080",
    DATABASE_URL: URL_BASE_TEST,
    SESSION_SECRET: SECRET_SESSION_TEST,
    COOKIE_SECURE: "false",
    LOG_LEVEL: "silent",
    SMTP_HOST: "localhost",
    SMTP_PORT: "1025",
    IA_ACTIVE: options.iaActive === true ? "true" : "false",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    // Clé fictive : active le connecteur des vigilances Météo-France (réseau
    // intercepté par le test, aucune requête réelle).
    ...(options.vigilancesMeteoFrance === true
      ? { METEO_FRANCE_API_KEY: "cle-test-meteo-france" }
      : {}),
    WEATHER_ZONES_GEOJSON_PATH: path.join(
      RACINE_SERVEUR,
      "data/weather-zones.geojson",
    ),
    RULE_TABLES_DIR: path.join(RACINE_SERVEUR, "data/regles"),
    GPX_XSD_PATH: path.join(RACINE_SERVEUR, "assets/gpx/gpx-1.1.xsd"),
    REPORTS_DIR: path.join(os.tmpdir(), "meteosport-rapports-test"),
  });
  const decoupage = schemaDecoupageMeteo.parse(
    options.decoupageMeteo ??
      (JSON.parse(
        fs.readFileSync(env.reglages.chemins.decoupageMeteo, "utf8"),
      ) as unknown),
  );
  const tablesRegles = {
    verdict: lireTable("verdict.json", schemaTableVerdict),
    equipement: lireTable("equipement.json", schemaTableEquipement),
    tempsParcours: lireTable("temps-parcours.json", schemaTableTempsParcours),
    ravitaillement: lireTable("ravitaillement.json", schemaTableRavitaillement),
    baremePeche: lireTable("bareme-peche.json", schemaTableBaremePeche),
    comparateur: lireTable("comparateur.json", schemaTableComparateur),
    ...options.tablesRegles,
  } as TablesRegles;
  const niveau = env.reglages.niveauJournal;
  return Object.freeze({
    reglages: Object.freeze({
      ...env.reglages,
      niveauJournal: niveau === "silent" ? "info" : niveau,
    }),
    quotas: options.quotas ?? calculerQuotasSources(env.quotas),
    decoupageMeteo: figerDecoupage(decoupage),
    tablesRegles,
  });
}

/**
 * Indique si l'option est un registre de sources complet.
 *
 * @param valeur - Option `registreSources`.
 * @returns `true` pour un `ServiceRegistreSources`.
 */
function estRegistre(valeur: unknown): valeur is ServiceRegistreSources {
  return (
    typeof valeur === "object" &&
    valeur !== null &&
    typeof (valeur as { readonly lister?: unknown }).lister === "function"
  );
}

/**
 * Liste les sources simulées depuis un tableau ou un dictionnaire par rôle.
 *
 * @param valeur - Option `registreSources`.
 * @returns Les doubles de sources, vus comme `SourceExterne`.
 */
function listerSourcesSimulees(
  valeur: OptionsDependancesTest["registreSources"],
): readonly SourceExterne[] {
  if (valeur === undefined || estRegistre(valeur)) {
    return [];
  }
  const liste = Array.isArray(valeur) ? valeur : Object.values(valeur);
  return liste as readonly SourceExterne[];
}

/**
 * Ordonne les sources selon `ordreCollecte` (les autres gardent leur rang).
 *
 * @param sources - Sources simulées.
 * @param ordre - Identifiants dans l'ordre voulu.
 * @returns Les sources ordonnées.
 */
function ordonnerSources(
  sources: readonly SourceExterne[],
  ordre: readonly string[] | undefined,
): readonly SourceExterne[] {
  if (ordre === undefined) {
    return sources;
  }
  const rang = (s: SourceExterne): number => {
    const i = ordre.indexOf(s.id);
    return i < 0 ? ordre.length : i;
  };
  return [...sources].sort((a, b) => rang(a) - rang(b));
}

/**
 * Paramètres semés en base : paramètres métier du test et réglages
 * d'authentification ou de session passés en options.
 *
 * @param options - Options du test.
 * @returns Clés et valeurs à semer.
 */
function parametresDeGraine(
  options: OptionsDependancesTest,
): Readonly<Record<string, unknown>> {
  const seuil =
    options.configAuth?.seuilEchecsConnexion ?? options.seuilEchecsConnexion;
  const blocage =
    options.configAuth?.dureeBlocageMinutes ?? options.dureeBlocageMinutes;
  const inactivite =
    options.configSession?.dureeInactiviteJours ??
    options.dureeInactiviteSessionJours;
  return {
    ...options.parametresMetier,
    ...(seuil === undefined ? {} : { "AUTH.seuil_echecs_connexion": seuil }),
    ...(blocage === undefined ? {} : { "AUTH.duree_blocage_min": blocage }),
    ...(inactivite === undefined
      ? {}
      : { "AUTH.duree_inactivite_session_j": inactivite }),
  };
}

/**
 * Enveloppe un accès pour appliquer schéma et graine avant la première requête.
 *
 * @param base - Accès PostgreSQL réel.
 * @param preparer - Préparation, exécutée une seule fois.
 * @returns L'accès enveloppé.
 */
function envelopperAcces(
  base: AccesBdd,
  preparer: () => Promise<void>,
): AccesBdd {
  let preparation: Promise<void> | null = null;
  const pret = (): Promise<void> => {
    preparation ??= preparer();
    return preparation;
  };
  return {
    query: async (texte, valeurs) => {
      await pret();
      return base.query(texte, valeurs);
    },
    transaction: async (travail) => {
      await pret();
      return base.transaction(travail);
    },
    fermer: () => base.fermer(),
  };
}

/** Zone rectangulaire d'un découpage de test : `[lonMin, latMin, lonMax, latMax]`. */
export interface ZoneRectangleTest {
  readonly identifiant: string;
  readonly nom?: string;
  readonly emprise: readonly [number, number, number, number];
}

/**
 * Découpage météo GeoJSON d'un test, fait de zones rectangulaires : les zones
 * collectées sont celles du découpage courant (`SPEC-METEO-01`), qui doivent
 * reprendre les emprises insérées en base par le test.
 *
 * @param zones - Zones du découpage.
 * @returns Le découpage, à passer en option `decoupageMeteo`.
 */
export function decoupageRectangles(
  zones: readonly ZoneRectangleTest[],
): unknown {
  return {
    type: "FeatureCollection",
    features: zones.map((z) => {
      const [lonMin, latMin, lonMax, latMax] = z.emprise;
      return {
        type: "Feature",
        properties: {
          identifiant: z.identifiant,
          nom: z.nom ?? z.identifiant,
          type: "secteur_altitude",
        },
        geometry: {
          type: "MultiPolygon",
          coordinates: [
            [
              [
                [lonMin, latMin],
                [lonMax, latMin],
                [lonMax, latMax],
                [lonMin, latMax],
                [lonMin, latMin],
              ],
            ],
          ],
        },
      };
    }),
  };
}

/**
 * Crée les dépendances de `creerApplication` pour un test d'intégration.
 *
 * @param options - Options du test.
 * @returns Dépendances de l'application et points de pilotage (non figées :
 *   un test peut substituer un port, par exemple le journaliseur).
 */
export function creerDependancesTest(
  options: OptionsDependancesTest = {},
): DependancesTest {
  const horloge = options.horloge ?? creerHorlogeSysteme();
  const configValidee =
    (options.configValidee as AppConfig | undefined) ??
    construireConfigTest(options);
  const journaliseur =
    options.journaliseur ??
    creerJournaliseurStructure({ niveau: options.niveauJournal ?? "silent" });

  const accesReel =
    (options.accesBdd as AccesBdd | undefined) ??
    creerAccesBdd({ urlConnexion: URL_BASE_TEST });
  const registreFourni = estRegistre(options.registreSources)
    ? options.registreSources
    : undefined;
  const sourcesSimulees = ordonnerSources(
    listerSourcesSimulees(options.registreSources),
    options.ordreCollecte,
  );
  const graine = {
    parametres: parametresDeGraine(options),
    sources: [
      ...new Set([
        ...Object.keys(options.catalogueSources ?? {}),
        ...sourcesSimulees.map((s) => s.id),
        // Adaptateurs réels : leurs codes doivent exister dans `source`
        // (clé étrangère de `compteur_appels`).
        ...(options.adaptateursHttpReels === true
          ? sourcesAppellees.map((s) => s.id)
          : []),
      ]),
    ],
  };
  const accesBdd = envelopperAcces(accesReel, async () => {
    await assurerSchema();
    await semerBase(accesReel, graine, false);
  });
  enregistrerGraine([accesBdd, accesReel], graine);

  const production = creerDependancesProduction(configValidee, {
    horloge,
    accesBdd,
    journaliseur,
  });
  const serviceRegistre =
    options.adaptateursHttpReels === true
      ? (production.registreSources as ServiceRegistreSources)
      : (registreFourni ??
        creerServiceRegistreSources({
          sources: sourcesSimulees,
          catalogueSources: options.catalogueSources as
            Readonly<Record<string, DescripteurCatalogueSource>> | undefined,
        }));

  const parametresMetier = Object.freeze({ ...options.parametresMetier });
  const serviceCollecte = creerServiceCollecteMeteo({
    horloge,
    accesBdd,
    registreSources: serviceRegistre,
    configValidee,
    journaliseur,
    parametres: parametresMetier,
  });
  const serviceParametres = creerServiceParametres({
    depotParametres: creerParameterRepository({ accesBdd }),
    horloge,
    journaliseur,
  });

  return {
    ...production,
    registreSources: serviceRegistre,
    transportCourriel: creerTransportCourrielMemoire(),
    clientIA: options.iaActive === true ? production.clientIA : null,
    accesBdd,
    serviceCollecte,
    declencherCollecte: async () => {
      await serviceCollecte.collecterMaintenant();
    },
    serviceParametres,
    serviceRegistre,
    parametresMetier,
    lecteurDonnees: options.lecteurDonnees,
    fermer: async () => {
      await production.magasinSessions.close();
      if (options.accesBdd === undefined) {
        await accesReel.fermer();
      }
    },
  };
}
