/**
 * [WEB-HK-007] Lancement d'une recherche trail du jour même, ajustement du
 * trajet choisi et exposition des contraintes bloquantes
 * (`SPEC-TRAIL-01..07`, `SPEC-GPX-01` AC-4, `ADR-007`).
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

import { ajusterItineraire, rechercherItineraire } from "../api/trail.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import { trailSearchStore } from "../stores/trail-search.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useTrailSearch`. */
export interface EtatHookRechercheTrail {
  /** Derniers critères saisis pour la recherche en cours. */
  readonly criteres: Readonly<Record<string, unknown>> | null;
  /** Dernière réponse complète d'itinéraire reçue. */
  readonly resultat: ReponseItineraire | null;
  /** Itinéraire extrait de la dernière réponse, ou `null`. */
  readonly itineraire: Itineraire | null;
  /** Trajet choisi par l'utilisateur, ou `null` si bloqué. */
  readonly trajetChoisi: Trajet | null;
  /** Trajet conseillé associé s'il est disponible. */
  readonly trajetConseille: Trajet | null;
  /** Parcours proche proposé en cas de contrainte bloquante. */
  readonly parcoursProche: Trajet | null;
  /** Contraintes bloquantes renvoyées par la recherche. */
  readonly contraintes: readonly Contrainte[];
  /** Index du trajet sélectionné dans l'interface. */
  readonly trajetChoisiIndex: number;
  /** Indique si une recherche est en cours. */
  readonly isChargement: boolean;
  /** Indique si un ajustement du trajet est en cours. */
  readonly isAjustement: boolean;
  /** Message d'erreur réseau ou applicatif éventuel. */
  readonly erreur: string | null;
  /** Lance une recherche trail du jour même et met à jour le magasin. */
  readonly rechercher: (
    criteres: Readonly<Record<string, unknown>>,
  ) => Promise<ResultatHttp<ReponseItineraire>>;
  /** Ajuste le trajet choisi en contournant un sentier et met à jour le magasin. */
  readonly ajuster: (
    corps: Readonly<Record<string, unknown>>,
  ) => Promise<ResultatHttp<ReponseItineraire>>;
  /** Sélectionne un trajet alternatif et invalide le tracé validé GPX. */
  readonly selectionnerTrajet: (index: number) => void;
  /** Met à jour les critères en mémoire et invalide le tracé validé GPX. */
  readonly definirCriteres: (
    criteres: Readonly<Record<string, unknown>> | null,
  ) => void;
  /** Réinitialise la recherche trail et l'erreur courante. */
  readonly reinitialiser: () => void;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecTrail(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook pilotant la recherche d'itinéraire trail du jour même et son ajustement.
 *
 * @returns État de la recherche trail et actions associées.
 */
export function useTrailSearch(): EtatHookRechercheTrail {
  const etatMagasin = useStore(trailSearchStore);
  const [isChargement, setIsChargement] = useState(false);
  const [isAjustement, setIsAjustement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const rechercher = useCallback(
    async (
      criteres: Readonly<Record<string, unknown>>,
    ): Promise<ResultatHttp<ReponseItineraire>> => {
      setIsChargement(true);
      setErreur(null);
      trailSearchStore.definirCriteres(criteres);
      try {
        const reponse = await rechercherItineraire(criteres);
        if (reponse.ok) {
          trailSearchStore.definirResultat(reponse.donnees);
          return reponse;
        }
        flushSync(() => setErreur(messageEchecTrail(reponse)));
        return reponse;
      } finally {
        setIsChargement(false);
      }
    },
    [],
  );

  const ajuster = useCallback(
    async (
      corps: Readonly<Record<string, unknown>>,
    ): Promise<ResultatHttp<ReponseItineraire>> => {
      setIsAjustement(true);
      setErreur(null);
      try {
        const reponse = await ajusterItineraire(corps);
        if (reponse.ok) {
          trailSearchStore.definirResultat(reponse.donnees);
          return reponse;
        }
        flushSync(() => setErreur(messageEchecTrail(reponse)));
        return reponse;
      } finally {
        setIsAjustement(false);
      }
    },
    [],
  );

  const selectionnerTrajet = useCallback((index: number): void => {
    trailSearchStore.definirTrajetChoisiIndex(index);
  }, []);

  const definirCriteres = useCallback(
    (criteres: Readonly<Record<string, unknown>> | null): void => {
      trailSearchStore.definirCriteres(criteres);
    },
    [],
  );

  const reinitialiser = useCallback((): void => {
    trailSearchStore.reinitialiser();
    setErreur(null);
  }, []);

  const itineraire = etatMagasin.resultat?.itineraire ?? null;

  return {
    criteres: etatMagasin.criteres,
    resultat: etatMagasin.resultat,
    itineraire,
    trajetChoisi: itineraire?.trajetChoisi ?? null,
    trajetConseille: itineraire?.trajetConseille ?? null,
    parcoursProche: itineraire?.parcoursProche ?? null,
    contraintes: itineraire?.contraintes ?? [],
    trajetChoisiIndex: etatMagasin.trajetChoisiIndex,
    isChargement,
    isAjustement,
    erreur,
    rechercher,
    ajuster,
    selectionnerTrajet,
    definirCriteres,
    reinitialiser,
  };
}
