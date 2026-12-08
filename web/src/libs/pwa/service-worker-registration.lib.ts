/**
 * [WEB-LIB-007] Enregistrement du Service Worker compilé par `vite-plugin-pwa`
 * (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */
import { registerSW } from 'virtual:pwa-register';

/** Rappels optionnels du cycle de vie du Service Worker. */
export interface CallbacksServiceWorker {
  /** Appelé lorsqu'une nouvelle version de la coquille est disponible. */
  readonly onNeedRefresh?: () => void;
  /** Appelé lorsque la coquille est prête pour l'écran hors connexion. */
  readonly onOfflineReady?: () => void;
  /** Appelé en cas d'échec d'enregistrement du Service Worker. */
  readonly onRegisterError?: (erreur: unknown) => void;
}

/**
 * Enregistre le Service Worker applicatif de manière sûre et idempotente.
 *
 * @param callbacks - Rappels optionnels de cycle de vie Workbox.
 * @returns Fonction de mise à jour manuelle du Service Worker.
 */
export function enregistrerServiceWorker(
  callbacks: CallbacksServiceWorker = {},
): (shouldReloadPage?: boolean) => Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => Promise.resolve();
  }

  return registerSW({
    immediate: true,
    onNeedRefresh: callbacks.onNeedRefresh,
    onOfflineReady: callbacks.onOfflineReady,
    onRegisterError: callbacks.onRegisterError,
  });
}
