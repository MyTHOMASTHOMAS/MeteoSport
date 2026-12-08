/**
 * [SHD-TYP-004] Types dérivés de `account-export.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaExportCompte,
  schemaExportConsentement,
} from "../schemas/account-export.schema.js";

/** Bloc du consentement de l'export. */
export type ExportConsentement = z.infer<typeof schemaExportConsentement>;

/** Fichier JSON d'export des données personnelles. */
export type ExportCompte = z.infer<typeof schemaExportCompte>;
