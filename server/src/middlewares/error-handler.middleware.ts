/**
 * [SRV-MDW-009] Gestionnaire global d'erreurs HTTP (`SPEC-ARCH-04` AC-3,
 * `ADR-001`, `CASE-ARCH-15`) : journalise les détails côté serveur après
 * masquage des champs sensibles, et renvoie toujours une réponse JSON
 * `{ message }` neutre sans pile, requête SQL ni donnée sensible.
 *
 * @packageDocumentation
 */
import type {
  ErrorRequestHandler,
  NextFunction,
  Request,
  Response,
} from "express";

import type { Journaliseur } from "../types/logger.types.js";
import {
  isErreurApplicative,
  MESSAGE_REQUETE_INVALIDE,
} from "../utils/app-error.utils.js";
import { masquerChampsJournal } from "../utils/log-redaction.utils.js";

/** Message neutre renvoyé au client pour toute erreur interne imprévue (`500`). */
const MESSAGE_ERREUR_INTERNE = "Une erreur interne est survenue.";

/** Message renvoyé lorsque le corps JSON dépasse la taille maximale autorisée. */
const MESSAGE_CORPS_TROP_VOLUMINEUX =
  "Le corps de la requête dépasse la taille maximale autorisée.";

/** Dépendances injectées du gestionnaire global d'erreurs. */
export interface DependancesGestionnaireErreurs {
  /** Journaliseur structuré utilisé côté serveur. */
  readonly journaliseur: Journaliseur;
}

/** Représentation normalisée d'une erreur HTTP à émettre. */
interface ReponseErreurHttp {
  readonly statut: number;
  readonly message: string;
  readonly niveauJournal: "info" | "warn" | "error";
}

/**
 * Lit une propriété de chaîne sur une erreur inconnue.
 *
 * @param erreur - Valeur interceptée.
 * @param propriete - Nom de la propriété.
 * @returns La chaîne lue ou `undefined`.
 */
function lireProprieteChaine(
  erreur: object,
  propriete: string,
): string | undefined {
  const valeur: unknown = Reflect.get(erreur, propriete);
  return typeof valeur === "string" ? valeur : undefined;
}

/**
 * Lit un code de statut numérique sur une erreur inconnue.
 *
 * @param erreur - Valeur interceptée.
 * @returns Le statut numérique ou `undefined`.
 */
function lireStatutNumerique(erreur: object): number | undefined {
  const statut: unknown = Reflect.get(erreur, "status");
  return typeof statut === "number" ? statut : undefined;
}

/**
 * Traduit une erreur quelconque en statut HTTP et message client neutre.
 *
 * @param erreur - Erreur propagée par Express 5.
 * @returns Statut HTTP, message neutre et niveau de journalisation.
 */
function classifierErreur(erreur: unknown): ReponseErreurHttp {
  if (isErreurApplicative(erreur)) {
    return {
      statut: erreur.statut,
      message: erreur.message,
      niveauJournal: "info",
    };
  }

  if (erreur !== null && typeof erreur === "object") {
    const type = lireProprieteChaine(erreur, "type");
    const statut = lireStatutNumerique(erreur);

    if (type === "entity.too.large" || statut === 413) {
      return {
        statut: 413,
        message: MESSAGE_CORPS_TROP_VOLUMINEUX,
        niveauJournal: "warn",
      };
    }

    if (
      type === "entity.parse.failed" ||
      (erreur instanceof SyntaxError && statut === 400)
    ) {
      return {
        statut: 400,
        message: MESSAGE_REQUETE_INVALIDE,
        niveauJournal: "warn",
      };
    }
  }

  return {
    statut: 500,
    message: MESSAGE_ERREUR_INTERNE,
    niveauJournal: "error",
  };
}

/**
 * Crée le gestionnaire global d'erreurs Express 5.
 *
 * @param dependances - Journaliseur structuré injecté.
 * @returns Le gestionnaire d'erreurs Express (`(err, req, res, next)`).
 */
export function creerMiddlewareErreurs(
  dependances: DependancesGestionnaireErreurs,
): ErrorRequestHandler {
  const { journaliseur } = dependances;

  return (
    erreur: unknown,
    req: Request,
    res: Response,
    _next: NextFunction,
  ): void => {
    const classification = classifierErreur(erreur);
    const champsJournal = masquerChampsJournal({
      methode: req.method,
      chemin: req.path,
      statut: classification.statut,
      erreur,
    });

    journaliseur[classification.niveauJournal](
      champsJournal,
      "Erreur lors du traitement de la requête HTTP.",
    );

    if (res.headersSent) {
      return;
    }

    res.status(classification.statut).json({ message: classification.message });
  };
}
