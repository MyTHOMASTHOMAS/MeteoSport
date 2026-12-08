/**
 * [SRV-CTL-008] Contrôleur du comparateur trail / pêche du jour même
 * (`SPEC-COMP-01..03`, `R-12`, `R-19`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import { schemaDemandeComparateur } from "@meteosport/shared/schemas/comparator.schema.js";

import type { ServiceComparateur } from "../services/comp/comparator.service.js";
import {
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur du comparateur (`SRV-CTL-008`). */
export interface DependancesControleurComparateur {
  /** Service de comparaison trail / pêche. */
  readonly serviceComparateur: Pick<ServiceComparateur, "comparer">;
}

/** Gestionnaires Express exposés par le contrôleur du comparateur. */
export interface ControleurComparateur {
  /** `POST /api/comparateur` — comparaison trail / pêche pour le créneau du jour. */
  readonly comparer: RequestHandler;
}

/**
 * Extrait l'identifiant du compte depuis la session si présent.
 *
 * @param req - Requête Express.
 * @returns Identifiant du compte ou `null`.
 */
function extraireCompteIdSession(req: Request): string | null {
  const sessionObjet: unknown = req.session;
  if (sessionObjet === null || typeof sessionObjet !== "object") {
    return null;
  }
  const valeur: unknown = Reflect.get(sessionObjet, "compteId");
  return typeof valeur === "string" && valeur.length > 0 ? valeur : null;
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
 * Crée le contrôleur du comparateur (`SRV-CTL-008`).
 *
 * @param dependances - Service comparateur injecté.
 * @returns Les gestionnaires Express du contrôleur comparateur.
 */
export function creerControleurComparateur(
  dependances: DependancesControleurComparateur,
): ControleurComparateur {
  const { serviceComparateur } = dependances;

  const comparer = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeComparateur.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(
        corps.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE,
      );
    }

    const compteId = extraireCompteIdSession(req);
    const resultat = await serviceComparateur.comparer(corps.data, {
      utilisateurId: compteId,
    });
    res.status(200).json(resultat);
  });

  return Object.freeze({
    comparer,
  });
}
