/**
 * @pendingAudit Chargement des activités et de l'historique des forçages pour
 * l'administration (`ECR-ADM-02`, `ECR-ADM-03`, `ECR-ADM-04`).
 *
 * @packageDocumentation
 */
import type { ActivitesAdmin, Forcage } from '@meteosport/shared/types/admin.types.js';
import { useCallback, useEffect, useState } from 'react';

import { lireHistoriqueForcages, listerActivitesAdmin } from '../api/admin.api.js';

/** État retourné par {@link useAdminActivities}. */
export interface EtatHookActivitesAdmin {
  /** Activités chargées, `null` tant qu'elles ne le sont pas. */
  readonly activites: ActivitesAdmin | null;
  /** Message d'échec du chargement. */
  readonly erreur: string | null;
  /** Relit les activités après une action. */
  readonly recharger: () => Promise<void>;
}

/**
 * Charge les sentiers et les spots du référentiel.
 *
 * @returns Activités, erreur et rechargement.
 */
export function useAdminActivities(): EtatHookActivitesAdmin {
  const [activites, setActivites] = useState<ActivitesAdmin | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  const recharger = useCallback(async (): Promise<void> => {
    const resultat = await listerActivitesAdmin();
    if (resultat.ok) {
      setActivites(resultat.donnees);
      setErreur(null);
      return;
    }
    setErreur('Impossible de charger les sentiers et les spots.');
  }, []);

  useEffect(() => {
    void recharger();
  }, [recharger]);

  return { activites, erreur, recharger };
}

/**
 * Charge l'historique des forçages d'un sentier.
 *
 * @param sentierId - Identifiant du sentier.
 * @param version - Change après chaque action pour relire l'historique.
 * @returns Forçages, du plus récent au plus ancien.
 */
export function useForcingHistory(sentierId: string, version: number): readonly Forcage[] {
  const [forcages, setForcages] = useState<readonly Forcage[]>([]);

  useEffect(() => {
    let isActif = true;
    void lireHistoriqueForcages(sentierId).then((resultat) => {
      if (isActif && resultat.ok) {
        setForcages(resultat.donnees.forcages);
      }
    });
    return () => {
      isActif = false;
    };
  }, [sentierId, version]);

  return forcages;
}
