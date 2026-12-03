/**
 * [SHD-TYP-005] Types dérivés de `trail-search.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation. Les types `…Saisie` décrivent
 * le corps envoyé ; les autres, la demande normalisée après validation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaCriteresRecherche,
  schemaDemandeAjustement,
  schemaDemandeSuggestion,
  schemaDemandeTrajetConseille,
  schemaFiltresTrajetConseille,
  schemaPointRecherche,
} from "../schemas/trail-search.schema.js";

/** Point de départ ou d'arrivée normalisé. */
export type PointRecherche = z.infer<typeof schemaPointRecherche>;

/** Critères de recherche tels que saisis. */
export type CriteresRechercheSaisie = z.input<typeof schemaCriteresRecherche>;

/** Critères de recherche normalisés. */
export type CriteresRecherche = z.output<typeof schemaCriteresRecherche>;

/** Demande de suggestion telle que saisie. */
export type DemandeSuggestionSaisie = z.input<typeof schemaDemandeSuggestion>;

/** Demande de suggestion normalisée. */
export type DemandeSuggestion = z.output<typeof schemaDemandeSuggestion>;

/** Critère propre au mode de suggestion (plage de distance ou niveau). */
export type CritereSuggestion = DemandeSuggestion["critere"];

/** Demande d'ajustement telle que saisie. */
export type DemandeAjustementSaisie = z.input<typeof schemaDemandeAjustement>;

/** Demande d'ajustement normalisée. */
export type DemandeAjustement = z.output<typeof schemaDemandeAjustement>;

/** Filtres du trajet conseillé. */
export type FiltresTrajetConseille = z.infer<
  typeof schemaFiltresTrajetConseille
>;

/** Demande du trajet conseillé normalisée. */
export type DemandeTrajetConseille = z.output<
  typeof schemaDemandeTrajetConseille
>;
