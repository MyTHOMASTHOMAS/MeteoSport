/**
 * [SRV-CTL-012] Contrôleur d'administration des paramètres métier
 * (`SPEC-ARCH-05`, `REQ-115`, `ADR-003` option C, point ouvert A-01) :
 * consultation du catalogue et de l'historique (`GET`), et modification
 * motivée d'un paramètre (`PUT`).
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import { schemaDemandeModificationParametre } from "@meteosport/shared/schemas/admin.schema.js";

import type { ServiceParametres } from "../services/config/parameters.service.js";
import {
  ErreurNonAuthentifie,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur d'administration des paramètres. */
export interface DependancesControleurAdminParametres {
  /** Service de lecture et de modification motivée des paramètres métier. */
  readonly serviceParametres: Pick<ServiceParametres, "lister" | "modifier">;
}

/** Gestionnaires Express exposés par le contrôleur des paramètres admin. */
export interface ControleurAdminParametres {
  /** `GET /api/admin/parametres` — liste les paramètres et leur historique. */
  readonly listerParametres: RequestHandler;
  /** `PUT /api/admin/parametres` — modifie un paramètre avec motif journalisé. */
  readonly modifierParametre: RequestHandler;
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
  if (sessionObjet !== null && typeof sessionObjet === "object") {
    const valeur: unknown = Reflect.get(sessionObjet, "compteId");
    if (typeof valeur === "string" && valeur.length > 0) {
      return valeur;
    }
  }
  throw new ErreurNonAuthentifie();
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
 * Crée le contrôleur `/api/admin/parametres` (`SRV-CTL-012`).
 *
 * @param dependances - Service de gestion des paramètres métier.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurAdminParametres(
  dependances: DependancesControleurAdminParametres,
): ControleurAdminParametres {
  const { serviceParametres } = dependances;

  const listerParametres = envelopperAsync(async (_req, res) => {
    const catalogue = await serviceParametres.lister();
    res.status(200).json(catalogue);
  });

  const modifierParametre = envelopperAsync(async (req, res) => {
    const auteurId = exigerCompteIdSession(req);
    const analyse = schemaDemandeModificationParametre.safeParse(
      req.body as unknown,
    );
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const { cle, valeur, motif } = analyse.data;
    const parametre = await serviceParametres.modifier(cle, valeur, {
      motif,
      auteurId,
    });
    res.status(200).json(parametre);
  });

  return Object.freeze({
    listerParametres,
    modifierParametre,
  });
}
