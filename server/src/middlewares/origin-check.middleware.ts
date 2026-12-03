/**
 * [SRV-MDW-004] Protection CSRF par vérification de l'en-tête `Origin`
 * (`SPEC-AUTH-02`, `ADR-004`) : refuse toute requête modifiant des données dont
 * l'en-tête `Origin` est présent et diffère de l'origine de l'application.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import { MESSAGE_INTERDIT } from "../utils/app-error.utils.js";

/** Méthodes HTTP considérées comme sûres (sans mutation d'état). */
const METHODES_SURES = new Set(["GET", "HEAD", "OPTIONS"]);

/** Options du middleware de vérification d'origine. */
export interface OptionsVerificationOrigine {
  /** Origine autorisée de l'application (ex. `https://app.exemple.re`). */
  readonly origineApplication: string;
}

/**
 * Normalise une URL d'origine vers sa forme canonique `scheme://host[:port]`.
 *
 * @param valeur - Chaîne d'origine brute.
 * @returns L'origine normalisée, ou `null` si l'URL est invalide.
 */
function normaliserOrigine(valeur: string): string | null {
  try {
    const url = new URL(valeur);
    return url.origin === "null" ? null : url.origin;
  } catch {
    return null;
  }
}

/**
 * Crée le middleware vérifiant l'en-tête `Origin` sur les requêtes mutantes.
 *
 * @param options - Configuration portant l'origine de l'application.
 * @returns Le gestionnaire Express.
 * @throws {Error} Si l'origine configurée de l'application est invalide.
 */
export function creerMiddlewareVerificationOrigine(
  options: OptionsVerificationOrigine,
): RequestHandler {
  const origineAttendue = normaliserOrigine(options.origineApplication);
  if (origineAttendue === null) {
    throw new Error("Origine de l'application invalide.");
  }

  return (req: Request, res: Response, next: NextFunction): void => {
    if (METHODES_SURES.has(req.method.toUpperCase())) {
      next();
      return;
    }

    const origineEntete = req.get("origin");
    if (origineEntete === undefined) {
      next();
      return;
    }

    const origineRecue = normaliserOrigine(origineEntete);
    if (origineRecue !== origineAttendue) {
      res.status(403).json({ message: MESSAGE_INTERDIT });
      return;
    }

    next();
  };
}
