/**
 * [SRV-CTL-010] Contrôleur d'administration du forçage de l'état des sentiers
 * (`SPEC-ADMIN-02`, `R-08`, `ADR-004`) : pose/correction (`PUT`) et levée
 * (`DELETE`) du forçage d'un sentier du référentiel interne.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from 'express';

import { schemaUuid } from '@meteosport/shared/schemas/common.schema.js';

import type { ServiceVueActivites } from '../services/admin/activity-overview.service.js';
import type { ServiceForcageSentier } from '../services/admin/trail-forcing.service.js';
import { ErreurNonAuthentifie, ErreurRequeteInvalide } from '../utils/app-error.utils.js';

/** Dépendances injectées du contrôleur de forçage des sentiers. */
export interface DependancesControleurAdminSentier {
  /** Service métier de forçage de l'état des sentiers. */
  readonly serviceForcageSentier: Pick<
    ServiceForcageSentier,
    'forcerEtatSentier' | 'retirerForcageSentier'
  >;
  /** Vue en lecture des sentiers, des spots et de l'historique. */
  readonly serviceVueActivites: ServiceVueActivites;
}

/** Gestionnaires Express exposés par le contrôleur de forçage des sentiers. */
export interface ControleurAdminSentier {
  /** `PUT /api/admin/sentiers/:id/forcage` — pose ou corrige un forçage. */
  readonly forcerEtatSentier: RequestHandler;
  /** `DELETE /api/admin/sentiers/:id/forcage` — lève le forçage en cours. */
  readonly retirerForcageSentier: RequestHandler;
  /** `GET /api/admin/activites` — sentiers et spots. */
  readonly listerActivites: RequestHandler;
  /** `GET /api/admin/sentiers/:id/forcage` — historique des forçages. */
  readonly lireHistoriqueForcages: RequestHandler;
}

/**
 * Extrait l'identifiant du compte administrateur depuis la session ou lève `401`.
 *
 * @param req - Requête Express.
 * @returns L'identifiant du compte authentifié.
 * @throws {ErreurNonAuthentifie} Si la session ne porte aucun identifiant.
 */
function exigerCompteIdSession(req: Request): string {
  const sessionObjet: unknown = req.session;
  if (sessionObjet !== null && typeof sessionObjet === 'object') {
    const valeur: unknown = Reflect.get(sessionObjet, 'compteId');
    if (typeof valeur === 'string' && valeur.length > 0) {
      return valeur;
    }
  }
  throw new ErreurNonAuthentifie();
}

/**
 * Valide le paramètre de chemin `:id` comme UUID de sentier.
 *
 * @param req - Requête Express.
 * @returns L'UUID validé du sentier.
 * @throws {ErreurRequeteInvalide} Si l'identifiant est absent ou mal formé (`400`).
 */
function extraireSentierId(req: Request): string {
  const brut: unknown = Reflect.get(req.params, 'id');
  const analyse = schemaUuid.safeParse(brut);
  if (!analyse.success) {
    throw new ErreurRequeteInvalide("L'identifiant du sentier est invalide.");
  }
  return analyse.data;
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
 * Crée le contrôleur `/api/admin/sentiers/:id/forcage` (`SRV-CTL-010`).
 *
 * @param dependances - Service de forçage de l'état des sentiers.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurAdminSentier(
  dependances: DependancesControleurAdminSentier,
): ControleurAdminSentier {
  const { serviceForcageSentier, serviceVueActivites } = dependances;

  const forcerEtatSentier = envelopperAsync(async (req, res) => {
    const auteurId = exigerCompteIdSession(req);
    const sentierId = extraireSentierId(req);
    const forcage = await serviceForcageSentier.forcerEtatSentier({
      sentierId,
      auteurId,
      demande: req.body as unknown,
    });
    res.status(200).json(forcage);
  });

  const retirerForcageSentier = envelopperAsync(async (req, res) => {
    const sentierId = extraireSentierId(req);
    const resultat = await serviceForcageSentier.retirerForcageSentier(sentierId);
    res.status(200).json(resultat);
  });

  const listerActivites = envelopperAsync(async (_req, res) => {
    res.status(200).json(await serviceVueActivites.lireActivites());
  });

  const lireHistoriqueForcages = envelopperAsync(async (req, res) => {
    res.status(200).json(await serviceVueActivites.lireHistorique(extraireSentierId(req)));
  });

  return Object.freeze({
    forcerEtatSentier,
    retirerForcageSentier,
    listerActivites,
    lireHistoriqueForcages,
  });
}
