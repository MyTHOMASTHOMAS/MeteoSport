/**
 * [WEB-STO-004] Magasin en mémoire de la recherche trail en cours
 * (`SPEC-TRAIL-01..07`, `SPEC-GPX-01` AC-4, `SPEC-ARCH-06` AC-3).
 * Toute modification des critères, du résultat ou du trajet choisi invalide
 * l'indicateur de tracé validé (`traceValide: null`).
 *
 * @packageDocumentation
 */
import type { TraceValide } from "@meteosport/shared/types/gpx.types.js";
import type { ReponseItineraire } from "@meteosport/shared/types/itinerary.types.js";

import { creerMagasin } from "./create-store.store.js";

/** État du magasin de recherche trail. */
export interface EtatMagasinTrail {
  /** Derniers critères saisis pour la recherche ou suggestion trail. */
  readonly criteres: Readonly<Record<string, unknown>> | null;
  /** Dernière réponse d'itinéraire renvoyée par l'API. */
  readonly resultat: ReponseItineraire | null;
  /** Index du trajet sélectionné dans `resultat.itineraires` (0 par défaut). */
  readonly trajetChoisiIndex: number;
  /** Tracé validé pour l'export GPX, ou `null` si absent ou annulé. */
  readonly traceValide: TraceValide | null;
}

/** État initial vide de la recherche trail. */
const ETAT_INITIAL_TRAIL: EtatMagasinTrail = Object.freeze({
  criteres: null,
  resultat: null,
  trajetChoisiIndex: 0,
  traceValide: null,
});

/** Contrat public du magasin de recherche trail. */
export interface MagasinRechercheTrail {
  /** Retourne l'instantané courant. */
  readonly getSnapshot: () => EtatMagasinTrail;
  /** Abonne un écouteur aux changements d'état. */
  readonly subscribe: (ecouteur: () => void) => () => void;
  /** Enregistre les critères saisis et annule toute validation GPX antérieure. */
  readonly definirCriteres: (
    criteres: Readonly<Record<string, unknown>> | null,
  ) => void;
  /** Enregistre le résultat d'itinéraire reçu, remet l'index à 0 et annule le tracé validé. */
  readonly definirResultat: {
    (resultat: ReponseItineraire | null): void;
    (resultat: unknown): void;
  };
  /** Sélectionne un trajet alternatif dans le résultat et annule le tracé validé. */
  readonly definirTrajetChoisiIndex: (trajetChoisiIndex: number) => void;
  /** Enregistre ou efface le tracé validé pour l'export GPX. */
  readonly definirTraceValide: (traceValide: TraceValide | null) => void;
  /** Applique une mise à jour partielle de l'état en mémoire. */
  readonly mettreAJour: {
    (partiel: Partial<EtatMagasinTrail>): void;
    (partiel: Readonly<Record<string, unknown>>): void;
  };
  /** Réinitialise la recherche trail en mémoire. */
  readonly reinitialiser: () => void;
}

const magasin = creerMagasin<EtatMagasinTrail>(ETAT_INITIAL_TRAIL);

/** Magasin de recherche trail exposé aux hooks (`N5`) et aux tests de composants. */
export const trailSearchStore: MagasinRechercheTrail = Object.freeze({
  getSnapshot: magasin.getSnapshot,
  subscribe: magasin.subscribe,
  definirCriteres: (
    criteres: Readonly<Record<string, unknown>> | null,
  ): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        criteres,
        traceValide: null,
      }),
    );
  },
  definirResultat: (resultat: unknown): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        resultat: resultat as ReponseItineraire | null,
        trajetChoisiIndex: 0,
        traceValide: null,
      }),
    );
  },
  definirTrajetChoisiIndex: (trajetChoisiIndex: number): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        trajetChoisiIndex,
        traceValide: null,
      }),
    );
  },
  definirTraceValide: (traceValide: TraceValide | null): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        traceValide,
      }),
    );
  },
  mettreAJour: (partiel: Partial<EtatMagasinTrail>): void => {
    const doitInvaliderTrace =
      !("traceValide" in partiel) &&
      ("criteres" in partiel ||
        "resultat" in partiel ||
        "trajetChoisiIndex" in partiel);
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        ...partiel,
        ...(doitInvaliderTrace ? { traceValide: null } : {}),
      }),
    );
  },
  reinitialiser: magasin.reinitialiser,
});
