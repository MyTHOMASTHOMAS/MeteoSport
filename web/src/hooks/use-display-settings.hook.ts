/**
 * [WEB-HK-020] Chargement des réglages publics d'affichage (fonds de carte et
 * mentions des sources) (`SPEC-ARCH-06`, `SPEC-METEO-01`, `ADR-005`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { ReglagesAffichage } from "@meteosport/shared/types/public-settings.types.js";
import { useCallback, useEffect, useState } from "react";

import { lireReglagesAffichage } from "../api/settings.api.js";
import { settingsStore } from "../stores/settings.store.js";
import type { EchecHttp } from "../types/http.types.js";
import { useStore } from "./use-store.hook.js";

/** Interface publique retournée par `useDisplaySettings`. */
export interface EtatHookReglagesAffichage {
  /** Indique si les réglages ont déjà été chargés. */
  readonly charge: boolean;
  /** Fonds de carte et mentions des sources, ou `null`. */
  readonly reglages: ReglagesAffichage | null;
  /** Indique si un chargement est en cours. */
  readonly isChargement: boolean;
  /** Message d'erreur éventuel. */
  readonly erreur: string | null;
  /** Charge ou recharge les réglages depuis `/api/reglages-affichage`. */
  readonly chargerReglages: () => Promise<void>;
}

/**
 * Extrait un message utilisateur depuis un échec HTTP.
 *
 * @param echec - Issue HTTP en échec.
 * @returns Message lisible.
 */
function messageEchecReglages(echec: EchecHttp): string {
  if (echec.type === "hors_connexion") {
    return "Connexion réseau indisponible.";
  }
  return echec.message;
}

/**
 * Hook exposant les fonds de carte et les mentions des sources en mémoire.
 *
 * @returns Réglages d'affichage courants et action de chargement.
 */
export function useDisplaySettings(): EtatHookReglagesAffichage {
  const etatMagasin = useStore(settingsStore);
  const [isChargement, setIsChargement] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const chargerReglages = useCallback(async (): Promise<void> => {
    setIsChargement(true);
    setErreur(null);
    try {
      const resultat = await lireReglagesAffichage();
      if (resultat.ok) {
        settingsStore.definirReglages(resultat.donnees);
        return;
      }
      setErreur(messageEchecReglages(resultat));
    } finally {
      setIsChargement(false);
    }
  }, []);

  useEffect(() => {
    if (!etatMagasin.charge) {
      void chargerReglages();
    }
  }, [etatMagasin.charge, chargerReglages]);

  return {
    charge: etatMagasin.charge,
    reglages: etatMagasin.reglages,
    isChargement,
    erreur,
    chargerReglages,
  };
}
