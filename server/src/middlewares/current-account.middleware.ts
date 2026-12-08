/**
 * [SRV-MDW-002] Relecture du compte et des rôles courants à chaque requête
 * (`SPEC-AUTH-10` AC-4 et AC-5, `ADR-004`, `ADR-006`). Une session dont le
 * compte n'existe plus est détruite puis la requête poursuit son exécution en
 * anonyme ; aucun statut `401` n'est émis ici.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import type { ServiceCompteSession } from "../services/auth/session-account.service.js";
import type { ContexteRequete } from "../types/http.types.js";
import type { Journaliseur } from "../types/logger.types.js";

/** Contexte anonyme figé utilisé lorsqu'aucune session valide n'est active. */
const CONTEXTE_ANONYME: ContexteRequete = Object.freeze({ compte: null });

/** Association requête -> contexte authentifié sans mutation de l'objet `Request`. */
const contextesParRequete = new WeakMap<Request, ContexteRequete>();

/** Dépendances injectées du middleware de relecture du compte courant. */
export interface DependancesMiddlewareCompteCourant {
  /** Service de relecture du compte et de ses rôles courants. */
  readonly serviceCompteSession: Pick<ServiceCompteSession, "relireCompte">;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/**
 * Lit le contexte authentifié associé à la requête HTTP courante.
 *
 * @param req - Requête Express.
 * @returns Le contexte contenant le compte courant ou `null` en anonyme.
 */
export function lireContexteRequete(req: Request): ContexteRequete {
  return contextesParRequete.get(req) ?? CONTEXTE_ANONYME;
}

/**
 * Extrait l'identifiant du compte depuis l'objet session sans hypothèse de type.
 *
 * @param req - Requête Express.
 * @returns L'identifiant du compte ou `null` s'il est absent ou invalide.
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
 * Détruit une session devenue invalide sans interrompre le flux de la requête.
 *
 * @param req - Requête Express portant la session invalide.
 * @param journaliseur - Journaliseur optionnel pour tracer un échec de purge.
 */
function detruireSessionInvalide(
  req: Request,
  journaliseur?: Journaliseur,
): Promise<void> {
  return new Promise((resolve) => {
    const sessionObjet: unknown = req.session;
    if (sessionObjet === null || typeof sessionObjet !== "object") {
      resolve();
      return;
    }
    const methodeDestroy: unknown = Reflect.get(sessionObjet, "destroy");
    if (typeof methodeDestroy !== "function") {
      resolve();
      return;
    }
    req.session.destroy((erreur: unknown) => {
      if (erreur !== undefined && erreur !== null) {
        journaliseur?.warn(
          {
            erreur:
              erreur instanceof Error
                ? erreur.message
                : typeof erreur === "string"
                  ? erreur
                  : "Erreur inconnue lors de la destruction de session.",
          },
          "Impossible de détruire une session invalide.",
        );
      }
      resolve();
    });
  });
}

/**
 * Crée le middleware de relecture du compte et de ses rôles à chaque requête.
 *
 * @param dependances - Service de relecture du compte de session et journaliseur.
 * @returns Le gestionnaire Express.
 */
export function creerMiddlewareCompteCourant(
  dependances: DependancesMiddlewareCompteCourant,
): RequestHandler {
  const { serviceCompteSession, journaliseur } = dependances;

  const traiterRequete = async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    const compteId = extraireCompteIdSession(req);
    if (compteId === null) {
      contextesParRequete.set(req, CONTEXTE_ANONYME);
      next();
      return;
    }

    const compte = await serviceCompteSession.relireCompte(compteId);
    if (compte === null) {
      await detruireSessionInvalide(req, journaliseur);
      contextesParRequete.set(req, CONTEXTE_ANONYME);
      next();
      return;
    }

    contextesParRequete.set(req, Object.freeze({ compte }));
    next();
  };

  return (req: Request, res: Response, next: NextFunction): void => {
    void traiterRequete(req, res, next).catch(next);
  };
}
