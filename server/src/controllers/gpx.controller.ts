/**
 * [SRV-CTL-009] Contrôleur GPX (`SPEC-GPX-01`, `SPEC-GPX-02`, `ADR-010`) :
 * validation du tracé retenu (rangé en session, un seul à la fois) et
 * téléchargement du fichier `.gpx` du tracé de la session sans identifiant dans
 * l'URL. Retire le tracé de la session si la relecture au téléchargement annule
 * la validation.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";

import {
  ISSUE_VALIDATION_CONFIRMATION_REQUISE,
  ISSUE_VALIDATION_REFUSE,
  ISSUE_VALIDATION_VALIDE,
} from "@meteosport/shared/constants/trail.constants.js";
import { schemaDemandeValidationTrace } from "@meteosport/shared/schemas/gpx.schema.js";

import type { ServiceExportGpx } from "../services/gpx/gpx-export.service.js";
import type {
  ContexteValidationSession,
  DerniereRechercheSession,
  ServiceValidationTrace,
} from "../services/gpx/track-validation.service.js";
import type { TraceValideSession } from "../types/http.types.js";
import {
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";

/** Dépendances injectées du contrôleur GPX (`SRV-CTL-009`). */
export interface DependancesControleurGpx {
  /** Service de validation du tracé retenu. */
  readonly serviceValidationTrace: Pick<ServiceValidationTrace, "valider">;
  /** Service d'export et validation XSD du fichier GPX 1.1. */
  readonly serviceExportGpx: Pick<ServiceExportGpx, "exporter">;
}

/** Gestionnaires Express exposés par le contrôleur GPX. */
export interface ControleurGpx {
  /** `POST /api/gpx/validation` — validation du tracé affiché. */
  readonly validerTrace: RequestHandler;
  /** `GET /api/gpx/telechargement` — téléchargement du fichier `.gpx`. */
  readonly telechargerGpx: RequestHandler;
}

/**
 * Lit une propriété typée depuis l'objet session sans mutation ni hypothèse.
 *
 * @param req - Requête Express.
 * @param cle - Nom de la propriété de session.
 * @returns La valeur lue ou `null` si absente.
 */
function lireChampSession<T>(req: Request, cle: string): T | null {
  const sessionObjet: unknown = req.session;
  if (sessionObjet === null || typeof sessionObjet !== "object") {
    return null;
  }
  const valeur: unknown = Reflect.get(sessionObjet, cle);
  if (valeur === undefined || valeur === null) {
    return null;
  }
  return valeur as T;
}

/**
 * Persiste une mise à jour de session via `req.session.save` si disponible.
 *
 * @param req - Requête Express.
 */
function enregistrerSession(req: Request): Promise<void> {
  return new Promise((resolve, reject) => {
    const sessionCourante: unknown = req.session;
    if (sessionCourante === null || typeof sessionCourante !== "object") {
      resolve();
      return;
    }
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
            : new Error("Impossible d'enregistrer la session."),
        );
        return;
      }
      resolve();
    });
  });
}

/**
 * Enregistre le tracé validé et son contexte dans la session HTTP.
 *
 * @param req - Requête Express.
 * @param traceValide - Description du tracé validé.
 * @param contexte - Contexte complémentaire de validation.
 */
async function memoriserTraceValide(
  req: Request,
  traceValide: TraceValideSession,
  contexte: ContexteValidationSession | undefined,
): Promise<void> {
  const sessionCourante: unknown = req.session;
  if (sessionCourante === null || typeof sessionCourante !== "object") {
    return;
  }
  Reflect.set(sessionCourante, "traceValide", traceValide);
  if (contexte !== undefined) {
    Reflect.set(sessionCourante, "contexteValidationGpx", contexte);
  }
  await enregistrerSession(req);
}

/**
 * Retire le tracé validé et son contexte de la session HTTP.
 *
 * @param req - Requête Express.
 */
async function purgerTraceValide(req: Request): Promise<void> {
  const sessionCourante: unknown = req.session;
  if (sessionCourante === null || typeof sessionCourante !== "object") {
    return;
  }
  Reflect.deleteProperty(sessionCourante, "traceValide");
  Reflect.deleteProperty(sessionCourante, "contexteValidationGpx");
  await enregistrerSession(req);
}

/**
 * Lit l'indicateur de confirmation éventuel passé en paramètre de requête.
 *
 * @param req - Requête Express.
 * @returns `true` si `?confirmation=true` est présent.
 */
function lireConfirmationQuery(req: Request): boolean {
  const brut: unknown = Reflect.get(req.query, "confirmation");
  return brut === "true" || brut === true;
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
 * Crée le contrôleur GPX (`SRV-CTL-009`).
 *
 * @param dependances - Services de validation et d'export GPX.
 * @returns Les gestionnaires Express du contrôleur GPX.
 */
export function creerControleurGpx(
  dependances: DependancesControleurGpx,
): ControleurGpx {
  const { serviceValidationTrace, serviceExportGpx } = dependances;

  const validerTrace = envelopperAsync(async (req, res) => {
    const corps = schemaDemandeValidationTrace.safeParse(req.body as unknown);
    if (!corps.success) {
      throw new ErreurRequeteInvalide(
        corps.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE,
      );
    }

    const derniereRecherche = lireChampSession<DerniereRechercheSession>(
      req,
      "derniereRecherche",
    );
    const resultat = await serviceValidationTrace.valider(
      corps.data,
      derniereRecherche,
    );

    if (
      resultat.reponse.issue === ISSUE_VALIDATION_VALIDE &&
      resultat.traceValideSession !== undefined
    ) {
      await memoriserTraceValide(
        req,
        resultat.traceValideSession,
        resultat.contexteSession,
      );
    }

    res.status(200).json(resultat.reponse);
  });

  const telechargerGpx = envelopperAsync(async (req, res) => {
    const traceValide = lireChampSession<TraceValideSession>(
      req,
      "traceValide",
    );
    const contexteSession = lireChampSession<ContexteValidationSession>(
      req,
      "contexteValidationGpx",
    );
    const derniereRecherche = lireChampSession<DerniereRechercheSession>(
      req,
      "derniereRecherche",
    );
    const confirmation = lireConfirmationQuery(req);

    const resultat = await serviceExportGpx.exporter({
      traceValide,
      contexteSession,
      derniereRecherche,
      confirmation,
    });

    if (resultat.statut === "ok") {
      res.setHeader("Content-Type", "application/gpx+xml; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${resultat.nomFichier}"`,
      );
      res.status(200).send(resultat.xml);
      return;
    }

    if (resultat.statut === "aucun_trace") {
      res.status(404).json({ message: resultat.message });
      return;
    }

    if (resultat.statut === "confirmation_requise") {
      res.status(409).json({
        issue: ISSUE_VALIDATION_CONFIRMATION_REQUISE,
        rappel: resultat.rappel,
        message: resultat.rappel.message,
      });
      return;
    }

    if (resultat.statut === "annule") {
      await purgerTraceValide(req);
      res.status(409).json({
        issue: ISSUE_VALIDATION_REFUSE,
        message: resultat.message,
        trajetConseilleRecalcule: resultat.trajetConseilleRecalcule,
      });
      return;
    }

    res.status(400).json({
      message: resultat.message,
      ecarts: resultat.ecarts,
    });
  });

  return Object.freeze({
    validerTrace,
    telechargerGpx,
  });
}
