/**
 * [WEB-SVC-004] Service d'enregistrement du Service Worker et d'installation sur
 * l'écran d'accueil (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 * Expose un abonnement `subscribe` / `getSnapshot` compatible avec
 * `useSyncExternalStore` sans dépendre de `stores/`.
 *
 * @packageDocumentation
 */
import {
  estModeStandalone,
  estNavigateurIos,
  type EvenementInviteInstallation,
  observerInviteInstallation,
} from '../libs/pwa/install-prompt.lib.js';
import { enregistrerServiceWorker } from '../libs/pwa/service-worker-registration.lib.js';

/** État observable de l'installation PWA et du cycle Service Worker. */
export interface EtatInstallation {
  /** Indique si le navigateur propose l'invite native `beforeinstallprompt`. */
  readonly isInstallable: boolean;
  /** Indique si l'application est déjà installée ou en mode `standalone`. */
  readonly isInstallee: boolean;
  /** Indique si l'appareil utilise iOS / iPadOS (aide manuelle dédiée). */
  readonly isIos: boolean;
  /** Indique si une mise à jour du Service Worker est prête. */
  readonly isMiseAJourDisponible: boolean;
}

let etatInstallation: EtatInstallation | null = null;

let inviteCapturee: EvenementInviteInstallation | null = null;
const ecouteurs = new Set<() => void>();

/**
 * Notifie les abonnés `useSyncExternalStore` d'un changement d'état d'installation.
 */
function notifierEcouteurs(): void {
  for (const ecouteur of ecouteurs) {
    ecouteur();
  }
}

/**
 * Met à jour de façon immuable une partie de l'état d'installation.
 *
 * @param partiel - Champs à mettre à jour.
 */
function mettreAJourEtat(partiel: Partial<EtatInstallation>): void {
  const courant = obtenirEtatInstallation();
  etatInstallation = Object.freeze({
    ...courant,
    ...partiel,
  });
  notifierEcouteurs();
}

/**
 * Abonne un composant ou hook à l'état d'installation PWA (`useSyncExternalStore`).
 *
 * @param ecouteur - Fonction de rappel appelée à chaque mise à jour.
 * @returns Fonction de désabonnement.
 */
export function abonnerInstallation(ecouteur: () => void): () => void {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
}

/**
 * Retourne l'instantané courant de l'état d'installation (`useSyncExternalStore`).
 *
 * @returns État immuable courant de l'installation.
 */
export function obtenirEtatInstallation(): EtatInstallation {
  if (etatInstallation === null) {
    etatInstallation = Object.freeze({
      isInstallable: false,
      isInstallee: estModeStandalone(),
      isIos: estNavigateurIos(),
      isMiseAJourDisponible: false,
    });
  }
  return etatInstallation;
}

/**
 * Enregistre le Service Worker et commence l'écoute de l'invite d'installation.
 *
 * @returns Fonction de nettoyage des écouteurs d'installation.
 */
export function initialiserInstallationPwa(): () => void {
  enregistrerServiceWorker({
    onNeedRefresh: () => {
      mettreAJourEtat({ isMiseAJourDisponible: true });
    },
  });

  return observerInviteInstallation({
    onInviteDisponible: (evenement) => {
      inviteCapturee = evenement;
      mettreAJourEtat({ isInstallable: true });
    },
    onApplicationInstallee: () => {
      inviteCapturee = null;
      mettreAJourEtat({ isInstallable: false, isInstallee: true });
    },
  });
}

/**
 * Déclenche l'invite native d'installation sur l'écran d'accueil si disponible.
 *
 * @returns `true` si l'utilisateur a accepté l'installation, `false` sinon.
 */
export async function declencherInstallation(): Promise<boolean> {
  if (inviteCapturee === null) {
    return false;
  }
  const invite = inviteCapturee;
  inviteCapturee = null;
  await invite.prompt();
  const choix = await invite.userChoice;
  const isAccepte = choix.outcome === 'accepted';
  mettreAJourEtat({
    isInstallable: false,
    isInstallee: isAccepte ? true : obtenirEtatInstallation().isInstallee,
  });
  return isAccepte;
}
