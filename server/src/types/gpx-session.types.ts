/**
 * @pendingAudit Extraction hors Ldoc pour supprimer les cycles
 * service ↔ helper GPX (`SPEC-ARCH-01`, `SPEC-ARCH-04`).
 *
 * Types partagés entre les services GPX et leurs helpers (session de recherche,
 * vérification de la source des points d'eau), extraits pour supprimer les
 * cycles service ↔ helper (`SPEC-ARCH-01`, `SPEC-ARCH-04`).
 *
 * @packageDocumentation
 */
import type { Trajet } from "@meteosport/shared/types/itinerary.types.js";
import type { CriteresRecherche } from "@meteosport/shared/types/trail-search.types.js";

/** Dernière recherche mémorisée en session pour la validation GPX. */
export interface DerniereRechercheSession {
  readonly criteres: CriteresRecherche | Readonly<Record<string, unknown>>;
  readonly heureDepartIso: string;
  readonly trajetChoisi: Trajet | null;
  readonly trajetConseille: Trajet | null;
  readonly parcoursProche: Trajet | null;
  readonly profil?: Readonly<Record<string, unknown>> | null;
}

/** Vérificateur facultatif de disponibilité de la source des points d'eau. */
export type VerificateurSourcePointsEau = () => Promise<{
  readonly disponible: boolean;
  readonly dateMiseAJour?: string | null;
}>;
