/**
 * [SRV-MDW-005] Acceptation des seuls corps JSON avec taille maximale bornée
 * (`SPEC-AUTH-02`, `ADR-004`). Rejette les corps non JSON envoyés sur les
 * méthodes mutantes et délègue le décodage à `express.json`.
 *
 * @packageDocumentation
 */
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from "express";

/** Taille maximale par défaut d'un corps JSON entrant. */
const TAILLE_MAX_CORPS_JSON_DEFAUT = "100kb";

/** Méthodes susceptibles de transporter un corps de requête. */
const METHODES_AVEC_CORPS = new Set(["POST", "PUT", "PATCH"]);

/** Message renvoyé lorsqu'un corps non JSON est soumis. */
const MESSAGE_FORMAT_JSON_ATTENDU = "Format JSON attendu.";

/** Options du middleware de lecture de corps JSON. */
export interface OptionsCorpsJson {
  /** Limite de taille acceptée par `express.json` (par défaut `"100kb"`). */
  readonly tailleMax?: string | number;
}

/**
 * Indique si la requête annonce un contenu non vide.
 *
 * @param req - Requête Express.
 * @returns `true` si un corps est annoncé par les en-têtes HTTP.
 */
function hasCorpsAnnonce(req: Request): boolean {
  const contentLength = req.get("content-length");
  if (contentLength !== undefined && Number(contentLength) > 0) {
    return true;
  }
  return req.get("transfer-encoding") !== undefined;
}

/**
 * Crée le middleware n'acceptant que des corps JSON dans la limite configurée.
 *
 * @param options - Limite de taille facultative.
 * @returns Le gestionnaire Express.
 */
export function creerMiddlewareCorpsJson(
  options?: OptionsCorpsJson,
): RequestHandler {
  const parseurJson = express.json({
    limit: options?.tailleMax ?? TAILLE_MAX_CORPS_JSON_DEFAUT,
  });

  return (req: Request, res: Response, next: NextFunction): void => {
    const hasMethodeAvecCorps = METHODES_AVEC_CORPS.has(
      req.method.toUpperCase(),
    );
    const contentType = req.get("content-type");
    if (
      hasMethodeAvecCorps &&
      (contentType !== undefined || hasCorpsAnnonce(req)) &&
      !req.is("application/json")
    ) {
      res.status(415).json({ message: MESSAGE_FORMAT_JSON_ATTENDU });
      return;
    }

    parseurJson(req, res, next);
  };
}
