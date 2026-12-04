/**
 * [WEB-HK-016] Forçage et levée de forçage de l'état d'un sentier par
 * l'administration (`SPEC-ADMIN-01`, `SPEC-TRAIL-04`, `ADR-004`).
 *
 * @packageDocumentation
 */
import type {
  DemandeForcage,
  Forcage,
} from "@meteosport/shared/types/admin.types.js";
import { useCallback, useState } from "react";

import {
  forcerEtatSentier,
  type ReponseRetraitForcage,
  retirerForcageSentier,
} from "../api/admin.api.js";
import type { EchecHttp, ResultatHttp } from "../types/http.types.js";

/** Interface publique retournée par `useAdminTrailStatus`. */
export interface EtatHookForcageSentier {
  /** Indique si une opération de forçage ou de retrait est en cours. */
  readonly isEnCours: boolean;
  /** Dernier forçage enregistré dans ce composant, ou `null`. */
  readonly dernierForcage: Forcage | null;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Pose ou met à jour un forçage sur le sentier ciblé. */
  readonly forcerSentier: (
    sentierId: string,
    corps: DemandeForcage,
  ) => Promise<ResultatHttp<Forcage>>;
  /** Lève le forçage en cours sur le sentier ciblé. */
  readonly leverForcage: (
    sentierId: string,
  ) => Promise<ResultatHttp<ReponseRetraitForcage>>;
}

/**
 * Extrait un message lisible d'un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecForcage(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook d'administration pour forcer ou rétablir l'état d'un sentier.
 *
 * @returns État d'avancement et actions de forçage.
 */
export function useAdminTrailStatus(): EtatHookForcageSentier {
  const [isEnCours, setIsEnCours] = useState(false);
  const [dernierForcage, setDernierForcage] = useState<Forcage | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const forcerSentier = useCallback(
    async (
      sentierId: string,
      corps: DemandeForcage,
    ): Promise<ResultatHttp<Forcage>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await forcerEtatSentier(sentierId, corps);
        if (resultat.ok) {
          setDernierForcage(resultat.donnees);
          return resultat;
        }
        setErreur(messageEchecForcage(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  const leverForcage = useCallback(
    async (sentierId: string): Promise<ResultatHttp<ReponseRetraitForcage>> => {
      setIsEnCours(true);
      setErreur(null);
      try {
        const resultat = await retirerForcageSentier(sentierId);
        if (resultat.ok) {
          setDernierForcage(null);
          return resultat;
        }
        setErreur(messageEchecForcage(resultat));
        return resultat;
      } finally {
        setIsEnCours(false);
      }
    },
    [],
  );

  return {
    isEnCours,
    dernierForcage,
    erreur,
    forcerSentier,
    leverForcage,
  };
}
