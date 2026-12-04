/**
 * [WEB-HK-011] Chargement des prévisions météo sur 3 jours d'une zone
 * (`SPEC-METEO-03`, `SPEC-METEO-06`, `ADR-005`).
 *
 * @packageDocumentation
 */
import type { PrevisionsZone } from "@meteosport/shared/types/weather.types.js";
import { useCallback, useEffect, useState } from "react";

import { lirePrevisionsZone } from "../api/weather.api.js";
import type { EchecHttp } from "../types/http.types.js";
import type { EtatVue } from "../types/view-state.types.js";

/** Interface publique retournée par `useZoneForecast`. */
export interface EtatHookPrevisionsZone {
  /** État de la vue (`chargement`, `pret`, `erreur`). */
  readonly etat: EtatVue<PrevisionsZone>;
  /** Relance manuellement le chargement des prévisions de la zone. */
  readonly recharger: () => Promise<void>;
}

/**
 * Extrait un message lisible depuis un échec HTTP de lecture des prévisions.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message utilisateur.
 */
function messageEchecPrevisions(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook chargeant les prévisions météo sur 3 jours pour la zone demandée.
 *
 * @param zoneId - Identifiant de la zone météo à consulter.
 * @returns État de vue des prévisions et action de rechargement.
 */
export function useZoneForecast(
  zoneId: string | null | undefined,
): EtatHookPrevisionsZone {
  const [etat, setEtat] = useState<EtatVue<PrevisionsZone>>({
    statut: "chargement",
  });

  const charger = useCallback(
    async (cibleZoneId: string, isActif: () => boolean): Promise<void> => {
      setEtat({ statut: "chargement" });
      const resultat = await lirePrevisionsZone(cibleZoneId);
      if (!isActif()) {
        return;
      }
      if (resultat.ok) {
        setEtat({ statut: "pret", donnees: resultat.donnees });
        return;
      }
      setEtat({ statut: "erreur", message: messageEchecPrevisions(resultat) });
    },
    [],
  );

  useEffect(() => {
    if (!zoneId) {
      setEtat({ statut: "erreur", message: "Zone météo non précisée." });
      return;
    }
    let isActif = true;
    void charger(zoneId, () => isActif);
    return () => {
      isActif = false;
    };
  }, [zoneId, charger]);

  const recharger = useCallback(async (): Promise<void> => {
    if (!zoneId) {
      setEtat({ statut: "erreur", message: "Zone météo non précisée." });
      return;
    }
    await charger(zoneId, () => true);
  }, [zoneId, charger]);

  return {
    etat,
    recharger,
  };
}
