/**
 * [WEB-CFG-002] Constantes statiques du client HTTP unique
 * (`SPEC-ARCH-01`, `SPEC-ARCH-06`, `ADR-006`).
 *
 * @packageDocumentation
 */
import {
  API_AUTH_CONNEXION,
  API_AUTH_INSCRIPTION,
  API_AUTH_REINITIALISATION,
  API_AUTH_REINITIALISATION_CONFIRMATION,
  API_REGLAGES_AFFICHAGE,
  API_SANTE,
  API_SESSION,
  PREFIXE_API,
} from "@meteosport/shared/constants/api-paths.constants.js";

/** Préfixe relatif des routes API proxyfiées par Nginx ou Vite. */
export const PREFIXE_API_CLIENT = PREFIXE_API;

/** Délai maximal par défaut d'une requête HTTP vers l'API (en millisecondes). */
export const DELAI_MAX_REQUETE_MS = 15_000;

/** Codes HTTP traités comme « service indisponible » (`502` / `504` Nginx, `ADR-006`). */
export const STATUTS_SERVICE_INDISPONIBLE: readonly number[] = Object.freeze([
  502, 504,
]);

/** Chemin de la sonde légère de santé utilisée au démarrage et à la reprise réseau. */
export const CHEMIN_SONDE_SANTE = API_SANTE;

/**
 * Routes API dont une réponse `401` ne doit jamais déclencher de purge locale
 * ni de redirection (ex. échec d'identifiants sur `POST /api/auth/connexion`).
 */
export const ROUTES_API_SANS_PURGE_401: ReadonlySet<string> = new Set([
  API_AUTH_CONNEXION,
  API_AUTH_INSCRIPTION,
  API_AUTH_REINITIALISATION,
  API_AUTH_REINITIALISATION_CONFIRMATION,
  API_SANTE,
  API_SESSION,
  API_REGLAGES_AFFICHAGE,
]);
