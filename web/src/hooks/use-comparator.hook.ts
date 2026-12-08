/**
 * [WEB-HK-014] Envoi de la demande et affichage du résultat du comparateur
 * trail / pêche (`SPEC-COMP-01..03`, `ADR-008`).
 *
 * @packageDocumentation
 */
import type {
  DemandeComparateur,
  ResultatComparateur,
} from '@meteosport/shared/types/comparator.types.js';
import { useCallback, useState } from 'react';

import { comparerActivites } from '../api/comparator.api.js';
import { LABEL_HORS_CONNEXION, LABEL_RECONNECTER } from '../constants/labels.constants.js';
import { fishingSearchStore } from '../stores/fishing-search.store.js';
import type { EchecHttp, ResultatHttp } from '../types/http.types.js';

/** Interface publique retournée par `useComparator`. */
export interface EtatHookComparateur {
  /** Dernière demande envoyée au comparateur. */
  readonly derniereDemande: DemandeComparateur | null;
  /** Dernier résultat de comparaison reçu. */
  readonly resultat: ResultatComparateur | null;
  /** Indique si une comparaison est en cours. */
  readonly isChargement: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Lance la comparaison trail / pêche pour le créneau saisi. */
  readonly comparer: (demande: DemandeComparateur) => Promise<ResultatHttp<ResultatComparateur>>;
  /** Réinitialise le résultat et l'erreur courante du comparateur. */
  readonly reinitialiser: () => void;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecComparateur(echec: EchecHttp): string {
  if (echec.type === 'hors_connexion') {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook gérant l'appel et l'état du comparateur d'activités trail et pêche.
 *
 * @returns État du comparateur et actions associées.
 */
export function useComparator(): EtatHookComparateur {
  const [derniereDemande, setDerniereDemande] = useState<DemandeComparateur | null>(null);
  const [resultat, setResultat] = useState<ResultatComparateur | null>(null);
  const [isChargement, setIsChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const comparer = useCallback(
    async (demande: DemandeComparateur): Promise<ResultatHttp<ResultatComparateur>> => {
      setIsChargement(true);
      setErreur(null);
      setDerniereDemande(demande);
      // Départ et temps repris par la recherche pêche (`ECR-TRANS-01`).
      fishingSearchStore.mettreAJour({ demande, recommandation: null });
      try {
        const reponse = await comparerActivites(demande);
        if (reponse.ok) {
          setResultat(reponse.donnees);
          return reponse;
        }
        setErreur(messageEchecComparateur(reponse));
        return reponse;
      } finally {
        setIsChargement(false);
      }
    },
    [],
  );

  const reinitialiser = useCallback((): void => {
    setDerniereDemande(null);
    setResultat(null);
    setErreur(null);
  }, []);

  return {
    derniereDemande,
    resultat,
    isChargement,
    erreur,
    comparer,
    reinitialiser,
  };
}
