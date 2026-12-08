/**
 * @pendingAudit Chargement des repères de saisie trail (`ECR-TRAIL-01`,
 * `ECR-TRAIL-02`) : points de départ connus et parcours pilotes.
 *
 * @packageDocumentation
 */
import type { ReperesTrail } from '@meteosport/shared/types/referential.types.js';
import { useEffect, useState } from 'react';

import { lireReperesTrail } from '../api/trail.api.js';

/**
 * Charge les repères de saisie trail à l'ouverture de l'écran.
 *
 * @returns `null` pendant le chargement ou en cas d'échec : la saisie reste libre.
 */
export function useTrailLandmarks(): ReperesTrail | null {
  const [reperes, setReperes] = useState<ReperesTrail | null>(null);

  useEffect(() => {
    let isActif = true;
    void lireReperesTrail().then((resultat) => {
      if (isActif && resultat.ok) {
        setReperes(resultat.donnees);
      }
    });
    return () => {
      isActif = false;
    };
  }, []);

  return reperes;
}
