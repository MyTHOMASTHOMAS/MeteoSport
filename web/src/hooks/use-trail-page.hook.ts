/**
 * [WEB-HK-010] Chargement de la fiche détaillée d'un sentier
 * (`SPEC-TRAIL-08`, `REQ-026`, `ADR-007`).
 *
 * @packageDocumentation
 */
import type { PageSentier } from "@meteosport/shared/types/referential.types.js";
import { useCallback, useEffect, useState } from "react";

import { lirePageSentier } from "../api/trail.api.js";
import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
} from "../constants/labels.constants.js";
import type { EchecHttp } from "../types/http.types.js";
import type { EtatVue } from "../types/view-state.types.js";

/** Interface publique retournée par `useTrailPage`. */
export interface EtatHookPageSentier {
  /** État de la vue (`chargement`, `pret`, `erreur`). */
  readonly etat: EtatVue<PageSentier>;
  /** Relance manuellement le chargement de la fiche sentier. */
  readonly recharger: () => Promise<void>;
}

/**
 * Extrait un message utilisateur lisible depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecSentier(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return `${LABEL_HORS_CONNEXION}. ${LABEL_RECONNECTER}`;
  }
  return echec.message;
}

/**
 * Hook chargeant la fiche détaillée d'un sentier par son identifiant.
 *
 * @param sentierId - Identifiant du sentier à afficher.
 * @returns État de vue de la page sentier et action de rechargement.
 */
export function useTrailPage(
  sentierId: string | null | undefined,
): EtatHookPageSentier {
  const [etat, setEtat] = useState<EtatVue<PageSentier>>({
    statut: "chargement",
  });

  const charger = useCallback(
    async (cibleId: string, isActif: () => boolean): Promise<void> => {
      setEtat({ statut: "chargement" });
      const resultat = await lirePageSentier(cibleId);
      if (!isActif()) {
        return;
      }
      if (resultat.ok) {
        setEtat({ statut: "pret", donnees: resultat.donnees });
        return;
      }
      setEtat({ statut: "erreur", message: messageEchecSentier(resultat) });
    },
    [],
  );

  useEffect(() => {
    if (!sentierId) {
      setEtat({ statut: "erreur", message: "Sentier non précisé." });
      return;
    }
    let isActif = true;
    void charger(sentierId, () => isActif);
    return () => {
      isActif = false;
    };
  }, [sentierId, charger]);

  const recharger = useCallback(async (): Promise<void> => {
    if (!sentierId) {
      setEtat({ statut: "erreur", message: "Sentier non précisé." });
      return;
    }
    await charger(sentierId, () => true);
  }, [sentierId, charger]);

  return {
    etat,
    recharger,
  };
}
