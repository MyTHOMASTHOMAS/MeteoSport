/**
 * [WEB-STO-005] Magasin en mémoire de la recherche pêche en cours
 * (`SPEC-PECHE-01..02`, `SPEC-ARCH-06` AC-3).
 *
 * @packageDocumentation
 */
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from "@meteosport/shared/types/fishing.types.js";

import { creerMagasin } from "./create-store.store.js";

/** État du magasin de recherche pêche. */
export interface EtatMagasinPeche {
  /** Derniers paramètres de recherche pêche envoyés. */
  readonly demande: DemandeRecommandation | null;
  /** Dernière recommandation de spots reçue. */
  readonly recommandation: RecommandationPeche | null;
}

/** État initial vide de la recherche pêche. */
const ETAT_INITIAL_PECHE: EtatMagasinPeche = Object.freeze({
  demande: null,
  recommandation: null,
});

const magasin = creerMagasin<EtatMagasinPeche>(ETAT_INITIAL_PECHE);

/** Magasin de recherche pêche exposé aux hooks (`N5`). */
export const fishingSearchStore = Object.freeze({
  getSnapshot: magasin.getSnapshot,
  subscribe: magasin.subscribe,
  /**
   * Enregistre la demande de recommandation pêche.
   *
   * @param demande - Créneau et point de départ facultatif.
   */
  definirDemande: (demande: DemandeRecommandation | null): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        demande,
      }),
    );
  },
  /**
   * Enregistre la recommandation de spots reçue.
   *
   * @param recommandation - Réponse de recommandation pêche ou `null`.
   */
  definirRecommandation: (recommandation: RecommandationPeche | null): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        recommandation,
      }),
    );
  },
  /**
   * Applique une mise à jour partielle de l'état en mémoire.
   *
   * @param partiel - Champs à remplacer.
   */
  mettreAJour: (partiel: Partial<EtatMagasinPeche>): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        ...partiel,
      }),
    );
  },
  /** Réinitialise la recherche pêche en mémoire. */
  reinitialiser: magasin.reinitialiser,
});
