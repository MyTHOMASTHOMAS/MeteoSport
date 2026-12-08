/**
 * [WEB-API-007] Appels typés de validation et téléchargement GPX (`SPEC-GPX-01`,
 * `SPEC-GPX-02`, `ADR-010`).
 * Le téléchargement récupère un `Blob` XML non validé par un schéma JSON.
 *
 * @packageDocumentation
 */
import {
  API_GPX_TELECHARGEMENT,
  API_GPX_VALIDATION,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaIssueValidation } from "@meteosport/shared/schemas/gpx.schema.js";
import type {
  DemandeValidationTrace,
  IssueValidation,
} from "@meteosport/shared/types/gpx.types.js";
import type { z } from "zod";

import {
  requeteJson,
  telechargerFichier,
} from "../services/api-client.service.js";
import type { ResultatFichierHttp, ResultatHttp } from "../types/http.types.js";

/** Nom de fichier par défaut pour le téléchargement GPX. */
const NOM_FICHIER_GPX_DEFAUT = "trace-meteosport.gpx";

/**
 * Valide le tracé en session avant export GPX (`POST /api/gpx/validation`).
 *
 * @param corps - Paramètres de validation (confirmation éventuelle, simplification).
 * @returns Issue de validation (validé, confirmation requise, bloqué).
 */
export function validerTraceGpx(
  corps: DemandeValidationTrace,
): Promise<ResultatHttp<IssueValidation>> {
  return requeteJson({
    chemin: API_GPX_VALIDATION,
    methode: "POST",
    corps,
    schema: schemaIssueValidation as z.ZodType<IssueValidation>,
  });
}

/**
 * Télécharge le fichier `.gpx` du tracé validé (`GET /api/gpx/telechargement`).
 *
 * @param isConfirmation - `true` si l'utilisateur a confirmé malgré l'écart d'altitude.
 * @returns Fichier `Blob` XML/GPX prêt au téléchargement navigateur.
 */
export function telechargerFichierGpx(
  isConfirmation?: boolean,
): Promise<ResultatFichierHttp> {
  const chemin =
    isConfirmation === true
      ? `${API_GPX_TELECHARGEMENT}?confirmation=true`
      : API_GPX_TELECHARGEMENT;
  return telechargerFichier({
    chemin,
    methode: "GET",
    nomFichierDefaut: NOM_FICHIER_GPX_DEFAUT,
  });
}
