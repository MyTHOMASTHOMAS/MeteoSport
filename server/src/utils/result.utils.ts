/**
 * [SRV-UTL-001] Type résultat succès / échec et constructeurs, pour les
 * fonctions qui renvoient un motif au lieu de lever une exception
 * (`SPEC-ARCH-08`). Fonctions pures, résultats figés.
 *
 * @packageDocumentation
 */

/** Issue réussie portant une valeur. */
export type Succes<T> = {
  /** Discriminant : `true` pour un succès. */
  readonly ok: true;
  /** Valeur produite. */
  readonly valeur: T;
};

/** Issue en échec portant un motif. */
export type Echec<E> = {
  /** Discriminant : `false` pour un échec. */
  readonly ok: false;
  /** Motif de l'échec. */
  readonly motif: E;
};

/** Résultat discriminé par `ok`. */
export type Resultat<T, E> = Succes<T> | Echec<E>;

/**
 * Construit un succès figé.
 *
 * @param valeur - Valeur produite.
 * @returns Le succès portant la valeur.
 */
export function succes<T>(valeur: T): Succes<T> {
  return Object.freeze({ ok: true, valeur });
}

/**
 * Construit un échec figé.
 *
 * @param motif - Motif de l'échec.
 * @returns L'échec portant le motif.
 */
export function echec<E>(motif: E): Echec<E> {
  return Object.freeze({ ok: false, motif });
}

/**
 * Indique si un résultat est un succès.
 *
 * @param resultat - Résultat à tester.
 * @returns `true` si le résultat est un succès.
 */
export function isSucces<T, E>(
  resultat: Resultat<T, E>,
): resultat is Succes<T> {
  return resultat.ok;
}

/**
 * Indique si un résultat est un échec.
 *
 * @param resultat - Résultat à tester.
 * @returns `true` si le résultat est un échec.
 */
export function isEchec<T, E>(resultat: Resultat<T, E>): resultat is Echec<E> {
  return !resultat.ok;
}

/**
 * Transforme la valeur d'un succès ; un échec est renvoyé tel quel.
 *
 * @param resultat - Résultat source.
 * @param transformer - Transformation pure de la valeur.
 * @returns Le résultat transformé.
 */
export function transformerSucces<T, U, E>(
  resultat: Resultat<T, E>,
  transformer: (valeur: T) => U,
): Resultat<U, E> {
  if (!resultat.ok) {
    return resultat;
  }
  return succes(transformer(resultat.valeur));
}
