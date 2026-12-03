/**
 * [SRV-CTL-002] Contrôleur `/api/moi` du profil facultatif, du classement des
 * sports favoris et du consentement (`SPEC-AUTH-05..07`, `SPEC-AUTH-08`,
 * `ADR-004`). Le compte visé est toujours celui de la session, sans aucun
 * identifiant de compte dans la requête.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import type { ServiceConsentement } from "../services/auth/consent.service.js";
import type { ServiceProfil } from "../services/auth/profile.service.js";
import { ErreurNonAuthentifie } from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur de profil personnel. */
export interface DependancesControleurProfilMoi {
  /** Service du profil facultatif et du classement des sports. */
  readonly serviceProfil: Pick<
    ServiceProfil,
    "lireProfil" | "modifierProfil" | "modifierClassementSports"
  >;
  /** Service de gestion du consentement. */
  readonly serviceConsentement: Pick<
    ServiceConsentement,
    "lireConsentement" | "accorderConsentement" | "retirerConsentement"
  >;
}

/** Gestionnaires Express exposés par le contrôleur de profil personnel. */
export interface ControleurProfilMoi {
  /** `GET /api/moi/profil` — lecture du profil facultatif et des défauts. */
  readonly lireProfil: RequestHandler;
  /** `PUT /api/moi/profil` — mise à jour des données de forme physique. */
  readonly modifierProfil: RequestHandler;
  /** `PUT /api/moi/classement` — modification du classement des sports favoris. */
  readonly modifierClassement: RequestHandler;
  /** `GET /api/moi/consentement` — lecture de l'état et de l'historique. */
  readonly lireConsentement: RequestHandler;
  /** `PUT /api/moi/consentement` — octroi explicite du consentement. */
  readonly accorderConsentement: RequestHandler;
  /** `DELETE /api/moi/consentement` — retrait du consentement et purge forme. */
  readonly retirerConsentement: RequestHandler;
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
 * Crée le contrôleur `/api/moi` de gestion du profil, du classement et du
 * consentement.
 *
 * @param dependances - Services profil et consentement injectés.
 * @returns Les gestionnaires Express du contrôleur.
 */
export function creerControleurProfilMoi(
  dependances: DependancesControleurProfilMoi,
): ControleurProfilMoi {
  const { serviceProfil, serviceConsentement } = dependances;

  const lireProfil = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const profil = await serviceProfil.lireProfil(compteId);
    res.status(200).json(profil);
  });

  const modifierProfil = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const profil = await serviceProfil.modifierProfil(
      compteId,
      req.body as unknown,
    );
    res.status(200).json(profil);
  });

  const modifierClassement = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const classementSports = await serviceProfil.modifierClassementSports(
      compteId,
      req.body as unknown,
    );
    res.status(200).json({ classementSports });
  });

  const lireConsentement = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const consentement = await serviceConsentement.lireConsentement(compteId);
    res.status(200).json(consentement);
  });

  const accorderConsentement = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const consentement = await serviceConsentement.accorderConsentement(
      compteId,
      req.body as unknown,
    );
    res.status(200).json(consentement);
  });

  const retirerConsentement = envelopperAsync(async (req, res) => {
    const compteId = exigerCompteIdSession(req);
    const consentement =
      await serviceConsentement.retirerConsentement(compteId);
    res.status(200).json(consentement);
  });

  return Object.freeze({
    lireProfil,
    modifierProfil,
    modifierClassement,
    lireConsentement,
    accorderConsentement,
    retirerConsentement,
  });
}
