/**
 * Fabrique de page sentier conforme à `schemaPageSentier`
 * (`GET /api/sentiers/:id`, `SPEC-TRAIL-08`).
 */
import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";
import { NATURE_DATE_PRODUCTEUR } from "@meteosport/shared/constants/weather.constants.js";
import { schemaPageSentier } from "@meteosport/shared/schemas/referential.schema.js";
import type { z } from "zod";

/** Page sentier du contrat d'API. */
export type PageSentierFixture = z.infer<typeof schemaPageSentier>;

/** Valeurs utiles au test ; le reste prend une valeur neutre. */
export interface OptionsPageSentier {
  readonly id: string;
  readonly nom: string;
  readonly cotation?: string;
  /** Contenus des alertes en cours. */
  readonly alertes?: readonly string[];
}

/**
 * Construit une page sentier validée par le schéma partagé.
 *
 * @param o - Identifiant, nom et alertes du sentier.
 * @returns Corps de réponse conforme au contrat.
 */
export function creerPageSentier(o: OptionsPageSentier): PageSentierFixture {
  return schemaPageSentier.parse({
    id: o.id,
    nom: o.nom,
    cotation: o.cotation ?? "moyen",
    longueur: 4200,
    denivelePositif: 350,
    deniveleNegatif: 120,
    trace: {
      type: "LineString",
      coordinates: [
        [55.45, -21.1, 800],
        [55.46, -21.11, 950],
      ],
    },
    etat: {
      etat: ETAT_SENTIER_OUVERT,
      miseAJour: {
        date: "2027-01-15T02:00:00.000Z",
        nature: NATURE_DATE_PRODUCTEUR,
      },
    },
    pointsEau: [],
    alertes: (o.alertes ?? []).map((contenu, i) => ({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      contenu,
      debut: "2027-01-15T02:00:00.000Z",
      expireLe: null,
    })),
  });
}
