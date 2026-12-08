/**
 * [SHD-TYP-010] Types dérivés de `comparator.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaCandidatActivite,
  schemaDemandeComparateur,
  schemaEvaluationActivite,
  schemaResultatComparateur,
} from "../schemas/comparator.schema.js";

/** Demande du comparateur telle que saisie. */
export type DemandeComparateurSaisie = z.input<typeof schemaDemandeComparateur>;

/** Demande du comparateur validée. */
export type DemandeComparateur = z.output<typeof schemaDemandeComparateur>;

/** Meilleur candidat d'une activité. */
export type CandidatActivite = z.infer<typeof schemaCandidatActivite>;

/** Évaluation d'une activité. */
export type EvaluationActivite = z.infer<typeof schemaEvaluationActivite>;

/** Résultat du comparateur. */
export type ResultatComparateur = z.infer<typeof schemaResultatComparateur>;
