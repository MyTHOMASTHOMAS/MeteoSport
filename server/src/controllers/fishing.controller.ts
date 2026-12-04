/**
 * [SRV-CTL-007] Contrôleur des fonctionnalités pêche (`SPEC-PECHE-01..03`,
 * `ADR-005`, `ADR-008`) : recommandation des spots pour le créneau du jour
 * même et lecture de la page détaillée d'un spot.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import { schemaIdentifiantReferentiel } from "@meteosport/shared/schemas/common.schema.js";
import { schemaDemandeRecommandation } from "@meteosport/shared/schemas/fishing.schema.js";

import type { ServiceRecommandationPeche } from "../services/peche/fishing-recommendation.service.js";
import type { ServicePageSpot } from "../services/peche/spot-page.service.js";
import {
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur pêche (`SRV-CTL-007`). */
export interface DependancesControleurPeche {
  /** Service de recommandation des spots pour le jour même. */
  readonly serviceRecommandationPeche: Pick<
    ServiceRecommandationPeche,
    "recommander"
  >;
  /** Service de lecture de la page d'un spot. */
  readonly servicePageSpot: Pick<ServicePageSpot, "obtenirPageSpot">;
}

/** Gestionnaires Express exposés par le contrôleur pêche. */
export interface ControleurPeche {
  /** `POST /api/peche/recommandation` — classement et recommandation des spots. */
  readonly recommanderSpots: RequestHandler;
  /** `GET /api/spots/:id` — page détaillée d'un spot. */
  readonly lirePageSpot: RequestHandler;
}

/**
 * Enveloppe un gestionnaire asynchrone afin de transmettre tout rejet à `next`.
 *
 * @param gestionnaire - Fonction asynchrone Express.
 * @returns Un `RequestHandler` synchrone conforme à ESLint `no-misused-promises`.
 */
function envelopperAsync(
  gestionnaire: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    void gestionnaire(req, res).catch(next);
  };
}

/**
 * Crée le contrôleur pêche (`SRV-CTL-007`).
 *
 * @param dependances - Services de recommandation pêche et de page spot.
 * @returns Les gestionnaires Express du contrôleur pêche.
 */
export function creerControleurPeche(
  dependances: DependancesControleurPeche,
): ControleurPeche {
  const { serviceRecommandationPeche, servicePageSpot } = dependances;

  const recommanderSpots = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeRecommandation.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(
        corps.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE,
      );
    }

    const recommandation = await serviceRecommandationPeche.recommander(
      corps.data,
    );
    res.status(200).json(recommandation);
  });

  const lirePageSpot = envelopperAsync(async (req, res) => {
    const brut: unknown = Reflect.get(req.params, "id");
    const analyse = schemaIdentifiantReferentiel.safeParse(brut);
    if (!analyse.success) {
      throw new ErreurRequeteInvalide("L'identifiant du spot est invalide.");
    }

    const page = await servicePageSpot.obtenirPageSpot(analyse.data);
    res.status(200).json(page);
  });

  return Object.freeze({
    recommanderSpots,
    lirePageSpot,
  });
}
