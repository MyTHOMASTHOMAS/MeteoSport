/**
 * [WEB-API-004] Appel typé des prévisions météo sur 3 jours d'une zone
 * (`SPEC-METEO-03`, `SPEC-METEO-06`, `ADR-005`).
 *
 * @packageDocumentation
 */
import {
  API_METEO_ZONE_PREVISIONS,
  PARAM_ID,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaPrevisionsZone } from "@meteosport/shared/schemas/weather.schema.js";
import type { PrevisionsZone } from "@meteosport/shared/types/weather.types.js";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

/**
 * Lit les prévisions météo sur 3 jours d'une zone (`GET /api/meteo/zones/:id/previsions`).
 *
 * @param zoneId - Identifiant de la zone météo.
 * @returns Prévisions datées et état de fraîcheur.
 */
export function lirePrevisionsZone(
  zoneId: string,
): Promise<ResultatHttp<PrevisionsZone>> {
  const chemin = API_METEO_ZONE_PREVISIONS.replace(
    `:${PARAM_ID}`,
    encodeURIComponent(zoneId),
  );
  return requeteJson({
    chemin,
    methode: "GET",
    schema: schemaPrevisionsZone,
  });
}
