/**
 * [WEB-LIB-008] Connecteur de capture de l'invite d'installation sur l'écran d'accueil
 * (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */

/** Évènement navigateur `beforeinstallprompt` émis par les navigateurs Chromium. */
export interface EvenementInviteInstallation extends Event {
  /** Déclenche la boîte de dialogue native d'installation. */
  prompt(): Promise<void>;
  /** Promesse résolue avec le choix de l'utilisateur. */
  readonly userChoice: Promise<{ readonly outcome: "accepted" | "dismissed" }>;
}

/** Rappels de notification pour le service d'installation. */
export interface CallbacksInviteInstallation {
  /** Appelé lorsqu'une invite native `beforeinstallprompt` est disponible. */
  readonly onInviteDisponible: (evenement: EvenementInviteInstallation) => void;
  /** Appelé lorsque l'application vient d'être installée. */
  readonly onApplicationInstallee: () => void;
}

/**
 * Indique si l'application s'exécute déjà en mode autonome (installée sur l'écran d'accueil).
 *
 * @returns `true` si le mode d'affichage est `standalone`.
 */
export function estModeStandalone(): boolean {
  if (typeof window === "undefined") {
    return false;
  }
  const hasMatchMediaStandalone =
    typeof window.matchMedia === "function" &&
    window.matchMedia("(display-mode: standalone)").matches;
  const nav = window.navigator as Navigator & { readonly standalone?: boolean };
  return hasMatchMediaStandalone || nav.standalone === true;
}

/**
 * Détecte de façon heuristique un navigateur iOS (qui requiert l'aide manuelle « Sur l'écran d'accueil »).
 *
 * @returns `true` si l'agent utilisateur correspond à iOS / iPadOS.
 */
export function estNavigateurIos(): boolean {
  if (typeof navigator === "undefined") {
    return false;
  }
  return /iPad|iPhone|iPod/iu.test(navigator.userAgent);
}

/**
 * Abonne le service d'installation aux évènements `beforeinstallprompt` et `appinstalled`.
 *
 * @param callbacks - Fonctions de rappel déclenchées par le navigateur.
 * @returns Fonction de désabonnement.
 */
export function observerInviteInstallation(
  callbacks: CallbacksInviteInstallation,
): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const gererBeforeInstallPrompt = (event: Event): void => {
    event.preventDefault();
    if ("prompt" in event && "userChoice" in event) {
      callbacks.onInviteDisponible(event as EvenementInviteInstallation);
    }
  };

  const gererAppInstalled = (): void => {
    callbacks.onApplicationInstallee();
  };

  window.addEventListener("beforeinstallprompt", gererBeforeInstallPrompt);
  window.addEventListener("appinstalled", gererAppInstalled);

  return () => {
    window.removeEventListener("beforeinstallprompt", gererBeforeInstallPrompt);
    window.removeEventListener("appinstalled", gererAppInstalled);
  };
}
