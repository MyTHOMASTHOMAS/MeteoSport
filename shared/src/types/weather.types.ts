/**
 * [SHD-TYP-008] Types dérivés de `weather.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaAlertePrioritaire,
  schemaCreneauPrevision,
  schemaEtatVigilances,
  schemaIndisponibiliteSecteur,
  schemaJourPrevisions,
  schemaMeteoPassage,
  schemaParametresZone,
  schemaPrevisionsZone,
  schemaSecteur,
  schemaSyntheseJour,
  schemaVigilance,
} from "../schemas/weather.schema.js";

/** Créneau horaire de prévision. */
export type CreneauPrevision = z.infer<typeof schemaCreneauPrevision>;

/** Synthèse d'un jour de prévision. */
export type SyntheseJour = z.infer<typeof schemaSyntheseJour>;

/** Prévisions d'un jour. */
export type JourPrevisions = z.infer<typeof schemaJourPrevisions>;

/** Prévisions d'une zone sur 3 jours. */
export type PrevisionsZone = z.infer<typeof schemaPrevisionsZone>;

/** Paramètres de route d'une zone météo. */
export type ParametresZone = z.infer<typeof schemaParametresZone>;

/** Météo d'un tronçon à l'heure de passage. */
export type MeteoPassage = z.infer<typeof schemaMeteoPassage>;

/** Vigilance officielle datée. */
export type Vigilance = z.infer<typeof schemaVigilance>;

/** Vigilances d'un secteur et leur fraîcheur. */
export type EtatVigilances = z.infer<typeof schemaEtatVigilances>;

/** Alerte prioritaire de vigilance majeure. */
export type AlertePrioritaire = z.infer<typeof schemaAlertePrioritaire>;

/** Secteur nommé par un message d'indisponibilité. */
export type Secteur = z.infer<typeof schemaSecteur>;

/** Indisponibilité d'une donnée externe pour un secteur. */
export type IndisponibiliteSecteur = z.infer<
  typeof schemaIndisponibiliteSecteur
>;
