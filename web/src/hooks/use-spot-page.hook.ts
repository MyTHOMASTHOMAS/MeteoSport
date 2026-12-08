/**
 * [WEB-HK-013] Chargement de la fiche détaillée d'un spot de pêche
 * (`SPEC-PECHE-03`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { PageSpotComplete } from "@meteosport/shared/types/fishing.types.js";
import { useCallback, useEffect, useState } from "react";

import { lirePageSpot } from "../api/fishing.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import type { EchecHttp } from "../types/http.types.js";
import type { EtatVue } from "../types/view-state.types.js";

/** Interface publique retournée par `useSpotPage`. */
export interface EtatHookPageSpot {
  /** État de la vue (`chargement`, `pret`, `erreur`). */
  readonly etat: EtatVue<PageSpotComplete>;
  /** Relance manuellement le chargement de la fiche spot. */
  readonly recharger: () => Promise<void>;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecSpot(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook chargeant la fiche détaillée d'un spot de pêche par son identifiant.
 *
 * @param spotId - Identifiant du spot à consulter.
 * @returns État de vue de la page spot et action de rechargement.
 */
export function useSpotPage(
  spotId: string | null | undefined,
): EtatHookPageSpot {
  const [etat, setEtat] = useState<EtatVue<PageSpotComplete>>({
    statut: "chargement",
  });

  const charger = useCallback(
    async (cibleId: string, isActif: () => boolean): Promise<void> => {
      setEtat({ statut: "chargement" });
      const resultat = await lirePageSpot(cibleId);
      if (!isActif()) {
        return;
      }
      if (resultat.ok) {
        setEtat({ statut: "pret", donnees: resultat.donnees });
        return;
      }
      setEtat({ statut: "erreur", message: messageEchecSpot(resultat) });
    },
    [],
  );

  useEffect(() => {
    if (!spotId) {
      setEtat({ statut: "erreur", message: "Spot de pêche non précisé." });
      return;
    }
    let isActif = true;
    void charger(spotId, () => isActif);
    return () => {
      isActif = false;
    };
  }, [spotId, charger]);

  const recharger = useCallback(async (): Promise<void> => {
    if (!spotId) {
      setEtat({ statut: "erreur", message: "Spot de pêche non précisé." });
      return;
    }
    await charger(spotId, () => true);
  }, [spotId, charger]);

  return {
    etat,
    recharger,
  };
}
