/**
 * [WEB-STO-003] Magasin en mémoire du profil facultatif, du classement des
 * sports favoris et du consentement (`SPEC-AUTH-05..07`, `SPEC-ARCH-06` AC-3).
 *
 * @packageDocumentation
 */
import type {
  ClassementSports,
  Consentement,
  Profil,
} from '@meteosport/shared/types/profile.types.js';

import { creerMagasin } from './create-store.store.js';

/** État du magasin de profil utilisateur. */
export interface EtatMagasinProfil {
  /** Profil complet chargé depuis `/api/moi/profil`, ou `null`. */
  readonly profil: Profil | null;
  /** État et historique du consentement, ou `null`. */
  readonly consentement: Consentement | null;
  /** Indique si la page profil est ouverte en mode « bienvenue » post-inscription. */
  readonly modeBienvenue: boolean;
}

/** État initial vide en mémoire. */
const ETAT_INITIAL_PROFIL: EtatMagasinProfil = Object.freeze({
  profil: null,
  consentement: null,
  modeBienvenue: false,
});

const magasin = creerMagasin<EtatMagasinProfil>(ETAT_INITIAL_PROFIL);

/** Magasin de profil exposé aux hooks (`N5`). */
export const profileStore = Object.freeze({
  getSnapshot: magasin.getSnapshot,
  subscribe: magasin.subscribe,
  /**
   * Enregistre le profil chargé en mémoire.
   *
   * @param profil - Profil du compte ou `null`.
   */
  definirProfil: (profil: Profil | null): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        profil,
      }),
    );
  },
  /**
   * Met à jour le classement des sports dans le profil en mémoire s'il est chargé.
   *
   * @param classementSports - Nouveau classement ordonné des sports.
   */
  definirClassementSports: (classementSports: ClassementSports): void => {
    magasin.mettreAJour((courant) =>
      courant.profil === null
        ? courant
        : Object.freeze({
            ...courant,
            profil: Object.freeze({
              ...courant.profil,
              classementSports,
            }),
          }),
    );
  },
  /**
   * Enregistre le consentement en mémoire (et synchronise `profil.consentement` si présent).
   *
   * @param consentement - État et historique du consentement ou `null`.
   */
  definirConsentement: (consentement: Consentement | null): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        consentement,
        profil:
          courant.profil !== null && consentement !== null
            ? Object.freeze({
                ...courant.profil,
                consentement: consentement.etat,
              })
            : courant.profil,
      }),
    );
  },
  /**
   * Active ou désactive le mode « bienvenue » suite à une inscription réussie.
   *
   * @param isModeBienvenue - `true` juste après l'inscription.
   */
  definirModeBienvenue: (isModeBienvenue: boolean): void => {
    magasin.mettreAJour((courant) =>
      Object.freeze({
        ...courant,
        modeBienvenue: isModeBienvenue,
      }),
    );
  },
  /** Réinitialise le profil en mémoire. */
  reinitialiser: magasin.reinitialiser,
});
