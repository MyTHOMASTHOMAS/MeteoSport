/**
 * [WEB-TYP-001] Types d'état d'un écran de l'interface (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */

/** État d'un écran asynchrone : chargement, prêt avec données, ou erreur métier. */
export type EtatVue<T> =
  | { readonly statut: 'chargement' }
  | { readonly statut: 'pret'; readonly donnees: T }
  | { readonly statut: 'erreur'; readonly message: string };
