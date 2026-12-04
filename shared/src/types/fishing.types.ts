/**
 * [SHD-TYP-009] Types dérivés de `fishing.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaCreneau,
  schemaCreneauMarin,
  schemaDemandeRecommandation,
  schemaDonneesMarines,
  schemaEvaluationCritere,
  schemaPageSpotComplete,
  schemaPrevisionsSpot,
  schemaRecommandationPeche,
  schemaSpotRecommande,
} from "../schemas/fishing.schema.js";

/** Demande de recommandation telle que saisie. */
export type DemandeRecommandationSaisie = z.input<
  typeof schemaDemandeRecommandation
>;

/** Demande de recommandation validée. */
export type DemandeRecommandation = z.output<
  typeof schemaDemandeRecommandation
>;

/** Créneau effectif sur place. */
export type Creneau = z.infer<typeof schemaCreneau>;

/** Évaluation d'un critère de pêche pour un spot. */
export type EvaluationCritere = z.infer<typeof schemaEvaluationCritere>;

/** Spot recommandé. */
export type SpotRecommande = z.infer<typeof schemaSpotRecommande>;

/** Recommandation de spots du jour même. */
export type RecommandationPeche = z.infer<typeof schemaRecommandationPeche>;

/** Créneau horaire de données marines. */
export type CreneauMarin = z.infer<typeof schemaCreneauMarin>;

/** Données marines d'un spot. */
export type DonneesMarines = z.infer<typeof schemaDonneesMarines>;

/** Prévisions d'un spot. */
export type PrevisionsSpot = z.infer<typeof schemaPrevisionsSpot>;

/** Page complète d'un spot de pêche (`GET /api/spots/:id`). */
export type PageSpotComplete = z.infer<typeof schemaPageSpotComplete>;
