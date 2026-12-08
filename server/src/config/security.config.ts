/**
 * [SRV-CFG-007] Constantes de sécurité (`SPEC-AUTH-02`, `SPEC-AUTH-04`,
 * `REQ-114`, `ADR-004`) : paramètres Argon2id de départ, nom et options fixes
 * du cookie de session (`HttpOnly`, `SameSite=Lax`, `rolling`), taille des
 * jetons aléatoires et en-têtes `Clear-Site-Data` et `Cache-Control`.
 *
 * `maxAge` vient du paramètre de durée d'inactivité de la session et
 * `Secure` de l'indicateur `COOKIE_SECURE` de l'environnement : les deux sont
 * combinés aux options fixes par `construireOptionsCookieSession`.
 *
 * @packageDocumentation
 */

/**
 * Paramètres Argon2id de départ (recommandation OWASP : 19 Mio de mémoire,
 * 2 itérations, parallélisme 1).
 */
export const PARAMETRES_ARGON2ID = {
  /** Mémoire utilisée, en kibioctets. */
  memoryCost: 19_456,
  /** Nombre d'itérations. */
  timeCost: 2,
  /** Degré de parallélisme. */
  parallelism: 1,
} as const;

/** Nom du cookie de session (`express-session`). */
export const NOM_COOKIE_SESSION = "connect.sid";

/** Options fixes du cookie de session (`ADR-004`). */
export const OPTIONS_FIXES_COOKIE_SESSION = {
  /** Cookie illisible par le JavaScript de la page. */
  httpOnly: true,
  /** Protection CSRF de base, complétée par le contrôle de l'en-tête `Origin`. */
  sameSite: "lax",
  /** Cookie valable pour toute l'application. */
  path: "/",
} as const;

/** Session prolongée à chaque requête (option `rolling` d'`express-session`). */
export const isSessionGlissante = true;

/** Taille des jetons aléatoires (réinitialisation de mot de passe), en octets. */
export const TAILLE_JETON_OCTETS = 32;

/** En-tête de purge du cache navigateur, sans la directive `"storage"` (`ADR-004`, `ADR-006`). */
export const EN_TETE_CLEAR_SITE_DATA = '"cache"';

/** En-tête interdisant la conservation des réponses à données personnelles. */
export const EN_TETE_CACHE_CONTROL_NO_STORE = "no-store";

/** Nombre de millisecondes dans un jour. */
const MS_PAR_JOUR = 86_400_000;

/** Options complètes du cookie de session. */
export interface OptionsCookieSession {
  /** Cookie `HttpOnly`. */
  readonly httpOnly: true;
  /** Politique `SameSite`. */
  readonly sameSite: "lax";
  /** Chemin du cookie. */
  readonly path: "/";
  /** Cookie `Secure` (HTTPS). */
  readonly secure: boolean;
  /** Durée de vie glissante, en millisecondes. */
  readonly maxAge: number;
}

/**
 * Combine les options fixes du cookie de session avec l'indicateur `Secure`
 * de l'environnement et la durée d'inactivité paramétrée.
 *
 * @param isCookieSecurise - Cookie réservé à HTTPS.
 * @param dureeInactiviteJours - Durée d'inactivité de la session, en jours.
 * @returns Les options du cookie, figées.
 * @throws {RangeError} Si la durée d'inactivité n'est pas un nombre strictement positif.
 */
export function construireOptionsCookieSession(
  isCookieSecurise: boolean,
  dureeInactiviteJours: number,
): OptionsCookieSession {
  if (!Number.isFinite(dureeInactiviteJours) || dureeInactiviteJours <= 0) {
    throw new RangeError(
      "Durée d'inactivité de la session invalide : nombre de jours strictement positif attendu.",
    );
  }
  return Object.freeze({
    ...OPTIONS_FIXES_COOKIE_SESSION,
    secure: isCookieSecurise,
    maxAge: Math.round(dureeInactiviteJours * MS_PAR_JOUR),
  });
}
