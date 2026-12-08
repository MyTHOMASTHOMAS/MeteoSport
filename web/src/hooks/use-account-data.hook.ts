/**
 * [WEB-HK-005] Export des données personnelles, suppression du compte suivie de
 * la purge locale et changement de mot de passe (`SPEC-AUTH-09..11`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type {
  ConfirmationSuppression,
  DemandeChangementMotDePasse,
} from "@meteosport/shared/types/auth.types.js";
import type { CorpsMessage } from "@meteosport/shared/types/common.types.js";
import { useCallback, useState } from "react";

import {
  changerMotDePasse,
  exporterDonneesCompte,
  supprimerCompte,
} from "../api/me.api.js";
import { telechargerFichierBlob } from "../libs/download/file-download.lib.js";
import { purgerDonneesLocales } from "../libs/storage/local-data-purge.lib.js";
import { profileStore } from "../stores/profile.store.js";
import { sessionStore } from "../stores/session.store.js";
import type {
  EchecHttp,
  ResultatFichierHttp,
  ResultatHttp,
} from "../types/http.types.js";

/** Interface publique retournée par `useAccountData`. */
export interface EtatHookCompte {
  /** Indique si un export JSON du compte est en cours. */
  readonly isExportEnCours: boolean;
  /** Indique si la suppression du compte est en cours. */
  readonly isSuppressionEnCours: boolean;
  /** Indique si le changement de mot de passe est en cours. */
  readonly isChangementEnCours: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Message de confirmation éventuel. */
  readonly messageSucces: string | null;
  /** Exporte les données personnelles et déclenche le téléchargement du fichier JSON. */
  readonly exporterDonnees: () => Promise<ResultatFichierHttp>;
  /** Supprime définitivement le compte, vide la mémoire et purge les stockages locaux. */
  readonly supprimerMonCompte: (
    corps: ConfirmationSuppression,
  ) => Promise<ResultatHttp<CorpsMessage>>;
  /** Modifie le mot de passe du compte connecté. */
  readonly modifierMotDePasse: (
    corps: DemandeChangementMotDePasse,
  ) => Promise<ResultatHttp<CorpsMessage>>;
  /** Réinitialise les messages d'erreur et de succès. */
  readonly reinitialiserMessages: () => void;
}

/**
 * Extrait un message utilisateur depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message lisible.
 */
function messageEchecCompte(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook gérant l'export des données, la suppression du compte et le changement
 * de mot de passe de l'utilisateur connecté.
 *
 * @returns États et actions sur les données du compte.
 */
export function useAccountData(): EtatHookCompte {
  const [isExportEnCours, setIsExportEnCours] = useState(false);
  const [isSuppressionEnCours, setIsSuppressionEnCours] = useState(false);
  const [isChangementEnCours, setIsChangementEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [messageSucces, setMessageSucces] = useState<string | null>(null);

  const reinitialiserMessages = useCallback((): void => {
    setErreur(null);
    setMessageSucces(null);
  }, []);

  const exporterDonnees =
    useCallback(async (): Promise<ResultatFichierHttp> => {
      reinitialiserMessages();
      setIsExportEnCours(true);
      try {
        const resultat = await exporterDonneesCompte();
        if (resultat.ok) {
          telechargerFichierBlob(resultat.contenu, resultat.nomFichier);
          return resultat;
        }
        setErreur(messageEchecCompte(resultat));
        return resultat;
      } finally {
        setIsExportEnCours(false);
      }
    }, [reinitialiserMessages]);

  const supprimerMonCompte = useCallback(
    async (
      corps: ConfirmationSuppression,
    ): Promise<ResultatHttp<CorpsMessage>> => {
      reinitialiserMessages();
      setIsSuppressionEnCours(true);
      try {
        const resultat = await supprimerCompte(corps);
        if (resultat.ok) {
          sessionStore.reinitialiser();
          profileStore.reinitialiser();
          await purgerDonneesLocales({ shouldForcerRedirection: true });
          return resultat;
        }
        setErreur(messageEchecCompte(resultat));
        return resultat;
      } finally {
        setIsSuppressionEnCours(false);
      }
    },
    [reinitialiserMessages],
  );

  const modifierMotDePasse = useCallback(
    async (
      corps: DemandeChangementMotDePasse,
    ): Promise<ResultatHttp<CorpsMessage>> => {
      reinitialiserMessages();
      setIsChangementEnCours(true);
      try {
        const resultat = await changerMotDePasse(corps);
        if (resultat.ok) {
          setMessageSucces(resultat.donnees.message);
          return resultat;
        }
        setErreur(messageEchecCompte(resultat));
        return resultat;
      } finally {
        setIsChangementEnCours(false);
      }
    },
    [reinitialiserMessages],
  );

  return {
    isExportEnCours,
    isSuppressionEnCours,
    isChangementEnCours,
    erreur,
    messageSucces,
    exporterDonnees,
    supprimerMonCompte,
    modifierMotDePasse,
    reinitialiserMessages,
  };
}
