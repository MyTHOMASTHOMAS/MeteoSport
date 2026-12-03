/**
 * [SHD-TYP-011] Types dérivés de `gpx.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaDemandeValidationTrace,
  schemaIssueValidation,
  schemaRappelValidation,
  schemaSentierRappele,
  schemaTraceValide,
} from "../schemas/gpx.schema.js";

/** Demande de validation telle que saisie. */
export type DemandeValidationTraceSaisie = z.input<
  typeof schemaDemandeValidationTrace
>;

/** Demande de validation validée. */
export type DemandeValidationTrace = z.output<
  typeof schemaDemandeValidationTrace
>;

/** Sentier rappelé avant confirmation. */
export type SentierRappele = z.infer<typeof schemaSentierRappele>;

/** Rappel présenté avant confirmation. */
export type RappelValidation = z.infer<typeof schemaRappelValidation>;

/** Tracé validé conservé en session. */
export type TraceValide = z.infer<typeof schemaTraceValide>;

/** Issue de la validation d'un tracé. */
export type IssueValidation = z.infer<typeof schemaIssueValidation>;
