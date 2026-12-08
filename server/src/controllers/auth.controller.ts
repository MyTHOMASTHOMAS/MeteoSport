/**
 * [SRV-CTL-001] Contrôleur d'état de session et d'authentification
 * (`SPEC-AUTH-01..04`, `ADR-004`, `ADR-006`) : lecture de la session courante
 * (sans jamais émettre `401`), inscription et connexion avec régénération de
 * session, déconnexion avec destruction de session et `Clear-Site-Data`,
 * demande et confirmation de réinitialisation du mot de passe.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import type { ServiceConnexion } from "../services/auth/login.service.js";
import type { ServiceReinitialisationMotDePasse } from "../services/auth/password-reset.service.js";
import type { ServiceInscription } from "../services/auth/registration.service.js";
import type { ServiceCompteSession } from "../services/auth/session-account.service.js";

/** Nom par défaut du cookie de session `express-session`. */
const NOM_COOKIE_SESSION_DEFAUT = "connect.sid";

/** Valeur de l'en-tête `Clear-Site-Data` émise à la déconnexion (`ADR-004`). */
const EN_TETE_CLEAR_SITE_DATA = '"cache"';

/** Message renvoyé après déconnexion réussie. */
const MESSAGE_DECONNEXION = "Vous êtes déconnecté.";

/** Dépendances injectées du contrôleur d'authentification. */
export interface DependancesControleurAuth {
  /** Service de relecture du compte de session. */
  readonly serviceCompteSession: Pick<
    ServiceCompteSession,
    "relireCompte" | "construireEtatSession"
  >;
  /** Service d'inscription. */
  readonly serviceInscription: Pick<ServiceInscription, "inscrire">;
  /** Service de connexion et de déconnexion. */
  readonly serviceConnexion: Pick<
    ServiceConnexion,
    "connecter" | "deconnecter"
  >;
  /** Service de réinitialisation du mot de passe. */
  readonly serviceReinitialisation: Pick<
    ServiceReinitialisationMotDePasse,
    "demanderReinitialisation" | "confirmerReinitialisation"
  >;
  /** Nom du cookie de session à effacer à la déconnexion. */
  readonly nomCookieSession?: string;
}

/** Gestionnaires Express exposés par le contrôleur d'authentification. */
export interface ControleurAuth {
  /** `GET /api/session` — état de connexion et rôles (`200` même anonyme). */
  readonly lireSession: RequestHandler;
  /** `POST /api/auth/inscription` — inscription et ouverture de session. */
  readonly inscrire: RequestHandler;
  /** `POST /api/auth/connexion` — connexion et régénération de session. */
  readonly connecter: RequestHandler;
  /** `POST /api/auth/deconnexion` — destruction de session et `Clear-Site-Data`. */
  readonly deconnecter: RequestHandler;
  /** `POST /api/auth/reinitialisation` — demande de lien de réinitialisation. */
  readonly demanderReinitialisation: RequestHandler;
  /** `POST /api/auth/reinitialisation/confirmation` — confirmation par jeton. */
  readonly confirmerReinitialisation: RequestHandler;
}

/**
 * Extrait l'identifiant du compte depuis l'objet session sans hypothèse de type.
 *
 * @param req - Requête Express.
 * @returns L'identifiant du compte ou `null` s'il est absent.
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
 * Enregistre la session courante après régénération éventuelle.
 *
 * @param req - Requête Express.
 * @param compteId - Identifiant du compte à attacher à la session.
 */
function enregistrerSession(req: Request, compteId: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const sessionCourante: unknown = req.session;
    if (sessionCourante === null || typeof sessionCourante !== "object") {
      reject(new Error("Session HTTP indisponible."));
      return;
    }

    Reflect.set(sessionCourante, "compteId", compteId);
    const methodeSave: unknown = Reflect.get(sessionCourante, "save");
    if (typeof methodeSave !== "function") {
      resolve();
      return;
    }

    req.session.save((erreur: unknown) => {
      if (erreur !== undefined && erreur !== null) {
        reject(
          erreur instanceof Error
            ? erreur
            : new Error("Échec d'enregistrement de la session."),
        );
        return;
      }
      resolve();
    });
  });
}

