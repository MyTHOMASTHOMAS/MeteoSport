/**
 * [SRV-CTL-005] Contrôleur de la page d'un sentier (`SPEC-TRAIL-08`,
 * `ADR-002`) : valide l'identifiant du sentier et retourne sa fiche complète
 * (cotation, état daté, points d'eau indicatifs, alertes en cours).
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { schemaIdentifiantReferentiel } from '@meteosport/shared/schemas/common.schema.js';

import type { ServicePageSentier } from '../services/trail/trail-page.service.js';
import { ErreurRequeteInvalide } from '../utils/app-error.utils.js';

/** Dépendances injectées du contrôleur de la page d'un sentier (`SRV-CTL-005`). */
export interface DependancesControleurPageSentier {
  /** Service d'assemblage de la page d'un sentier. */
  readonly servicePageSentier: Pick<ServicePageSentier, 'obtenirPageSentier' | 'obtenirReperes'>;
}

/** Gestionnaires Express exposés par le contrôleur de la page d'un sentier. */
export interface ControleurPageSentier {
  /** `GET /api/sentiers/:id` — lecture de la fiche d'un sentier. */
  readonly lirePageSentier: RequestHandler;
  /** `GET /api/trail/reperes` — points connus et parcours pilotes. */
  readonly lireReperes: RequestHandler;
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
 * Crée le contrôleur de la page d'un sentier (`SRV-CTL-005`).
 *
 * @param dependances - Service de page d'un sentier injecté.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurPageSentier(
  dependances: DependancesControleurPageSentier,
): ControleurPageSentier {
  const { servicePageSentier } = dependances;

  const lirePageSentier = envelopperAsync(async (req, res) => {
    const brut: unknown = Reflect.get(req.params, 'id');
    const analyse = schemaIdentifiantReferentiel.safeParse(brut);
    if (!analyse.success) {
      throw new ErreurRequeteInvalide("L'identifiant du sentier est invalide.");
    }

    const page = await servicePageSentier.obtenirPageSentier(analyse.data);
    res.status(200).json(page);
  });

  const lireReperes = envelopperAsync(async (_req, res) => {
    res.status(200).json(await servicePageSentier.obtenirReperes());
  });

  return Object.freeze({
    lirePageSentier,
    lireReperes,
  });
}
