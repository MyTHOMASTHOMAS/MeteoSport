/**
 * [WEB-HK-004] Lecture et modification du profil facultatif, du classement des
 * sports favoris et du consentement (`SPEC-AUTH-05..08`, `ADR-004`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type {
  ClassementSports,
  Consentement,
  DemandeClassement,
  DemandeConsentement,
  Profil,
  ValeursForme,
} from "@meteosport/shared/types/profile.types.js";
import { useCallback, useState } from "react";

import {
  lireConsentement,
  lireProfil,
  modifierClassementSports,
  modifierConsentement,
  modifierProfil,
  retirerConsentement,
} from "../api/me.api.js";
import { profileStore } from "../stores/profile.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useProfile`. */
export interface EtatHookProfil {
  /** Profil chargé en mémoire, ou `null`. */
  readonly profil: Profil | null;
  /** État et historique du consentement, ou `null`. */
  readonly consentement: Consentement | null;
  /** Indique si le mode « bienvenue » post-inscription est actif. */
  readonly modeBienvenue: boolean;
  /** Indique si une lecture est en cours. */
  readonly isChargement: boolean;
  /** Indique si une modification est en cours. */
  readonly isEnregistrement: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Charge le profil depuis `/api/moi/profil`. */
  readonly chargerProfil: () => Promise<ResultatHttp<Profil>>;
  /** Charge le consentement et son historique depuis `/api/moi/consentement`. */
  readonly chargerConsentement: () => Promise<ResultatHttp<Consentement>>;
  /** Enregistre les données de forme physique du profil. */
  readonly enregistrerProfil: (
    corps: Partial<ValeursForme>,
  ) => Promise<ResultatHttp<Profil>>;
  /** Met à jour le classement ordonné des sports favoris. */
  readonly enregistrerClassement: (
    corps: DemandeClassement,
  ) => Promise<ResultatHttp<{ readonly classementSports: ClassementSports }>>;
  /** Accorde ou met à jour le consentement. */
  readonly accorderConsentement: (
    corps: DemandeConsentement,
  ) => Promise<ResultatHttp<Consentement>>;
  /** Retire le consentement en cours. */
  readonly revoquerConsentement: () => Promise<ResultatHttp<Consentement>>;
  /** Désactive le mode « bienvenue ». */
  readonly quitterModeBienvenue: () => void;
}

/**
 * Extrait un message utilisateur depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message lisible.
 */
function messageEchecProfil(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook de gestion du profil utilisateur, du classement des sports et du consentement.
 *
 * @returns État du profil en mémoire et actions associées.
 */
export function useProfile(): EtatHookProfil {
  const etatMagasin = useStore(profileStore);
  const [isChargement, setIsChargement] = useState(false);
  const [isEnregistrement, setIsEnregistrement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerProfil = useCallback(async (): Promise<ResultatHttp<Profil>> => {
    setIsChargement(true);
    setErreur(null);
    try {
      const resultat = await lireProfil();
      if (resultat.ok) {
        profileStore.definirProfil(resultat.donnees);
        return resultat;
      }
      setErreur(messageEchecProfil(resultat));
      return resultat;
    } finally {
      setIsChargement(false);
    }
  }, []);

  const chargerConsentement = useCallback(async (): Promise<
    ResultatHttp<Consentement>
  > => {
    setIsChargement(true);
    setErreur(null);
    try {
      const resultat = await lireConsentement();
      if (resultat.ok) {
        profileStore.definirConsentement(resultat.donnees);
        return resultat;
      }
      setErreur(messageEchecProfil(resultat));
      return resultat;
    } finally {
      setIsChargement(false);
    }
  }, []);

  const enregistrerProfil = useCallback(
    async (corps: Partial<ValeursForme>): Promise<ResultatHttp<Profil>> => {
      setIsEnregistrement(true);
      setErreur(null);
      try {
        const resultat = await modifierProfil(corps);
        if (resultat.ok) {
          profileStore.definirProfil(resultat.donnees);
          return resultat;
        }
        setErreur(messageEchecProfil(resultat));
        return resultat;
      } finally {
        setIsEnregistrement(false);
      }
    },
    [],
  );

  const enregistrerClassement = useCallback(
    async (
      corps: DemandeClassement,
    ): Promise<
      ResultatHttp<{ readonly classementSports: ClassementSports }>
    > => {
      setIsEnregistrement(true);
      setErreur(null);
      try {
        const resultat = await modifierClassementSports(corps);
        if (resultat.ok) {
          profileStore.definirClassementSports(
            resultat.donnees.classementSports,
          );
          return resultat;
        }
        setErreur(messageEchecProfil(resultat));
        return resultat;
      } finally {
        setIsEnregistrement(false);
      }
    },
    [],
  );

  const accorderConsentement = useCallback(
    async (corps: DemandeConsentement): Promise<ResultatHttp<Consentement>> => {
      setIsEnregistrement(true);
      setErreur(null);
      try {
        const resultat = await modifierConsentement(corps);
        if (resultat.ok) {
          profileStore.definirConsentement(resultat.donnees);
          return resultat;
        }
        setErreur(messageEchecProfil(resultat));
        return resultat;
      } finally {
        setIsEnregistrement(false);
      }
    },
    [],
  );

  const revoquerConsentement = useCallback(async (): Promise<
    ResultatHttp<Consentement>
  > => {
    setIsEnregistrement(true);
    setErreur(null);
    try {
      const resultat = await retirerConsentement();
      if (resultat.ok) {
        profileStore.definirConsentement(resultat.donnees);
        return resultat;
      }
      setErreur(messageEchecProfil(resultat));
      return resultat;
    } finally {
      setIsEnregistrement(false);
    }
  }, []);

  const quitterModeBienvenue = useCallback((): void => {
    profileStore.definirModeBienvenue(false);
  }, []);

  return {
    profil: etatMagasin.profil,
    consentement: etatMagasin.consentement,
    modeBienvenue: etatMagasin.modeBienvenue,
    isChargement,
    isEnregistrement,
    erreur,
    chargerProfil,
    chargerConsentement,
    enregistrerProfil,
    enregistrerClassement,
    accorderConsentement,
    revoquerConsentement,
    quitterModeBienvenue,
  };
}
