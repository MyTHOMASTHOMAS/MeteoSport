/**
 * [WEB-HK-006] État de connectivité courant lu par `useSyncExternalStore` sur
 * `WEB-SVC-002` et action `reessayer()` (`SPEC-ARCH-06` AC-2, `REQ-109`).
 *
 * @packageDocumentation
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

import {
  abonnerConnectivite,
  initialiserSurveillanceReseau,
  obtenirEtatConnectivite,
  reessayer as reessayerService,
  verifierSante as verifierSanteService,
} from "../services/connectivity.service.js";
import type { StatutConnectivite } from "../types/connectivity.types.js";

/** Interface publique retournée par `useConnectivity`. */
export interface EtatHookConnectivite {
  /** Statut courant (`en_ligne`, `hors_connexion`, `service_indisponible`). */
  readonly statut: StatutConnectivite;
  /** Horodatage ISO du dernier contrôle effectué, ou `null`. */
  readonly dernierControleIso: string | null;
  /** Indique si l'application est en ligne et le serveur joignable. */
  readonly isEnLigne: boolean;
  /** Indique si le navigateur est hors connexion ou sans réponse réseau. */
  readonly isHorsConnexion: boolean;
  /** Indique si le serveur est temporairement indisponible (`502`/`504`/délai). */
  readonly isServiceIndisponible: boolean;
  /** Indique si une tentative de reconnexion est en cours. */
  readonly isVerificationEnCours: boolean;
  /** Relance la sonde santé et réexécute le dernier appel bloqué si disponible. */
  readonly reessayer: () => Promise<boolean>;
  /** Vérifie la disponibilité du backend via `GET /api/sante`. */
  readonly verifierSante: () => Promise<boolean>;
}

/**
 * Hook observant l'état de connectivité et permettant la reprise après coupure.
 *
 * @param onReprise - Rappel optionnel déclenché lorsque l'évènement `online` confirme la reprise.
 * @returns État courant de connectivité et actions de reprise.
 */
export function useConnectivity(onReprise?: () => void): EtatHookConnectivite {
  const etat = useSyncExternalStore(
    abonnerConnectivite,
    obtenirEtatConnectivite,
    obtenirEtatConnectivite,
  );
  const [isVerificationEnCours, setIsVerificationEnCours] = useState(false);

  useEffect(() => {
    return initialiserSurveillanceReseau(onReprise);
  }, [onReprise]);

  const reessayer = useCallback(async (): Promise<boolean> => {
    setIsVerificationEnCours(true);
    try {
      return await reessayerService();
    } finally {
      setIsVerificationEnCours(false);
    }
  }, []);

  const verifierSante = useCallback(async (): Promise<boolean> => {
    setIsVerificationEnCours(true);
    try {
      return await verifierSanteService();
    } finally {
      setIsVerificationEnCours(false);
    }
  }, []);

  return {
    statut: etat.statut,
    dernierControleIso: etat.dernierControleIso,
    isEnLigne: etat.statut === "en_ligne",
    isHorsConnexion: etat.statut === "hors_connexion",
    isServiceIndisponible: etat.statut === "service_indisponible",
    isVerificationEnCours,
    reessayer,
    verifierSante,
  };
}
