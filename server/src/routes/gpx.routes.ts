/**
 * [SRV-RTE-007] Définitions des routes GPX (`SPEC-GPX-01`, `SPEC-GPX-02`,
 * `R-16`, `ADR-010`). Exige le niveau `utilisateur`, valide la demande de
 * validation par `schemaDemandeValidationTrace` et n'expose aucun identifiant
 * de compte ni de tracé sur le téléchargement.
 *
 * @packageDocumentation
 */
import {
  API_GPX_TELECHARGEMENT,
  API_GPX_VALIDATION,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { schemaDemandeValidationTrace } from "@meteosport/shared/schemas/gpx.schema.js";

import type { ControleurGpx } from "../controllers/gpx.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire les routes GPX. */
export interface DependancesRoutesGpx {
  /** Contrôleur de validation et d'export GPX. */
  readonly controleurGpx: ControleurGpx;
}

/**
 * Construit les définitions de routes GPX pour le registre unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur GPX injecté.
 * @returns Liste figée des définitions de routes GPX.
 */
export function creerRoutesGpx(
  dependances: DependancesRoutesGpx,
): readonly DefinitionRoute[] {
  const { controleurGpx } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: "POST",
      chemin: API_GPX_VALIDATION,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Validation du tracé retenu et mémorisation en session.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeValidationTrace }),
        controleurGpx.validerTrace,
      ]),
    }),
    Object.freeze({
      methode: "GET",
      chemin: API_GPX_TELECHARGEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description:
        "Téléchargement du fichier GPX 1.1 du tracé validé en session.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurGpx.telechargerGpx]),
    }),
  ]);
}
