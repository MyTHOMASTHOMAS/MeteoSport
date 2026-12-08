/**
 * [SRV-RTE-006] Définition de la route du comparateur trail / pêche
 * (`SPEC-COMP-01..03`, `R-12`, `R-16`, `ADR-008`). Exige le niveau
 * `utilisateur` et valide le corps via `schemaDemandeComparateur`.
 *
 * @packageDocumentation
 */
import { API_COMPARATEUR } from "@meteosport/shared/constants/api-paths.constants.js";
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { schemaDemandeComparateur } from "@meteosport/shared/schemas/comparator.schema.js";

import type { ControleurComparateur } from "../controllers/comparator.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire la route du comparateur. */
export interface DependancesRoutesComparateur {
  /** Contrôleur du comparateur. */
  readonly controleurComparateur: ControleurComparateur;
}

/**
 * Construit les définitions de routes du comparateur pour le registre unique
 * (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur du comparateur injecté.
 * @returns Liste figée contenant la route du comparateur.
 */
export function creerRoutesComparateur(
  dependances: DependancesRoutesComparateur,
): readonly DefinitionRoute[] {
  const { controleurComparateur } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: "POST",
      chemin: API_COMPARATEUR,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Comparateur trail / pêche pour le créneau du jour même.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeComparateur }),
        controleurComparateur.comparer,
      ]),
    }),
  ]);
}
