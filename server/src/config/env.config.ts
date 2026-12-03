/**
 * [SRV-CFG-001] Schéma Zod des variables d'environnement techniques
 * (`SPEC-ARCH-05`, `SPEC-ARCH-11`, `ADR-003`, `ADR-004`, `ADR-005`,
 * `ADR-009`, `ADR-012`) : connexion à la base, port, serveur SMTP, IA locale,
 * clé Météo-France, chemins des fichiers de données, origine de
 * l'application, secret de session, cookie sécurisé, niveau de journalisation
 * et plafonds de quota des sources.
 *
 * Ce module ne lit pas l'environnement : il décrit seulement ce qui est
 * attendu. Les valeurs brutes sont lues par `libs/env/` puis confrontées à ce
 * schéma par le service de configuration, qui refuse de démarrer avec le motif
 * (nom de la variable) en cas d'erreur (`SPEC-ARCH-05` AC-2).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import type {
  CheminsDonnees,
  ReglagesTechniques,
} from "../types/app-config.types.js";
import type { NiveauJournal } from "../types/logger.types.js";

import {
  entier,
  indicateur,
  margeFacultative,
  plafondFacultatif,
  texteFacultatif,
  texteRequis,
  urlRequise,
} from "./env-fields.config.js";

/** Environnements d'exécution reconnus. */
export const ENVIRONNEMENTS_EXECUTION = [
  "development",
  "production",
  "test",
] as const;

/** Niveaux de journalisation admis, dont `silent` (aucune écriture). */
export const NIVEAUX_JOURNAL_ENV = [
  "fatal",
  "error",
  "warn",
  "info",
  "debug",
  "trace",
  "silent",
] as const;

/** Chemins par défaut des fichiers de données, relatifs au dossier de lancement. */
export const CHEMINS_DONNEES_DEFAUT: CheminsDonnees = {
  decoupageMeteo: "server/data/weather-zones.geojson",
  tablesRegles: "server/data/regles",
  schemaXsdGpx: "server/assets/gpx/gpx-1.1.xsd",
  rapports: "reports",
};

/** Longueur minimale du secret de signature du cookie de session (`ADR-004`). */
export const LONGUEUR_MIN_SECRET_SESSION = 16;

/** Délai d'attente par défaut de l'IA locale, en millisecondes (`ADR-009`). */
export const DELAI_ATTENTE_IA_DEFAUT_MS = 4000;

/** Niveau de journalisation : niveau du journaliseur ou `silent`. */
export type NiveauJournalEnv = NiveauJournal | "silent";

/** Réglages techniques validés, `silent` admis pour le niveau de journal. */
export type ReglagesTechniquesEnv = Omit<
  ReglagesTechniques,
  "niveauJournal"
> & {
  /** Niveau minimal de journalisation, `silent` pour n'écrire aucun journal. */
  readonly niveauJournal: NiveauJournalEnv;
};

/** Plafonds de quota surchargés par l'environnement (`ADR-005` point 5). */
export interface ReglagesQuotasEnv {
  /** Marge de sécurité sous le quota publié (0 à 0,9), `null` : défaut du catalogue. */
  readonly margeSecurite: number | null;
  /** Plafonds quotidiens imposés par source (clé de quota), absents : calculés. */
  readonly plafondsJour: Readonly<Record<string, number>>;
}

/** Configuration issue de l'environnement, prête à être figée. */
export interface ConfigurationEnvironnement {
  /** Réglages techniques. */
  readonly reglages: ReglagesTechniquesEnv;
  /** Surcharges des plafonds de quota. */
  readonly quotas: ReglagesQuotasEnv;
}

/**
 * Variables de plafond quotidien par source et clé de quota correspondante
 * (`ADR-005` point 9 : `quotas.<source>.plafond_jour`).
 */
export const VARIABLES_PLAFOND_QUOTA = {
  QUOTA_OPEN_METEO_FORECAST_JOUR: "openMeteoForecast",
  QUOTA_OPEN_METEO_MARINE_JOUR: "openMeteoMarine",
  QUOTA_METEO_FRANCE_VIGILANCE_JOUR: "meteoFranceVigilance",
} as const;

