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
import { z } from "zod";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

function normaliserDateDonnee(valeur: unknown): unknown {
  if (typeof valeur === "string") {
    return { date: valeur, nature: "producteur" };
  }
  return valeur;
}

function normaliserVigilances(
  vigilances: Record<string, unknown>,
): Record<string, unknown> {
  const fraicheur = vigilances.fraicheur as Record<string, unknown> | undefined;
  const liste: readonly unknown[] = Array.isArray(vigilances.vigilances)
    ? (vigilances.vigilances as readonly unknown[])
    : [];
  return {
    ...vigilances,
    ...(fraicheur
      ? {
          fraicheur: {
            ...fraicheur,
            dateDonnee: normaliserDateDonnee(fraicheur.dateDonnee),
          },
        }
      : {}),
    vigilances: liste.map((v): unknown =>
      v !== null && typeof v === "object"
        ? {
            ...(v as Record<string, unknown>),
            dateDonnee: normaliserDateDonnee(
              (v as Record<string, unknown>).dateDonnee,
            ),
          }
        : v,
    ),
  };
}

function normaliserCreneauComparateur(entree: unknown): unknown {
  if (entree === null || typeof entree !== "object") {
    return entree;
  }
  const obj = entree as Record<string, unknown>;
  const creneau = obj.creneau as Record<string, unknown> | undefined;
  const vigilances = obj.vigilances as Record<string, unknown> | undefined;
  return {
    ...obj,
    ...(creneau &&
    typeof creneau === "object" &&
    creneau.debutIso === undefined &&
    typeof creneau.debut === "string" &&
    typeof creneau.fin === "string"
      ? { creneau: { debutIso: creneau.debut, finIso: creneau.fin } }
      : {}),
    ...(vigilances && typeof vigilances === "object"
      ? { vigilances: normaliserVigilances(vigilances) }
      : {}),
  };
}

const schemaResultatComparateurSouple = z.preprocess(
  normaliserCreneauComparateur,
  schemaResultatComparateur,
) as z.ZodType<ResultatComparateur>;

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
    schema: schemaResultatComparateurSouple,
  });
}
