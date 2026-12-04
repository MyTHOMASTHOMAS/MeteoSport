/**
 * [SRV-MDW-006] Validation Zod des entrées HTTP depuis `unknown` (`SPEC-ARCH-08`,
 * `ADR-001`, `ADR-012`, `CASE-ARCH-28`) : valide le corps, les paramètres de
 * chemin et la chaîne de requête via des schémas issus de `shared/`, et renvoie
 * un statut `400` `{ message }` motivé en cas de refus.
 *
 * @packageDocumentation
 */
import type { NextFunction, Request, RequestHandler, Response } from "express";
import type { ZodError, ZodType } from "zod";

import { MESSAGE_REQUETE_INVALIDE } from "../utils/app-error.utils.js";

/** Schémas Zod optionnels à appliquer aux différentes parties d'une requête. */
export interface SchemasValidationRequete<
  TCorps = unknown,
  TParams = unknown,
  TQuery = unknown,
> {
  /** Schéma du corps JSON (`req.body`). */
  readonly corps?: ZodType<TCorps>;
  /** Schéma des paramètres de route (`req.params`). */
  readonly parametres?: ZodType<TParams>;
  /** Schéma des paramètres de requête (`req.query`). */
  readonly requete?: ZodType<TQuery>;
}

/** Données validées associées à une requête après passage du middleware. */
export interface DonneesValidees<
  TCorps = unknown,
  TParams = unknown,
  TQuery = unknown,
> {
  /** Corps validé, ou `undefined` si aucun schéma de corps n'était fourni. */
  readonly corps: TCorps;
  /** Paramètres de route validés, ou `undefined`. */
  readonly parametres: TParams;
  /** Paramètres de requête validés, ou `undefined`. */
  readonly requete: TQuery;
}

/** Association requête -> données validées (évite les mutations sur `req.query`). */
const donneesParRequete = new WeakMap<Request, DonneesValidees>();

/**
 * Lit les données précédemment validées par `creerMiddlewareValidation`.
 *
 * @param req - Requête Express.
 * @returns Les données validées, ou un objet vide si le middleware n'a pas tourné.
 */
export function lireDonneesValidees<
  TCorps = unknown,
  TParams = unknown,
  TQuery = unknown,
>(req: Request): DonneesValidees<TCorps, TParams, TQuery> {
  const existant = donneesParRequete.get(req);
  if (existant === undefined) {
    return Object.freeze({
      corps: undefined as TCorps,
      parametres: undefined as TParams,
      requete: undefined as TQuery,
    });
  }
  return existant as DonneesValidees<TCorps, TParams, TQuery>;
}

/**
 * Extrait un message utilisateur sûr depuis une erreur Zod.
 *
 * @param erreur - Erreur de validation Zod.
 * @returns Le premier motif non vide ou le message générique `400`.
 */
function formaterMotifZod(erreur: ZodError): string {
  const premier = erreur.issues[0];
  if (premier !== undefined && premier.message.trim().length > 0) {
    return premier.message;
  }
  return MESSAGE_REQUETE_INVALIDE;
}

/**
 * Valide une valeur `unknown` contre un schéma facultatif.
 *
 * @param schema - Schéma Zod optionnel.
 * @param valeurBrute - Entrée brute typée `unknown`.
 * @returns Résultat discriminé `{ ok, valeur }` ou `{ ok: false, motif }`.
 */
function validerPartie<T>(
  schema: ZodType<T> | undefined,
  valeurBrute: unknown,
):
  | { readonly ok: true; readonly valeur: T }
  | { readonly ok: false; readonly motif: string } {
  if (schema === undefined) {
    return { ok: true, valeur: undefined as T };
  }
  const resultat = schema.safeParse(valeurBrute);
  if (!resultat.success) {
    return { ok: false, motif: formaterMotifZod(resultat.error) };
  }
  return { ok: true, valeur: resultat.data };
}

/**
 * Crée le middleware de validation Zod du corps, des paramètres et de la requête.
 *
 * @param schemas - Schémas Zod de `shared/` à appliquer.
 * @returns Le gestionnaire Express.
 */
export function creerMiddlewareValidation<
  TCorps = unknown,
  TParams = unknown,
  TQuery = unknown,
>(schemas: SchemasValidationRequete<TCorps, TParams, TQuery>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction): void => {
    const corpsRes = validerPartie(schemas.corps, req.body as unknown);
    if (!corpsRes.ok) {
      res.status(400).json({ message: corpsRes.motif });
      return;
    }

    const paramsRes = validerPartie(schemas.parametres, req.params as unknown);
    if (!paramsRes.ok) {
      res.status(400).json({ message: paramsRes.motif });
      return;
    }

    const queryRes = validerPartie(schemas.requete, req.query as unknown);
    if (!queryRes.ok) {
      res.status(400).json({ message: queryRes.motif });
      return;
    }

    // req.body reste brut : contrôleurs et services le revalident depuis
    // unknown (CASE-ARCH-28) ; un corps déjà transformé échouerait à ce
    // second passage. La valeur validée est lisible par lireDonneesValidees.
    donneesParRequete.set(
      req,
      Object.freeze({
        corps: corpsRes.valeur,
        parametres: paramsRes.valeur,
        requete: queryRes.valeur,
      }),
    );

    next();
  };
}
