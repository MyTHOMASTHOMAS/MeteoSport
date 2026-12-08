/**
 * [WEB-SVC-002] Service observable de connectivité (`SPEC-ARCH-06` AC-2,
 * `REQ-109`, `ADR-006`).
 * Expose un abonnement `subscribe` / `getSnapshot` compatible avec
 * `useSyncExternalStore` sans dépendre de `stores/`.
 *
 * @packageDocumentation
 */
import {
  CHEMIN_SONDE_SANTE,
  STATUTS_SERVICE_INDISPONIBLE,
} from "../config/http.config.js";
import { executerRequeteTransport } from "../libs/http/fetch-transport.lib.js";
import {
  abonnerChangementReseau,
  estNavigateurEnLigne,
} from "../libs/network/network-status.lib.js";
import type {
  EtatConnectivite,
  StatutConnectivite,
} from "../types/connectivity.types.js";
import { obtenirConfigWeb } from "./config.service.js";

let etatCourant: EtatConnectivite | null = null;

const ecouteurs = new Set<() => void>();
let dernierAppelRetry: (() => Promise<unknown>) | null = null;

/**
 * Notifie tous les abonnés `useSyncExternalStore` d'une évolution d'état.
 */
function notifierEcouteurs(): void {
  for (const ecouteur of ecouteurs) {
    ecouteur();
  }
}

/**
 * Met à jour le statut de connectivité courant s'il a changé ou si un contrôle
 * vient d'aboutir.
 *
 * @param statut - Nouveau statut de connectivité.
 * @param isControleEffectue - Indique si l'horodatage de contrôle doit être actualisé.
 */
function mettreAJourStatut(
  statut: StatutConnectivite,
  isControleEffectue: boolean,
): void {
  const courant = obtenirEtatConnectivite();
  const dernierControleIso = isControleEffectue
    ? new Date().toISOString()
    : courant.dernierControleIso;

  if (
    courant.statut === statut &&
    courant.dernierControleIso === dernierControleIso
  ) {
    return;
  }

  etatCourant = Object.freeze({
    statut,
    dernierControleIso,
  });
  notifierEcouteurs();
}

/**
 * Abonne un composant ou hook à l'état de connectivité (`useSyncExternalStore`).
 *
 * @param ecouteur - Fonction de rappel appelée à chaque changement d'état.
 * @returns Fonction de désabonnement.
 */
export function abonnerConnectivite(ecouteur: () => void): () => void {
  ecouteurs.add(ecouteur);
  return () => {
    ecouteurs.delete(ecouteur);
  };
}

/**
 * Retourne l'instantané courant de l'état de connectivité (`useSyncExternalStore`).
 *
 * @returns État immuable courant de connectivité.
 */
export function obtenirEtatConnectivite(): EtatConnectivite {
  if (etatCourant === null) {
    etatCourant = Object.freeze({
      statut: estNavigateurEnLigne() ? "en_ligne" : "hors_connexion",
      dernierControleIso: null,
    });
  }
  return etatCourant;
}

/**
 * Signale que le client HTTP a reçu une réponse valide du backend.
 *
 * @returns Aucune valeur.
 */
export function signalerEnLigne(): void {
  mettreAJourStatut("en_ligne", true);
}

/**
 * Signale une coupure réseau avérée (échec de transport `fetch` sans réponse).
 *
 * @returns Aucune valeur.
 */
export function signalerHorsConnexion(): void {
  mettreAJourStatut("hors_connexion", true);
}

/**
 * Signale une indisponibilité du backend (`502`, `504` ou délai dépassé).
 *
 * @returns Aucune valeur.
 */
export function signalerServiceIndisponible(): void {
  mettreAJourStatut("service_indisponible", true);
}

/**
 * Enregistre la dernière action réseau échouée pour permettre sa relance via `reessayer()`.
 *
 * @param action - Fonction asynchrone à réexécuter lors de la reprise.
 * @returns Aucune valeur.
 */
export function enregistrerActionReessai(action: () => Promise<unknown>): void {
  dernierAppelRetry = action;
}

/**
 * Interroge la sonde légère `GET /api/sante` et met à jour l'état de connectivité.
 *
 * @returns `true` si le backend a répondu avec un statut HTTP `2xx`.
 */
export async function verifierSante(): Promise<boolean> {
  const config = obtenirConfigWeb();
  const resultat = await executerRequeteTransport({
    url: CHEMIN_SONDE_SANTE,
    methode: "GET",
    delaiMaxMs: config.delaiMaxRequeteMs,
    formatReponse: "json",
  });

  if (resultat.type === "erreur_reseau") {
    signalerHorsConnexion();
    return false;
  }

  if (
    resultat.type === "delai_depasse" ||
    STATUTS_SERVICE_INDISPONIBLE.includes(resultat.statut)
  ) {
    signalerServiceIndisponible();
    return false;
  }

  if (resultat.statut >= 200 && resultat.statut < 300) {
    signalerEnLigne();
    return true;
  }

  signalerServiceIndisponible();
  return false;
}

/**
 * Relance la vérification de santé (`GET /api/sante`) et, en cas de succès,
 * réexécute le dernier appel bloqué si disponible.
 *
 * @returns `true` si la connexion au serveur est rétablie.
 */
export async function reessayer(): Promise<boolean> {
  const isOk = await verifierSante();
  if (!isOk) {
    return false;
  }
  if (dernierAppelRetry !== null) {
    const action = dernierAppelRetry;
    dernierAppelRetry = null;
    await action();
  }
  return true;
}

/**
 * Initialise la surveillance des évènements réseau `online` / `offline` du navigateur.
 * Sur `online`, vérifie `GET /api/sante` et déclenche `onReprise` si le serveur répond.
 *
 * @param onReprise - Rappel optionnel exécuté après rétablissement confirmé.
 * @returns Fonction de nettoyage des écouteurs.
 */
export function initialiserSurveillanceReseau(
  onReprise?: () => void,
): () => void {
  return abonnerChangementReseau((isEnLigne) => {
    if (!isEnLigne) {
      signalerHorsConnexion();
      return;
    }
    void verifierSante().then((isOk) => {
      if (isOk && onReprise !== undefined) {
        onReprise();
      }
    });
  });
}
