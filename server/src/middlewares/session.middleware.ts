/**
 * [SRV-MDW-001] Middleware de session `express-session` (`SPEC-AUTH-02`,
 * `ADR-004`) : cookie `HttpOnly`, `SameSite=Lax`, prolongation glissante
 * (`rolling`), durée d'inactivité paramétrée et magasin PostgreSQL injecté.
 * Aucune session n'est créée pour les requêtes anonymes sans écriture
 * (`saveUninitialized: false`).
 *
 * @packageDocumentation
 */
import type { RequestHandler } from "express";
import session from "express-session";

/** Nom par défaut du cookie de session. */
const NOM_COOKIE_DEFAUT = "connect.sid";

/** Options injectées pour configurer le middleware de session. */
export interface OptionsMiddlewareSession {
  /** Secret de signature du cookie de session. */
  readonly secret: string;
  /** Magasin de persistance des sessions (ex. PostgreSQL). */
  readonly magasin: session.Store;
  /** Indique si le cookie doit porter l'attribut `Secure` (HTTPS). */
  readonly isCookieSecurise: boolean;
  /** Durée d'inactivité maximale de la session, en millisecondes. */
  readonly dureeInactiviteMs: number;
  /** Nom du cookie de session (par défaut `connect.sid`). */
  readonly nomCookie?: string;
}

/**
 * Crée le middleware de session `express-session` configuré selon `ADR-004`.
 *
 * @param options - Secret, magasin injecté et réglages du cookie.
 * @returns Le gestionnaire Express de session.
 * @throws {Error} Si le secret de session est vide.
 * @throws {RangeError} Si la durée d'inactivité n'est pas strictement positive.
 */
export function creerMiddlewareSession(
  options: OptionsMiddlewareSession,
): RequestHandler {
  if (options.secret.trim().length === 0) {
    throw new Error("Le secret de session ne peut pas être vide.");
  }
  if (
    !Number.isFinite(options.dureeInactiviteMs) ||
    options.dureeInactiviteMs <= 0
  ) {
    throw new RangeError(
      "La durée d'inactivité de la session doit être strictement positive.",
    );
  }

  return session({
    name: options.nomCookie ?? NOM_COOKIE_DEFAUT,
    secret: options.secret,
    store: options.magasin,
    resave: false,
    saveUninitialized: false,
    rolling: true,
    cookie: {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      secure: options.isCookieSecurise,
      maxAge: Math.round(options.dureeInactiviteMs),
    },
  });
}
