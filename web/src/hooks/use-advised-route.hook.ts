/**
 * [WEB-HK-009] Demande du trajet conseillé sur le panel pilote et gestion du
 * message d'indisponibilité hors panel (`SPEC-TRAIL-07`, `ADR-007`).
 *
 * @packageDocumentation
 */
import type {
  Itineraire,
  ReponseItineraire,
  Trajet,
} from "@meteosport/shared/types/itinerary.types.js";
import { useCallback, useState } from "react";

import { obtenirTrajetConseille } from "../api/trail.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import { trailSearchStore } from "../stores/trail-search.store.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useAdvisedRoute`. */
export interface EtatHookTrajetConseille {
  /** Itinéraire complet en mémoire, ou `null`. */
  readonly itineraire: Itineraire | null;
  /** Trajet conseillé calculé sur le panel pilote, ou `null`. */
  readonly trajetConseille: Trajet | null;
  /** Message indicatif lorsque le trajet conseillé est indisponible hors panel. */
  readonly messageIndisponibilite: string | null;
  /** Indique si la demande de trajet conseillé est en cours. */
  readonly isChargement: boolean;
  /** Message d'erreur réseau ou applicatif éventuel. */
  readonly erreur: string | null;
  /** Demande le trajet conseillé au serveur et met à jour le magasin trail. */
  readonly demanderTrajetConseille: (
    corps?: Readonly<Record<string, unknown>>,
  ) => Promise<ResultatHttp<ReponseItineraire>>;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecTrajetConseille(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook permettant de solliciter le trajet conseillé sur le panel pilote.
 *
 * @returns Trajet conseillé, message d'indisponibilité et action d'appel.
 */
export function useAdvisedRoute(): EtatHookTrajetConseille {
  const etatMagasin = useStore(trailSearchStore);
  const [isChargement, setIsChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const demanderTrajetConseille = useCallback(
    async (
      corps?: Readonly<Record<string, unknown>>,
    ): Promise<ResultatHttp<ReponseItineraire>> => {
      setIsChargement(true);
      setErreur(null);
      const chargeUtile = corps ?? etatMagasin.criteres ?? {};
      try {
        const reponse = await obtenirTrajetConseille(chargeUtile);
        if (reponse.ok) {
          trailSearchStore.definirResultat(reponse.donnees);
          return reponse;
        }
        setErreur(messageEchecTrajetConseille(reponse));
        return reponse;
      } finally {
        setIsChargement(false);
      }
    },
    [etatMagasin.criteres],
  );

  const itineraire = etatMagasin.resultat?.itineraire ?? null;

  return {
    itineraire,
    trajetConseille: itineraire?.trajetConseille ?? null,
    messageIndisponibilite: itineraire?.messageTrajetConseille ?? null,
    isChargement,
    erreur,
    demanderTrajetConseille,
  };
}
