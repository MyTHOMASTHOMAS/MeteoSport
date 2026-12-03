/**
 * [SRV-CTL-013] Contrôleur des réglages publics d'affichage (`SPEC-ARCH-06`,
 * `SPEC-METEO-01`, `ADR-005`, `ADR-006`) : expose les fonds de carte
 * configurés et les mentions des sources de données (`GET /api/reglages-affichage`).
 *
 * @packageDocumentation
 */
import type { Request, RequestHandler, Response } from "express";

import type { ServiceReglagesPublics } from "../services/config/public-settings.service.js";

/** Dépendances injectées du contrôleur de réglages publics. */
export interface DependancesControleurReglagesPublics {
  /** Service de lecture des réglages d'affichage non sensibles. */
  readonly serviceReglagesPublics: Pick<ServiceReglagesPublics, "lire">;
}

/** Gestionnaires Express exposés par le contrôleur de réglages publics. */
export interface ControleurReglagesPublics {
  /** `GET /api/reglages-affichage` — fonds de carte et mentions des sources. */
  readonly lireReglagesAffichage: RequestHandler;
}

/**
 * Crée le contrôleur `/api/reglages-affichage` (`SRV-CTL-013`).
 *
 * @param dependances - Service des réglages publics d'affichage.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurReglagesPublics(
  dependances: DependancesControleurReglagesPublics,
): ControleurReglagesPublics {
  const { serviceReglagesPublics } = dependances;

  const lireReglagesAffichage: RequestHandler = (
    _req: Request,
    res: Response,
  ): void => {
    const reglages = serviceReglagesPublics.lire();
    res.status(200).json(reglages);
  };

  return Object.freeze({
    lireReglagesAffichage,
  });
}
