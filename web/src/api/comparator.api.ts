/**
 * [WEB-API-006] Appel typé du comparateur trail / pêche (`SPEC-COMP-01..03`,
 * `ADR-008`).
 *
 * @packageDocumentation
 */
import { API_COMPARATEUR } from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaResultatComparateur } from "@meteosport/shared/schemas/comparator.schema.js";
import type {
  DemandeComparateur,
  ResultatComparateur,
} from "@meteosport/shared/types/comparator.types.js";
import type { z } from "zod";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

/**
 * Compare les créneaux trail et pêche du jour même (`POST /api/comparateur`).
 *
 * @param corps - Créneau et point de départ facultatif.
 * @returns Classement et évaluations trail / pêche.
 */
export function comparerActivites(
  corps: DemandeComparateur,
): Promise<ResultatHttp<ResultatComparateur>> {
  return requeteJson({
    chemin: API_COMPARATEUR,
    methode: "POST",
    corps,
    schema: schemaResultatComparateur as z.ZodType<ResultatComparateur>,
  });
}
