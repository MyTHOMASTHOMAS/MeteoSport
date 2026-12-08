/**
 * [SHD-TYP-006] Types dérivés de `itinerary.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaContrainte,
  schemaDifficulte,
  schemaEtatSentierItineraire,
  schemaForcageAffiche,
  schemaItineraire,
  schemaLigneTroncon,
  schemaRegleCitee,
  schemaReponseItineraire,
  schemaSentierItineraire,
  schemaTrajet,
  schemaTroncon,
  schemaZoneTraversee,
} from "../schemas/itinerary.schema.js";

/** Géométrie d'un tronçon. */
export type LigneTroncon = z.infer<typeof schemaLigneTroncon>;

/** Tronçon parcouru. */
export type Troncon = z.infer<typeof schemaTroncon>;

/** Forçage affiché sans auteur ni motif. */
export type ForcageAffiche = z.infer<typeof schemaForcageAffiche>;

/** Règle de sécurité citée. */
export type RegleCitee = z.infer<typeof schemaRegleCitee>;

/** État d'un sentier emprunté. */
export type EtatSentierItineraire = z.infer<typeof schemaEtatSentierItineraire>;

/** Sentier emprunté par un trajet. */
export type SentierItineraire = z.infer<typeof schemaSentierItineraire>;

/** Difficulté globale d'un parcours. */
export type Difficulte = z.infer<typeof schemaDifficulte>;

/** Zone météo traversée. */
export type ZoneTraversee = z.infer<typeof schemaZoneTraversee>;

/** Trajet choisi, conseillé ou parcours proche. */
export type Trajet = z.infer<typeof schemaTrajet>;

/** Contrainte bloquante nommée. */
export type Contrainte = z.infer<typeof schemaContrainte>;

/** Itinéraire d'une recherche. */
export type Itineraire = z.infer<typeof schemaItineraire>;

/** Corps de réponse des routes de recherche trail. */
export type ReponseItineraire = z.infer<typeof schemaReponseItineraire>;
