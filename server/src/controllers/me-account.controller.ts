/**
 * [SRV-CTL-003] Contrôleur `/api/moi` de l'export JSON des données
 * personnelles, de la suppression définitive du compte (avec `Clear-Site-Data`)
 * et du changement de mot de passe (`SPEC-AUTH-09..11`, `ADR-004`, `ADR-006`).
 * Le compte visé est toujours celui de la session, sans aucun identifiant de
 * compte dans la requête.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import type { ServiceSuppressionCompte } from "../services/auth/account-deletion.service.js";
import type { ServiceExportCompte } from "../services/auth/account-export.service.js";
import type { ServiceChangementMotDePasse } from "../services/auth/password-change.service.js";
import { ErreurNonAuthentifie } from "../utils/app-error.utils.js";

/** Nom par défaut du cookie de session `express-session`. */
const NOM_COOKIE_SESSION_DEFAUT = "connect.sid";

/** Valeur de l'en-tête `Clear-Site-Data` émise après suppression du compte. */
const EN_TETE_CLEAR_SITE_DATA = '"cache"';

/** Nom du fichier JSON proposé au téléchargement lors de l'export RGPD. */
const NOM_FICHIER_EXPORT = "meteosport-donnees-personnelles.json";

/** Dépendances injectées du contrôleur de gestion du compte personnel. */
export interface DependancesControleurCompteMoi {
  /** Service d'export JSON des données personnelles. */
  readonly serviceExportCompte: Pick<ServiceExportCompte, "exporterCompte">;
  /** Service de suppression définitive du compte. */
  readonly serviceSuppressionCompte: Pick<
    ServiceSuppressionCompte,
    "supprimerCompte"
  >;
  /** Service de changement du mot de passe en session. */
  readonly serviceChangementMotDePasse: Pick<
    ServiceChangementMotDePasse,
    "changerMotDePasse"
  >;
  /** Nom du cookie de session à effacer après suppression du compte. */
  readonly nomCookieSession?: string;
}

/** Gestionnaires Express exposés par le contrôleur de compte personnel. */
export interface ControleurCompteMoi {
  /** `GET /api/moi/export` — téléchargement JSON UTF-8 des données personnelles. */
  readonly exporterCompte: RequestHandler;
  /** `POST /api/moi/suppression` — suppression du compte avec mot de passe. */
  readonly supprimerCompte: RequestHandler;
  /** `PUT /api/moi/mot-de-passe` — changement du mot de passe en session. */
  readonly changerMotDePasse: RequestHandler;
}

/**
 * Extrait l'identifiant du compte depuis la session ou lève `401`.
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
 * Détruit la session locale après suppression du compte en base.
 *
 * @param req - Requête Express.
 */
function detruireSessionLocale(req: Request): Promise<void> {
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
    req.session.destroy(() => {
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
 * Crée le contrôleur `/api/moi` d'export, de suppression et de changement de
 * mot de passe.
 *
 * @param dependances - Services compte injectés et nom du cookie de session.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurCompteMoi(
  dependances: DependancesControleurCompteMoi,
): ControleurCompteMoi {
  const {
    serviceExportCompte,
    serviceSuppressionCompte,
    serviceChangementMotDePasse,
  } = dependances;
  const nomCookieSession =
    dependances.nomCookieSession ?? NOM_COOKIE_SESSION_DEFAUT;

  const exporterCompte = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const donnees = await serviceExportCompte.exporterCompte(compteId);
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${NOM_FICHIER_EXPORT}"`,
    );
    res.status(200).send(JSON.stringify(donnees, null, 2));
  });

  const supprimerCompte = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const reponse = await serviceSuppressionCompte.supprimerCompte(
      compteId,
      req.body as unknown,
    );
    await detruireSessionLocale(req);
    res.setHeader("Clear-Site-Data", EN_TETE_CLEAR_SITE_DATA);
    res.clearCookie(nomCookieSession, { path: "/" });
    res.status(200).json(reponse);
  });

  const changerMotDePasse = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const reponse = await serviceChangementMotDePasse.changerMotDePasse(
      compteId,
      req.body as unknown,
    );
    res.status(200).json(reponse);
  });

  return Object.freeze({
    exporterCompte,
    supprimerCompte,
    changerMotDePasse,
  });
}
