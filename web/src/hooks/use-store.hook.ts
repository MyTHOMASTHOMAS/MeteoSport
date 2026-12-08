/**
 * [WEB-HK-001] Abonnement réactif d'un composant ou hook à un magasin en mémoire
 * (`SPEC-ARCH-01`, `SPEC-ARCH-06` AC-3, `ADR-006`).
 *
 * @packageDocumentation
 */
import { useSyncExternalStore } from "react";

/** Contrat minimal d'un magasin lisible par `useSyncExternalStore`. */
export interface SourceMagasin<T> {
  /** Retourne l'instantané courant du magasin. */
  readonly getSnapshot: () => T;
  /** Abonne un écouteur aux mises à jour et retourne la fonction de désabonnement. */
  readonly subscribe: (ecouteur: () => void) => () => void;
}

/**
 * Abonne le composant courant à un magasin en mémoire sans stockage navigateur.
 *
 * @param magasin - Magasin exposant `subscribe` et `getSnapshot`.
 * @returns Instantané courant de l'état du magasin.
 */
export function useStore<T>(magasin: SourceMagasin<T>): T {
  return useSyncExternalStore(
    magasin.subscribe,
    magasin.getSnapshot,
    magasin.getSnapshot,
  );
}
