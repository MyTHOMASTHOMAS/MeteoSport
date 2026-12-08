/**
 * [WEB-SVC-001] Service de configuration frontend validée au démarrage
 * (`SPEC-ARCH-01`, `SPEC-ARCH-04`, `SPEC-ARCH-05`, `ADR-006`).
 * Réunit la lecture brute de `libs/env/` et la validation Zod de `config/env.config.ts`.
 *
 * @packageDocumentation
 */
import { type EnvWebValidee, schemaEnvWeb } from "../config/env.config.js";
import { lireEnvBrute } from "../libs/env/env-reader.lib.js";
import type { ConfigFondsCarte } from "../libs/map/leaflet-setup.lib.js";

/** Configuration frontend structurée et immuable injectée au démarrage. */
export interface ConfigWeb {
  /** Préfixe relatif des appels API (ex. `/api`). */
  readonly apiPrefixe: string;
  /** Délai maximal d'une requête HTTP en millisecondes. */
  readonly delaiMaxRequeteMs: number;
  /** Paramètres des fonds de carte Plan IGN v2 et OpenStreetMap. */
  readonly carte: ConfigFondsCarte;
}

let configCourante: ConfigWeb | null = null;

/**
 * Construit l'objet `ConfigWeb` immuable à partir de l'environnement validé.
 *
 * @param env - Variables d'environnement Vite validées par Zod.
 * @returns Configuration frontend structurée et figée.
 */
function construireConfigWeb(env: EnvWebValidee): ConfigWeb {
  return Object.freeze({
    apiPrefixe: env.VITE_API_PREFIXE,
    delaiMaxRequeteMs: env.VITE_HTTP_TIMEOUT_MS,
    carte: Object.freeze({
      ign: Object.freeze({
        url: env.VITE_IGN_TILES_URL,
        attribution: env.VITE_IGN_ATTRIBUTION,
      }),
      osm: Object.freeze({
        url: env.VITE_OSM_TILES_URL,
        attribution: env.VITE_OSM_ATTRIBUTION,
      }),
      zoomMax: env.VITE_CARTE_ZOOM_MAX,
    }),
  });
}

/**
 * Valide l'objet brut des variables d'environnement Vite contre `schemaEnvWeb`.
 *
 * @param brute - Dictionnaire brut lu par le connecteur `libs/env`.
 * @returns Configuration validée avec valeurs par défaut appliquées.
 * @throws {Error} Si une variable d'environnement Vite est invalide.
 */
function validerEnvWeb(
  brute: Readonly<Record<string, unknown>>,
): EnvWebValidee {
  const resultat = schemaEnvWeb.safeParse(brute);
  if (!resultat.success) {
    const details = resultat.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join(" ; ");
    throw new Error(`Configuration frontend invalide : ${details}`);
  }
  return Object.freeze(resultat.data);
}

/**
 * Charge et valide la configuration frontend au démarrage de l'application.
 *
 * @returns Configuration frontend figée.
 * @throws {Error} Si les variables d'environnement Vite sont invalides.
 */
export function chargerConfigWeb(): ConfigWeb {
  const envBrute = lireEnvBrute();
  const envValidee = validerEnvWeb(envBrute);
  configCourante = construireConfigWeb(envValidee);
  return configCourante;
}

/**
 * Retourne la configuration frontend validée (la charge à la demande si besoin).
 *
 * @returns Configuration frontend figée.
 */
export function obtenirConfigWeb(): ConfigWeb {
  if (configCourante === null) {
    return chargerConfigWeb();
  }
  return configCourante;
}
