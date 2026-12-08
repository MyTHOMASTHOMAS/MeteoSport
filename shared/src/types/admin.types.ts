/**
 * [SHD-TYP-013] Types dérivés de `admin.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation. Partie « paramètres »
 * conditionnelle au point ouvert A-01.
 *
 * @packageDocumentation
 */
import type { z } from 'zod';

import type {
  schemaActivitesAdmin,
  schemaAlerteAdmin,
  schemaDemandeAlerte,
  schemaDemandeForcage,
  schemaDemandeModificationParametre,
  schemaDomaineParametre,
  schemaForcage,
  schemaListeAlertesAdmin,
  schemaListeForcages,
  schemaListeParametres,
  schemaParametre,
} from '../schemas/admin.schema.js';

/** Demande de forçage de l'état d'un sentier. */
export type DemandeForcage = z.infer<typeof schemaDemandeForcage>;

/** Forçage enregistré. */
export type Forcage = z.infer<typeof schemaForcage>;

/** Demande de création ou de modification d'une alerte. */
export type DemandeAlerte = z.infer<typeof schemaDemandeAlerte>;

/** Alerte lue par l'administration. */
export type AlerteAdmin = z.infer<typeof schemaAlerteAdmin>;

/** Liste des alertes de l'administration. */
export type ListeAlertesAdmin = z.infer<typeof schemaListeAlertesAdmin>;

/** Domaine d'un paramètre métier. */
export type DomaineParametre = z.infer<typeof schemaDomaineParametre>;

/** Paramètre métier lu par l'administration. */
export type Parametre = z.infer<typeof schemaParametre>;

/** Liste des paramètres. */
export type ListeParametres = z.infer<typeof schemaListeParametres>;

/** Demande de modification motivée d'un paramètre. */
export type DemandeModificationParametre = z.infer<typeof schemaDemandeModificationParametre>;

/** Sentiers et spots présentés à l'administration. */
export type ActivitesAdmin = z.infer<typeof schemaActivitesAdmin>;

/** Historique des forçages d'un sentier. */
export type ListeForcages = z.infer<typeof schemaListeForcages>;