/** Variables brutes attendues, avant mise en forme. */
const schemaVariablesBrutes = z.object({
  NODE_ENV: z
    .enum(ENVIRONNEMENTS_EXECUTION, {
      errorMap: () => ({
        message: `Variable d'environnement NODE_ENV : ${ENVIRONNEMENTS_EXECUTION.join(", ")} attendu.`,
      }),
    })
    .default("development"),
  DATABASE_URL: urlRequise("DATABASE_URL"),
  PORT: entier("PORT", { min: 1, max: 65535, defaut: "3000" }),
  APP_ORIGIN: texteFacultatif("APP_ORIGIN"),
  APP_BASE_URL: texteFacultatif("APP_BASE_URL"),
  SESSION_SECRET: texteRequis("SESSION_SECRET").min(
    LONGUEUR_MIN_SECRET_SESSION,
    {
      message: `Variable d'environnement SESSION_SECRET : au moins ${LONGUEUR_MIN_SECRET_SESSION} caractères attendus.`,
    },
  ),
  COOKIE_SECURE: indicateur("COOKIE_SECURE", "false"),
  LOG_LEVEL: z
    .enum(NIVEAUX_JOURNAL_ENV, {
      errorMap: () => ({
        message: `Variable d'environnement LOG_LEVEL : ${NIVEAUX_JOURNAL_ENV.join(", ")} attendu.`,
      }),
    })
    .default("info"),
  SMTP_HOST: texteRequis("SMTP_HOST"),
  SMTP_PORT: entier("SMTP_PORT", { min: 1, max: 65535 }),
  SMTP_FROM: texteFacultatif("SMTP_FROM"),
  IA_ACTIVE: indicateur("IA_ACTIVE", "false"),
  IA_DELAI_ATTENTE: entier("IA_DELAI_ATTENTE", {
    min: 1,
    max: 120_000,
    defaut: String(DELAI_ATTENTE_IA_DEFAUT_MS),
  }),
  OLLAMA_BASE_URL: urlRequise("OLLAMA_BASE_URL"),
  OLLAMA_MODEL: texteFacultatif("OLLAMA_MODEL"),
  METEO_FRANCE_API_KEY: texteFacultatif("METEO_FRANCE_API_KEY"),
  WEATHER_ZONES_GEOJSON_PATH: texteFacultatif("WEATHER_ZONES_GEOJSON_PATH"),
  CHEMIN_DECOUPAGE_METEO: texteFacultatif("CHEMIN_DECOUPAGE_METEO"),
  RULE_TABLES_DIR: texteFacultatif("RULE_TABLES_DIR"),
  GPX_XSD_PATH: texteFacultatif("GPX_XSD_PATH"),
  REPORTS_DIR: texteFacultatif("REPORTS_DIR"),
  QUOTA_MARGE_SECURITE: margeFacultative("QUOTA_MARGE_SECURITE"),
  QUOTA_OPEN_METEO_FORECAST_JOUR: plafondFacultatif(
    "QUOTA_OPEN_METEO_FORECAST_JOUR",
  ),
  QUOTA_OPEN_METEO_MARINE_JOUR: plafondFacultatif(
    "QUOTA_OPEN_METEO_MARINE_JOUR",
  ),
  QUOTA_METEO_FRANCE_VIGILANCE_JOUR: plafondFacultatif(
    "QUOTA_METEO_FRANCE_VIGILANCE_JOUR",
  ),
});

/** Variables brutes validées. */
type VariablesValidees = z.infer<typeof schemaVariablesBrutes>;

/**
 * Regroupe les plafonds de quota renseignés par clé de quota.
 *
 * @param variables - Variables validées.
 * @returns Les plafonds quotidiens renseignés.
 */
function plafondsRenseignes(
  variables: VariablesValidees,
): Readonly<Record<string, number>> {
  const plafonds: Record<string, number> = {};
  for (const [variable, cle] of Object.entries(VARIABLES_PLAFOND_QUOTA)) {
    const valeur = variables[variable as keyof typeof VARIABLES_PLAFOND_QUOTA];
    if (valeur !== null) {
      plafonds[cle] = valeur;
    }
  }
  return Object.freeze(plafonds);
}

/**
 * Met en forme les variables validées en réglages techniques.
 *
 * @param v - Variables validées (origine déjà contrôlée).
 * @param origine - Origine de l'application retenue.
 * @returns La configuration issue de l'environnement.
 */
function mettreEnForme(
  v: VariablesValidees,
  origine: string,
): ConfigurationEnvironnement {
  return {
    reglages: {
      environnement: v.NODE_ENV,
      urlBaseDeDonnees: v.DATABASE_URL,
      port: v.PORT,
      origineApplication: origine,
      secretSession: v.SESSION_SECRET,
      isCookieSecurise: v.COOKIE_SECURE,
      niveauJournal: v.LOG_LEVEL,
      smtp: {
        hote: v.SMTP_HOST,
        port: v.SMTP_PORT,
        expediteur: v.SMTP_FROM ?? `no-reply@${v.SMTP_HOST}`,
      },
      ia: {
        isActive: v.IA_ACTIVE,
        urlBase: v.OLLAMA_BASE_URL,
        modele: v.OLLAMA_MODEL ?? "",
        delaiAttenteMs: v.IA_DELAI_ATTENTE,
      },
      cleApiMeteoFrance: v.METEO_FRANCE_API_KEY,
      chemins: {
        decoupageMeteo:
          v.WEATHER_ZONES_GEOJSON_PATH ??
          v.CHEMIN_DECOUPAGE_METEO ??
          CHEMINS_DONNEES_DEFAUT.decoupageMeteo,
        tablesRegles: v.RULE_TABLES_DIR ?? CHEMINS_DONNEES_DEFAUT.tablesRegles,
        schemaXsdGpx: v.GPX_XSD_PATH ?? CHEMINS_DONNEES_DEFAUT.schemaXsdGpx,
        rapports: v.REPORTS_DIR ?? CHEMINS_DONNEES_DEFAUT.rapports,
      },
    },
    quotas: {
      margeSecurite: v.QUOTA_MARGE_SECURITE,
      plafondsJour: plafondsRenseignes(v),
    },
  };
}

/**
 * Schéma de l'environnement technique : valide les variables brutes
 * (`APP_ORIGIN`, à défaut `APP_BASE_URL`, est obligatoire et doit être une
 * origine `http(s)`) et produit la configuration issue de l'environnement.
 * Chaque motif d'erreur nomme la variable en cause.
 */
export const schemaEnvironnement = schemaVariablesBrutes.transform(
  (variables, contexte): ConfigurationEnvironnement => {
    const origine = variables.APP_ORIGIN ?? variables.APP_BASE_URL;
    if (
      origine === null ||
      !/^https?:\/\/[^/\s]+$/u.test(origine.replace(/\/$/u, ""))
    ) {
      contexte.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["APP_ORIGIN"],
        message:
          "Variable d'environnement APP_ORIGIN manquante ou invalide : origine http(s) attendue (ex. http://localhost:8080).",
      });
      return z.NEVER;
    }
    return mettreEnForme(variables, origine.replace(/\/$/u, ""));
  },
);
