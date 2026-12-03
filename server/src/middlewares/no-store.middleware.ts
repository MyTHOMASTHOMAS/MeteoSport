/**
 * [SRV-MDW-007] Pose l'en-tête `Cache-Control: no-store` sur les réponses
 * contenant des données personnelles (`SPEC-AUTH-02` AC-7, `ADR-004`,
 * `ADR-006`).
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

/** Valeur par défaut de l'en-tête `Cache-Control` pour les données personnelles. */
const CACHE_CONTROL_NO_STORE_DEFAUT = "no-store";

/** Options facultatives du middleware `no-store`. */
export interface OptionsNoStore {
  /** Valeur d'en-tête `Cache-Control` (par défaut `"no-store"`). */
  readonly valeurCacheControl?: string;
}

/**
 * Crée le middleware posant `Cache-Control: no-store` sur la réponse HTTP.
 *
 * @param options - Options d'en-tête facultatives.
 * @returns Le gestionnaire Express.
 */
export function creerMiddlewareNoStore(
  options?: OptionsNoStore,
): RequestHandler {
  const valeur = options?.valeurCacheControl ?? CACHE_CONTROL_NO_STORE_DEFAUT;

  return (_req: Request, res: Response, next: NextFunction): void => {
    res.setHeader("Cache-Control", valeur);
    next();
  };
}
