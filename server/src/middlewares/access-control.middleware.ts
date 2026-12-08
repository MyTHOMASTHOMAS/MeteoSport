/**
 * [SRV-MDW-003] Contrôle d'accès par niveau de route (`SPEC-AUTH-08`,
 * `SPEC-AUTH-10` AC-4 et AC-5, `SPEC-ADMIN-01`, `REQ-106`, `R-16`, `ADR-004`,
 * `ADR-006`). Émet `401` avec `Clear-Site-Data: "cache"` si la session est
 * absente sur une route protégée, et `403` si le rôle requis manque.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import {
  NIVEAU_ACCES_PUBLIC,
  ROLE_REQUIS_PAR_NIVEAU,
  type NiveauAcces,
} from "@meteosport/shared/constants/role.constants.js";

import {
  MESSAGE_INTERDIT,
  MESSAGE_NON_AUTHENTIFIE,
} from "../utils/app-error.utils.js";
import { lireContexteRequete } from "./current-account.middleware.js";

/** Nom par défaut du cookie de session `express-session`. */
const NOM_COOKIE_SESSION_DEFAUT = "connect.sid";

/** Valeur par défaut de l'en-tête `Clear-Site-Data` (`ADR-004`, `ADR-006`). */
const EN_TETE_CLEAR_SITE_DATA_DEFAUT = '"cache"';

/** Options facultatives du middleware de contrôle d'accès. */
export interface OptionsControleAcces {
  /** Valeur de l'en-tête `Clear-Site-Data` renvoyée sur un `401`. */
  readonly enTeteClearSiteData?: string;
  /** Nom du cookie de session à effacer lors d'un rejet `401`. */
  readonly nomCookieSession?: string;
}

/**
 * Crée le middleware appliquant le niveau d'accès déclaré sur une route.
 *
 * @param niveauAcces - Niveau d'accès requis par la route.
 * @param options - Options d'en-tête facultatives.
 * @returns Le gestionnaire Express de contrôle d'accès.
 */
export function creerMiddlewareControleAcces(
  niveauAcces: NiveauAcces,
  options?: OptionsControleAcces,
): RequestHandler {
  if (niveauAcces === NIVEAU_ACCES_PUBLIC) {
    return (_req: Request, _res: Response, next: NextFunction): void => {
      next();
    };
  }

  const roleRequis = ROLE_REQUIS_PAR_NIVEAU[niveauAcces];
  const clearSiteData =
    options?.enTeteClearSiteData ?? EN_TETE_CLEAR_SITE_DATA_DEFAUT;
  const nomCookieSession =
    options?.nomCookieSession ?? NOM_COOKIE_SESSION_DEFAUT;

  return (req: Request, res: Response, next: NextFunction): void => {
    const { compte } = lireContexteRequete(req);
    if (compte === null) {
      res.setHeader("Clear-Site-Data", clearSiteData);
      if (typeof res.clearCookie === "function") {
        res.clearCookie(nomCookieSession, { path: "/" });
      }
      res.status(401).json({ message: MESSAGE_NON_AUTHENTIFIE });
      return;
    }

    if (roleRequis !== null && !compte.roles.includes(roleRequis)) {
      res.status(403).json({ message: MESSAGE_INTERDIT });
      return;
    }

    next();
  };
}
