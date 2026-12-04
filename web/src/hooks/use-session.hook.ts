/**
 * [WEB-HK-002] Gestion de l'état de session, connexion et déconnexion avec purge
 * locale complète (`SPEC-AUTH-02`, `SPEC-AUTH-03`, `ADR-004`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type {
  DemandeConnexion,
  EtatSession,
  ReponseConnexion,
} from "@meteosport/shared/types/auth.types.js";
import { useCallback, useState } from "react";

import {
  connecterCompte,
  deconnecterCompte,
  lireSession,
} from "../api/auth.api.js";
import { purgerDonneesLocales } from "../libs/storage/local-data-purge.lib.js";
import { profileStore } from "../stores/profile.store.js";
import { sessionStore } from "../stores/session.store.js";
import type { ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Promesse en cours de chargement initial de session (évite les doublons). */
let chargementSessionEnCours: Promise<EtatSession> | null = null;

/** Interface publique retournée par `useSession`. */
export interface EtatHookSession {
  /** Indique si la vérification initiale de session auprès du serveur est terminée. */
  readonly charge: boolean;
  /** État courant de la session (`connecte`, `identifiant`, `roles`). */
  readonly session: EtatSession;
  /** Indique si un compte est actuellement authentifié. */
  readonly isConnecte: boolean;
  /** Indique si une action d'authentification est en cours. */
  readonly isEnCours: boolean;
  /** Message d'erreur éventuel lors de la dernière action. */
  readonly erreur: string | null;
  /** Charge l'état de session depuis `GET /api/session` (toujours `200`). */
  readonly chargerSession: () => Promise<EtatSession>;
  /** Connecte un compte existant et met à jour le magasin de session. */
  readonly connecter: (
    corps: DemandeConnexion,
  ) => Promise<ResultatHttp<ReponseConnexion>>;
  /** Déconnecte le compte, vide la mémoire et purge les stockages navigateur. */
  readonly deconnecter: () => Promise<void>;
}

/**
 * Extrait un message lisible d'un échec HTTP.
 *
 * @param echec - Résultat HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecConnexion(echec: {
  readonly type: string;
  readonly message?: string;
}): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message ?? "Identifiant ou mot de passe incorrect.";
}

/**
 * Exécute le chargement de session en dédupliquant les appels simultanés.
 *
 * @returns État de session résolu.
 */
function executerChargementSession(): Promise<EtatSession> {
  if (chargementSessionEnCours !== null) {
    return chargementSessionEnCours;
  }

  chargementSessionEnCours = lireSession()
    .then((resultat) => {
      if (resultat.ok) {
        sessionStore.definirSession(resultat.donnees);
        return resultat.donnees;
      }
      sessionStore.marquerCharge();
      return sessionStore.lireSession();
    })
    .finally(() => {
      chargementSessionEnCours = null;
    });

  return chargementSessionEnCours;
}

/**
 * Hook de gestion de la session utilisateur (démarrage, connexion, déconnexion).
 *
 * @returns État de session et actions associées.
 */
export function useSession(): EtatHookSession {
  const etatMagasin = useStore(sessionStore);
  const [isEnCours, setIsEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerSession = useCallback((): Promise<EtatSession> => {
    return executerChargementSession();
  }, []);

  const connecter = useCallback(
    async (
      corps: DemandeConnexion,
    ): Promise<ResultatHttp<ReponseConnexion>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await connecterCompte(corps);
        if (resultat.ok) {
          // Nouvelle session : aucune donnée d'un compte précédent ne reste affichée.
          profileStore.reinitialiser();
          sessionStore.definirSession({
            connecte: true,
            identifiant: resultat.donnees.identifiant,
            roles: resultat.donnees.roles,
          });
          return resultat;
        }
        setErreur(messageEchecConnexion(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  const deconnecter = useCallback(async (): Promise<void> => {
    setIsEnCours(true);
    setErreur(null);
    try {
      await deconnecterCompte();
    } finally {
      sessionStore.reinitialiser();
      profileStore.reinitialiser();
      await purgerDonneesLocales({ shouldForcerRedirection: true });
      setIsEnCours(false);
    }
  }, []);

  return {
    charge: etatMagasin.charge,
    session: etatMagasin.session,
    isConnecte: etatMagasin.session.connecte,
    isEnCours,
    erreur,
    chargerSession,
    connecter,
    deconnecter,
  };
}
