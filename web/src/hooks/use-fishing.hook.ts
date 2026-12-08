/**
 * [WEB-HK-012] Envoi du créneau et du point de départ pour obtenir la
 * recommandation de spots de pêche du jour même (`SPEC-PECHE-01..02`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type {
  DemandeRecommandation,
  RecommandationPeche,
} from "@meteosport/shared/types/fishing.types.js";
import { useCallback, useState } from "react";

import { recommanderSpotsPeche } from "../api/fishing.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import { fishingSearchStore } from "../stores/fishing-search.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useFishing`. */
export interface EtatHookPeche {
  /** Derniers critères de recherche pêche envoyés. */
  readonly demande: DemandeRecommandation | null;
  /** Dernière recommandation de spots reçue. */
  readonly recommandation: RecommandationPeche | null;
  /** Indique si le calcul de recommandation est en cours. */
  readonly isChargement: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Lance une demande de recommandation de spots pour le créneau saisi. */
  readonly recommander: (
    demande: DemandeRecommandation,
  ) => Promise<ResultatHttp<RecommandationPeche>>;
  /** Réinitialise la recherche pêche en mémoire et l'erreur courante. */
  readonly reinitialiser: () => void;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecPeche(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook gérant la recherche de spots de pêche recommandés pour la journée.
 *
 * @returns État de recherche pêche et actions associées.
 */
export function useFishing(): EtatHookPeche {
  const etatMagasin = useStore(fishingSearchStore);
  const [isChargement, setIsChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const recommander = useCallback(
    async (
      demande: DemandeRecommandation,
    ): Promise<ResultatHttp<RecommandationPeche>> => {
      setIsChargement(true);
      setErreur(null);
      fishingSearchStore.definirDemande(demande);
      try {
        const reponse = await recommanderSpotsPeche(demande);
        if (reponse.ok) {
          fishingSearchStore.definirRecommandation(reponse.donnees);
          return reponse;
        }
        setErreur(messageEchecPeche(reponse));
        return reponse;
      } finally {
        setIsChargement(false);
      }
    },
    [],
  );

  const reinitialiser = useCallback((): void => {
    fishingSearchStore.reinitialiser();
    setErreur(null);
  }, []);

  return {
    demande: etatMagasin.demande,
    recommandation: etatMagasin.recommandation,
    isChargement,
    erreur,
    recommander,
    reinitialiser,
  };
}
