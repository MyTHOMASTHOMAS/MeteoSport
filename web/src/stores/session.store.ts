/**
 * [WEB-STO-002] Magasin en mémoire de la session utilisateur et de ses rôles
 * (`SPEC-AUTH-02`, `SPEC-ARCH-06` AC-3, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { EtatSession } from "@meteosport/shared/types/auth.types.js";

import { creerMagasin } from "./create-store.store.js";

/** État du magasin de session. */
export interface EtatMagasinSession {
  /** Indique si l'état initial de session a été chargé auprès de `/api/session`. */
  readonly charge: boolean;
  /** État courant de la session (connecté avec rôles, ou absent). */
  readonly session: EtatSession;
}

/** État initial avant interrogation de `GET /api/session`. */
const ETAT_INITIAL_SESSION: EtatMagasinSession = Object.freeze({
  charge: false,
  session: Object.freeze({
    connecte: false as const,
    identifiant: null,
    roles: [],
  }),
});

const magasin = creerMagasin<EtatMagasinSession>(ETAT_INITIAL_SESSION);

/** Magasin de session exposé aux hooks (`N5`) et aux tests de composants. */
export const sessionStore = Object.freeze({
  getSnapshot: magasin.getSnapshot,
  subscribe: magasin.subscribe,
  /**
   * Retourne l'état courant de la session (`connecte`, `identifiant`, `roles`).
   *
   * @returns État courant de la session.
   */
  lireSession: (): EtatSession => magasin.getSnapshot().session,
  /**
   * Met à jour la session courante et marque le chargement initial comme effectué.
   *
   * @param session - Nouvel état de session.
   */
  definirSession: (session: EtatSession): void => {
    magasin.definir(
      Object.freeze({
        charge: true,
        session,
      }),
    );
  },
  /**
   * Marque la vérification initiale de session comme terminée sans modifier l'état.
   */
  marquerCharge: (): void => {
    magasin.mettreAJour((courant) =>
      courant.charge
        ? courant
        : Object.freeze({
            charge: true,
            session: courant.session,
          }),
    );
  },
  /** Réinitialise le magasin à l'état non connecté. */
  reinitialiser: magasin.reinitialiser,
});
