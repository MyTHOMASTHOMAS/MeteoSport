/**
 * [SRV-MDW-008] Réponse `404` JSON `{ message }` pour toute route `/api/*`
 * inconnue (`SPEC-ARCH-04`, `CASE-ARCH-15`).
 *
 * @packageDocumentation
 */
import type { Request, RequestHandler, Response } from "express";

import { MESSAGE_INTROUVABLE } from "../utils/app-error.utils.js";

/**
 * Crée le middleware terminal renvoyant `404` `{ message }` sur les routes API
 * non reconnues.
 *
 * @returns Le gestionnaire Express.
 */
export function creerMiddlewareIntrouvable(): RequestHandler {
  return (_req: Request, res: Response): void => {
    res.status(404).json({ message: MESSAGE_INTROUVABLE });
  };
}
