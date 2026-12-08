/**
 * [WEB-HK-019] Disponibilité et déclenchement de l'invite d'installation PWA
 * sur l'écran d'accueil, lus par `useSyncExternalStore` sur `WEB-SVC-004`
 * (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';

import {
  abonnerInstallation,
  declencherInstallation,
  initialiserInstallationPwa,
  obtenirEtatInstallation,
} from '../services/installation.service.js';

/** Interface publique retournée par `useInstallPrompt`. */
export interface EtatHookInstallation {
  /** Indique si le navigateur propose l'invite native `beforeinstallprompt`. */
  readonly isInstallable: boolean;
  /** Indique si l'application est déjà installée ou en mode `standalone`. */
  readonly isInstallee: boolean;
  /** Indique si l'appareil utilise iOS / iPadOS (aide manuelle dédiée). */
  readonly isIos: boolean;
  /** Indique si une mise à jour du Service Worker est prête. */
  readonly isMiseAJourDisponible: boolean;
  /** Déclenche l'invite native d'installation et retourne `true` si acceptée. */
  readonly installer: () => Promise<boolean>;
}

/**
 * Hook observant l'état d'installation PWA et exposant l'action d'installation.
 *
 * @returns État d'installation courant et action `installer`.
 */
export function useInstallPrompt(): EtatHookInstallation {
  const etat = useSyncExternalStore(
    abonnerInstallation,
    obtenirEtatInstallation,
    obtenirEtatInstallation,
  );

  useEffect(() => {
    return initialiserInstallationPwa();
  }, []);

  const installer = useCallback((): Promise<boolean> => {
    return declencherInstallation();
  }, []);

  return {
    isInstallable: etat.isInstallable,
    isInstallee: etat.isInstallee,
    isIos: etat.isIos,
    isMiseAJourDisponible: etat.isMiseAJourDisponible,
    installer,
  };
}
