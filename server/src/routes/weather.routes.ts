/**
 * [SRV-RTE-004] Définitions des routes de prévisions météo (`SPEC-METEO-03`,
 * `SPEC-METEO-06`, `R-16`, `ADR-005`). Exige le niveau `utilisateur` et valide
 * le paramètre `:id` via `schemaParametresZone`.
 *
 * @packageDocumentation
 */
import { API_METEO_ZONE_PREVISIONS } from "@meteosport/shared/constants/api-paths.constants.js";
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { schemaParametresZone } from "@meteosport/shared/schemas/weather.schema.js";

import type { ControleurMeteo } from "../controllers/weather.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire les routes météo. */
export interface DependancesRoutesMeteo {
  /** Contrôleur des prévisions météo. */
  readonly controleurMeteo: ControleurMeteo;
}

/**
 * Construit les définitions de routes météo pour le registre unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur météo injecté.
 * @returns Liste figée des définitions de routes météo.
 */
export function creerRoutesMeteo(
  dependances: DependancesRoutesMeteo,
): readonly DefinitionRoute[] {
  const { controleurMeteo } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: "GET",
      chemin: API_METEO_ZONE_PREVISIONS,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description:
        "Prévisions météo sur 3 jours d'une zone, heure par heure et par jour.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ parametres: schemaParametresZone }),
        controleurMeteo.lirePrevisionsZone,
      ]),
    }),
  ]);
}
