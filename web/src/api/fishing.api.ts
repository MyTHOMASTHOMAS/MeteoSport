/**
 * [WEB-API-005] Appels typés du domaine pêche (`SPEC-PECHE-01..03`, `ADR-005`).
 *
 * @packageDocumentation
 */
import {
  API_PECHE_RECOMMANDATION,
  API_SPOT,
  PARAM_ID,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaRecommandationPeche } from "@meteosport/shared/schemas/fishing.schema.js";
import { schemaPageSpot } from "@meteosport/shared/schemas/referential.schema.js";
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from "@meteosport/shared/types/fishing.types.js";
import type { PageSpot } from "@meteosport/shared/types/referential.types.js";
import type { z } from "zod";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

/**
 * Demande la recommandation de spots de pêche pour un créneau (`POST /api/peche/recommandation`).
 *
 * @param corps - Créneau du jour et point de départ facultatif.
 * @returns Spots recommandés, verdicts et données marines.
 */
export function recommanderSpotsPeche(
  corps: DemandeRecommandation,
): Promise<ResultatHttp<RecommandationPeche>> {
  return requeteJson({
    chemin: API_PECHE_RECOMMANDATION,
    methode: "POST",
    corps,
    schema: schemaRecommandationPeche as z.ZodType<RecommandationPeche>,
  });
}

/**
 * Charge la fiche détaillée d'un spot de pêche (`GET /api/spots/:id`).
 *
 * @param spotId - Identifiant du spot.
 * @returns Prévisions, données marines, alertes et invitation réglementaire.
 */
export function lirePageSpot(spotId: string): Promise<ResultatHttp<PageSpot>> {
  const chemin = API_SPOT.replace(`:${PARAM_ID}`, encodeURIComponent(spotId));
  return requeteJson({
    chemin,
    methode: "GET",
    schema: schemaPageSpot as z.ZodType<PageSpot>,
  });
}
