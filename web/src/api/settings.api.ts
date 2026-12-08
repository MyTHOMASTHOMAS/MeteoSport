/**
 * [WEB-API-009] Appel typé des réglages publics d'affichage (`SPEC-ARCH-06`,
 * `SPEC-METEO-01`, `ADR-005`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { API_REGLAGES_AFFICHAGE } from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaReglagesAffichage } from "@meteosport/shared/schemas/public-settings.schema.js";
import type { ReglagesAffichage } from "@meteosport/shared/types/public-settings.types.js";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

/**
 * Lit les fonds de carte et les mentions des sources (`GET /api/reglages-affichage`).
 *
 * @returns Réglages publics d'affichage.
 */
export function lireReglagesAffichage(): Promise<
  ResultatHttp<ReglagesAffichage>
> {
  return requeteJson({
    chemin: API_REGLAGES_AFFICHAGE,
    methode: "GET",
    schema: schemaReglagesAffichage,
  });
}
