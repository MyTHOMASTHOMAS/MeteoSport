/**
 * [WEB-HK-003] Gestion des formulaires d'inscription et de réinitialisation
 * du mot de passe avec erreurs par champ (`SPEC-AUTH-01`, `SPEC-AUTH-04`).
 *
 * @packageDocumentation
 */
import { schemaDemandeReinitialisation } from "@meteosport/shared/schemas/auth.schema.js";
import type {
  ConfirmationReinitialisation,
  DemandeInscription,
  DemandeReinitialisation,
  SessionOuverte,
} from "@meteosport/shared/types/auth.types.js";
import type { CorpsMessage } from "@meteosport/shared/types/common.types.js";
import { useCallback, useState } from "react";

import {
  confirmerReinitialisationMotDePasse,
  demanderReinitialisationMotDePasse,
  inscrireCompte,
} from "../api/auth.api.js";
import { profileStore } from "../stores/profile.store.js";
import { sessionStore } from "../stores/session.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { validerAvecSchema } from "../utils/form-errors.utils.js";

/** Interface publique retournée par `useAuthForms`. */
export interface EtatHookAuthForms {
  /** Indique si une soumission de formulaire est en cours. */
  readonly isEnCours: boolean;
  /** Message d'erreur global (hors champ spécifique). */
  readonly erreurGenerale: string | null;
  /** Dictionnaire des erreurs indexées par nom de champ. */
  readonly erreursChamps: Readonly<Record<string, string>>;
  /** Message de confirmation retourné après une demande ou confirmation réussie. */
  readonly messageSucces: string | null;
  /** Soumet le formulaire d'inscription et ouvre la session en mémoire. */
  readonly soumettreInscription: (
    corps: DemandeInscription,
  ) => Promise<ResultatHttp<SessionOuverte> | null>;
  /** Soumet la demande de lien de réinitialisation de mot de passe. */
  readonly soumettreDemandeReinitialisation: (
    corps: DemandeReinitialisation,
  ) => Promise<ResultatHttp<CorpsMessage> | null>;
  /** Soumet le nouveau mot de passe avec le jeton de réinitialisation. */
  readonly soumettreConfirmationReinitialisation: (
    corps: ConfirmationReinitialisation,
  ) => Promise<ResultatHttp<CorpsMessage> | null>;
  /** Efface les erreurs et messages courants du formulaire. */
  readonly reinitialiserMessages: () => void;
}

/**
 * Convertit un échec HTTP en message lisible pour les formulaires d'authentification.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageDepuisEchec(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook gérant l'envoi de l'inscription et des formulaires de réinitialisation.
 *
 * @returns État des erreurs/succès et actions de soumission.
 */
export function useAuthForms(): EtatHookAuthForms {
  const [isEnCours, setIsEnCours] = useState(false);
  const [erreurGenerale, setErreurGenerale] = useState<string | null>(null);
  const [erreursChamps, setErreursChamps] = useState<
    Readonly<Record<string, string>>
  >({});
  const [messageSucces, setMessageSucces] = useState<string | null>(null);

  const reinitialiserMessages = useCallback((): void => {
    setErreurGenerale(null);
    setErreursChamps({});
    setMessageSucces(null);
  }, []);

  const soumettreInscription = useCallback(
    async (
      corps: DemandeInscription,
    ): Promise<ResultatHttp<SessionOuverte> | null> => {
      reinitialiserMessages();
      setIsEnCours(true);
      try {
        const resultat = await inscrireCompte(corps);
        if (resultat.ok) {
          profileStore.reinitialiser();
          sessionStore.definirSession({
            connecte: true,
            identifiant: resultat.donnees.identifiant,
            roles: resultat.donnees.roles,
          });
          profileStore.definirModeBienvenue(true);
          return resultat;
        }
        setErreurGenerale(messageDepuisEchec(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [reinitialiserMessages],
  );

  const soumettreDemandeReinitialisation = useCallback(
    async (
      corps: DemandeReinitialisation,
    ): Promise<ResultatHttp<CorpsMessage> | null> => {
      reinitialiserMessages();
      const validation = validerAvecSchema(
        schemaDemandeReinitialisation,
        corps,
      );
      if (!validation.succes) {
        setErreursChamps(validation.erreurs);
        return null;
      }
      setIsEnCours(true);
      try {
        const resultat = await demanderReinitialisationMotDePasse(
          validation.donnees,
        );
        if (resultat.ok) {
          setMessageSucces(resultat.donnees.message);
          return resultat;
        }
        setErreurGenerale(messageDepuisEchec(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [reinitialiserMessages],
  );

  const soumettreConfirmationReinitialisation = useCallback(
    async (
      corps: ConfirmationReinitialisation,
    ): Promise<ResultatHttp<CorpsMessage> | null> => {
      reinitialiserMessages();
      setIsEnCours(true);
      try {
        const resultat = await confirmerReinitialisationMotDePasse(corps);
        if (resultat.ok) {
          setMessageSucces(resultat.donnees.message);
          return resultat;
        }
        setErreurGenerale(messageDepuisEchec(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [reinitialiserMessages],
  );

  return {
    isEnCours,
    erreurGenerale,
    erreursChamps,
    messageSucces,
    soumettreInscription,
    soumettreDemandeReinitialisation,
    soumettreConfirmationReinitialisation,
    reinitialiserMessages,
  };
}
