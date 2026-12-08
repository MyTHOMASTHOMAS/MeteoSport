/**
 * [WEB-STO-001] Fabrique de magasin en mémoire compatible avec
 * `useSyncExternalStore` (`SPEC-ARCH-06` AC-3, `ADR-006`).
 * Aucun stockage navigateur n'est utilisé : recharger la page efface l'état.
 *
 * @packageDocumentation
 */

/** Contrat d'un magasin réactif en mémoire de la page. */
export interface MagasinMemoire<T> {
  /** Retourne l'instantané courant de l'état (référence stable tant qu'inchangé). */
  readonly getSnapshot: () => T;
  /** Abonne un écouteur aux changements d'état et retourne la fonction de désabonnement. */
  readonly subscribe: (ecouteur: () => void) => () => void;
  /** Remplace l'état courant et notifie les abonnés si la référence change. */
  readonly definir: (prochain: T) => void;
  /** Calcule le prochain état à partir de l'état courant. */
  readonly mettreAJour: (modificateur: (courant: T) => T) => void;
  /** Réinitialise le magasin à son état initial. */
  readonly reinitialiser: () => void;
}

/**
 * Crée un magasin en mémoire compatible avec `React.useSyncExternalStore`.
 *
 * @param etatInitial - État initial figé du magasin.
 * @returns Magasin réactif en mémoire sans effet de bord à l'import.
 */
export function creerMagasin<T>(etatInitial: T): MagasinMemoire<T> {
  let etat = etatInitial;
  const ecouteurs = new Set<() => void>();

  const notifier = (): void => {
    for (const ecouteur of ecouteurs) {
      ecouteur();
    }
  };

  const getSnapshot = (): T => etat;

  const subscribe = (ecouteur: () => void): (() => void) => {
    ecouteurs.add(ecouteur);
    return (): void => {
      ecouteurs.delete(ecouteur);
    };
  };

  const definir = (prochain: T): void => {
    if (Object.is(etat, prochain)) {
      return;
    }
    etat = prochain;
    notifier();
  };

  const mettreAJour = (modificateur: (courant: T) => T): void => {
    definir(modificateur(etat));
  };

  const reinitialiser = (): void => {
    definir(etatInitial);
  };

  return Object.freeze({
    getSnapshot,
    subscribe,
    definir,
    mettreAJour,
    reinitialiser,
  });
}
