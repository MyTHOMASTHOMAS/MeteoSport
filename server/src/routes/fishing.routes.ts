/**
 * [SRV-RTE-005] Définitions des routes pêche et page d'un spot
 * (`SPEC-PECHE-01..03`, `R-16`, `ADR-005`, `ADR-008`). Exige le niveau
 * `utilisateur` et valide le corps de recommandation via `shared/schemas/`.
 *
 * @packageDocumentation
 */
import {
  API_PECHE_RECOMMANDATION,
  API_SPOT,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { schemaDemandeRecommandation } from "@meteosport/shared/schemas/fishing.schema.js";

import type { ControleurPeche } from "../controllers/fishing.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire les routes pêche. */
export interface DependancesRoutesPeche {
  /** Contrôleur des fonctionnalités pêche. */
  readonly controleurPeche: ControleurPeche;
}

/**
 * Construit les définitions de routes pêche pour le registre unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur pêche injecté.
 * @returns Liste figée des définitions de routes pêche.
 */
export function creerRoutesPeche(
  dependances: DependancesRoutesPeche,
): readonly DefinitionRoute[] {
  const { controleurPeche } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: "POST",
      chemin: API_PECHE_RECOMMANDATION,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description:
        "Recommandation et classement des spots de pêche pour le jour même.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeRecommandation }),
        controleurPeche.recommanderSpots,
      ]),
    }),
    Object.freeze({
      methode: "GET",
      chemin: API_SPOT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Page détaillée d'un spot de pêche.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurPeche.lirePageSpot]),
    }),
  ]);
}
