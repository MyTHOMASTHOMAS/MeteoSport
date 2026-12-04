/**
 * [WEB-STO-006] Magasin en mémoire des réglages publics d'affichage
 * (`SPEC-ARCH-06`, `SPEC-METEO-01`, `ADR-005`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { ReglagesAffichage } from "@meteosport/shared/types/public-settings.types.js";

import { creerMagasin } from "./create-store.store.js";

/** État du magasin des réglages d'affichage. */
export interface EtatMagasinReglages {
  /** Indique si les réglages ont été chargés depuis `/api/reglages-affichage`. */
  readonly charge: boolean;
  /** Fonds de carte et mentions des sources reçus, ou `null`. */
  readonly reglages: ReglagesAffichage | null;
}

/** État initial avant chargement des réglages. */
const ETAT_INITIAL_REGLAGES: EtatMagasinReglages = Object.freeze({
  charge: false,
  reglages: null,
});

const magasin = creerMagasin<EtatMagasinReglages>(ETAT_INITIAL_REGLAGES);

/** Magasin des réglages d'affichage exposé aux hooks (`N5`) et tests. */
export const settingsStore = Object.freeze({
  getSnapshot: magasin.getSnapshot,
  subscribe: magasin.subscribe,
  /**
   * Enregistre les réglages d'affichage reçus depuis l'API.
   *
   * @param reglages - Fonds de carte et mentions des sources.
   */
  definirReglages: (reglages: ReglagesAffichage): void => {
    magasin.definir(
      Object.freeze({
        charge: true,
        reglages,
      }),
    );
  },
  /** Réinitialise les réglages d'affichage en mémoire. */
  reinitialiser: magasin.reinitialiser,
});
