/**
 * [WEB-HK-008] Suggestion d'une trace trail par distance cible ou par niveau
 * (`SPEC-TRAIL-04`, `SPEC-TRAIL-06`, `ADR-007`).
 *
 * @packageDocumentation
 */
import type {
  Contrainte,
  Itineraire,
  ReponseItineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import { flushSync } from "react-dom";
import { useCallback, useState } from "react";

import { suggererItineraire } from "../api/trail.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import { trailSearchStore } from "../stores/trail-search.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useRouteSuggestion`. */
export interface EtatHookSuggestionTrace {
  /** Critères de suggestion enregistrés. */
  readonly criteres: Readonly<Record<string, unknown>> | null;
  /** Réponse complète d'itinéraire suggéré. */
  readonly resultat: ReponseItineraire | null;
  /** Itinéraire extrait de la réponse, ou `null`. */
  readonly itineraire: Itineraire | null;
  /** Trajet suggéré retenu, ou `null` si bloqué. */
  readonly trajetSuggere: Trajet | null;
  /** Parcours proche proposé lorsque la cible exacte est impossible. */
  readonly parcoursProche: Trajet | null;
  /** Contraintes bloquantes renvoyées. */
  readonly contraintes: readonly Contrainte[];
  /** Indique si une demande de suggestion est en cours. */
  readonly isChargement: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Envoie une demande de suggestion par distance ou par niveau. */
  readonly suggerer: (
    criteres: Readonly<Record<string, unknown>>,
  ) => Promise<ResultatHttp<ReponseItineraire>>;
  /** Efface le message d'erreur courant. */
  readonly reinitialiserErreur: () => void;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecSuggestion(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook gérant la suggestion d'une trace trail par distance cible ou par niveau.
 *
 * @returns État de suggestion et action d'envoi.
 */
export function useRouteSuggestion(): EtatHookSuggestionTrace {
  const etatMagasin = useStore(trailSearchStore);
  const [isChargement, setIsChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const suggerer = useCallback(
    async (
      criteres: Readonly<Record<string, unknown>>,
    ): Promise<ResultatHttp<ReponseItineraire>> => {
      setIsChargement(true);
      setErreur(null);
      trailSearchStore.definirCriteres(criteres);
      try {
        const reponse = await suggererItineraire(criteres);
        if (reponse.ok) {
          trailSearchStore.definirResultat(reponse.donnees);
          return reponse;
        }
        flushSync(() => setErreur(messageEchecSuggestion(reponse)));
        return reponse;
      } finally {
        setIsChargement(false);
      }
    },
    [],
  );

  const reinitialiserErreur = useCallback((): void => {
    setErreur(null);
  }, []);

  const itineraire = etatMagasin.resultat?.itineraire ?? null;

  return {
    criteres: etatMagasin.criteres,
    resultat: etatMagasin.resultat,
    itineraire,
    trajetSuggere: itineraire?.trajetChoisi ?? null,
    parcoursProche: itineraire?.parcoursProche ?? null,
    contraintes: itineraire?.contraintes ?? [],
    isChargement,
    erreur,
    suggerer,
    reinitialiserErreur,
  };
}