/**
 * Régénère la session HTTP pour prévenir la fixation de session (`ADR-004`),
 * puis y attache l'identifiant du compte authentifié.
 *
 * @param req - Requête Express.
 * @param compteId - Identifiant du compte authentifié.
 */
function regenererSessionAvecCompte(
  req: Request,
  compteId: string,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const sessionObjet: unknown = req.session;
    if (sessionObjet === null || typeof sessionObjet !== "object") {
      reject(new Error("Session HTTP indisponible."));
      return;
    }

    const methodeRegenerate: unknown = Reflect.get(sessionObjet, "regenerate");
    if (typeof methodeRegenerate !== "function") {
      void enregistrerSession(req, compteId).then(resolve, reject);
      return;
    }

    req.session.regenerate((erreur: unknown) => {
      if (erreur !== undefined && erreur !== null) {
        reject(
          erreur instanceof Error
            ? erreur
            : new Error("Échec de régénération de la session."),
        );
        return;
      }
      void enregistrerSession(req, compteId).then(resolve, reject);
    });
  });
}

/**
 * Détruit la session HTTP courante lors de la déconnexion.
 *
 * @param req - Requête Express.
 */
function detruireSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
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
        reject(
          erreur instanceof Error
            ? erreur
            : new Error("Échec de destruction de la session."),
        );
        return;
      }
      resolve();
    });
  });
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
 * Crée le contrôleur d'état de session et d'authentification.
 *
 * @param dependances - Services auth injectés et nom du cookie de session.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurAuth(
  dependances: DependancesControleurAuth,
): ControleurAuth {
  const {
    serviceCompteSession,
    serviceInscription,
    serviceConnexion,
    serviceReinitialisation,
  } = dependances;
  const nomCookieSession =
    dependances.nomCookieSession ?? NOM_COOKIE_SESSION_DEFAUT;

  const lireSession = envelopperAsync(async (req, res) => {
    const compteId = extraireCompteIdSession(req);
    const compte = await serviceCompteSession.relireCompte(compteId);
    const etat = serviceCompteSession.construireEtatSession(compte);
    res.status(200).json(etat);
  });

  const inscrire = envelopperAsync(async (req, res) => {
    const compte = await serviceInscription.inscrire(req.body as unknown);
    await regenererSessionAvecCompte(req, compte.id);
    res.status(200).json({
      connecte: true,
      identifiant: compte.identifiant,
      roles: compte.roles,
    });
  });

  const connecter = envelopperAsync(async (req, res) => {
    const compte = await serviceConnexion.connecter(req.body as unknown);
    await regenererSessionAvecCompte(req, compte.id);
    res.status(200).json({
      connecte: true,
      identifiant: compte.identifiant,
      roles: compte.roles,
    });
  });

  const deconnecter = envelopperAsync(async (req, res) => {
    const compteId = extraireCompteIdSession(req);
    serviceConnexion.deconnecter(compteId ?? undefined);
    await detruireSession(req);
    res.setHeader("Clear-Site-Data", EN_TETE_CLEAR_SITE_DATA);
    res.clearCookie(nomCookieSession, { path: "/" });
    res.status(200).json({ message: MESSAGE_DECONNEXION });
  });

  const demanderReinitialisation = envelopperAsync(async (req, res) => {
    const reponse = await serviceReinitialisation.demanderReinitialisation(
      req.body as unknown,
    );
    res.status(200).json(reponse);
  });

  const confirmerReinitialisation = envelopperAsync(async (req, res) => {
    const reponse = await serviceReinitialisation.confirmerReinitialisation(
      req.body as unknown,
    );
    res.status(200).json(reponse);
  });

  return Object.freeze({
    lireSession,
    inscrire,
    connecter,
    deconnecter,
    demanderReinitialisation,
    confirmerReinitialisation,
  });
}
