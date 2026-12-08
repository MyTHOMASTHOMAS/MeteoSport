/**
 * [SHD-TYP-012] Types dérivés de `referential.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from 'zod';

import type {
  schemaAlerteAffichee,
  schemaAlertesAffichees,
  schemaEtatSentierAffiche,
  schemaPageSentier,
  schemaPageSpot,
  schemaPointEau,
  schemaReperesTrail,
  schemaSpot,
} from '../schemas/referential.schema.js';

/** Spot de pêche du référentiel. */
export type Spot = z.infer<typeof schemaSpot>;

/** Point d'eau du référentiel, toujours indicatif. */
export type PointEau = z.infer<typeof schemaPointEau>;

/** Alerte en cours affichée. */
export type AlerteAffichee = z.infer<typeof schemaAlerteAffichee>;

/** Alertes en cours d'une activité. */
export type AlertesAffichees = z.infer<typeof schemaAlertesAffichees>;

/** État affiché d'un sentier. */
export type EtatSentierAffiche = z.infer<typeof schemaEtatSentierAffiche>;

/** Repères de saisie trail. */
export type ReperesTrail = z.infer<typeof schemaReperesTrail>;

/** Page d'un sentier. */
export type PageSentier = z.infer<typeof schemaPageSentier>;

/** Page d'un spot de pêche. */
export type PageSpot = z.infer<typeof schemaPageSpot>;
