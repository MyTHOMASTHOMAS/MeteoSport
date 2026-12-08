/**
 * [SHD-TYP-014] Types dérivés de `public-settings.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from 'zod';

import type {
  schemaFondCarte,
  schemaMentionSource,
  schemaReglagesAffichage,
} from '../schemas/public-settings.schema.js';

/** Fond de carte proposé à l'affichage. */
export type FondCarte = z.infer<typeof schemaFondCarte>;

/** Mention d'une source de données. */
export type MentionSource = z.infer<typeof schemaMentionSource>;

/** Réglages publics d'affichage. */
export type ReglagesAffichage = z.infer<typeof schemaReglagesAffichage>;
