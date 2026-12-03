/**
 * [SRV-UTL-002] Tri stable sur une copie, garant de l'indépendance des
 * résultats à l'ordre d'itération des données (`ADR-008` point 4,
 * `REQ-107`). La comparaison porte sur les unités de code UTF-16, jamais sur
 * la locale du processus : le même jeu d'entrée donne toujours le même ordre.
 *
 * @packageDocumentation
 */

/**
 * Compare deux chaînes par unités de code, sans dépendre de la locale.
 *
 * @param a - Première chaîne.
 * @param b - Seconde chaîne.
 * @returns Un nombre négatif si `a < b`, positif si `a > b`, 0 si égales.
 */
export function comparerChaines(a: string, b: string): number {
  if (a < b) {
    return -1;
  }
  return a > b ? 1 : 0;
}

/**
 * Trie une copie des éléments selon une clé textuelle (tri stable : les
 * éléments de même clé gardent leur ordre relatif). L'entrée n'est pas modifiée.
 *
 * @param elements - Éléments à trier.
 * @param cle - Extraction de la clé de tri.
 * @returns Une nouvelle liste triée, figée.
 */
export function trierParCle<T>(
  elements: readonly T[],
  cle: (element: T) => string,
): readonly T[] {
  const copie = [...elements];
  copie.sort((a, b) => comparerChaines(cle(a), cle(b)));
  return Object.freeze(copie);
}

/**
 * Trie une copie des éléments par identifiant croissant (tri stable).
 *
 * @param elements - Éléments portant un identifiant `id`.
 * @returns Une nouvelle liste triée par `id`, figée.
 */
export function trierParIdentifiant<T extends { readonly id: string }>(
  elements: readonly T[],
): readonly T[] {
  return trierParCle(elements, (element) => element.id);
}

/**
 * Trie et dédoublonne une liste de chaînes, sans modifier l'entrée.
 *
 * @param valeurs - Chaînes à ordonner.
 * @returns Les valeurs distinctes en ordre croissant, figées.
 */
export function ordonnerChainesUniques(
  valeurs: readonly string[],
): readonly string[] {
  return trierParCle([...new Set(valeurs)], (valeur) => valeur);
}
