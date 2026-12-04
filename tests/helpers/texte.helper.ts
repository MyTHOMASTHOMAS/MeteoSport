/**
 * Conversion en texte des valeurs `unknown` lues dans les réponses et
 * doublures de test, à la place de `String(valeur)`.
 *
 * Même résultat que `String(valeur)` pour les scalaires, `null`,
 * `undefined`, les tableaux et les objets qui définissent leur propre
 * `toString` (`Date`, `URL`, `Error`…). Seul un objet simple donne `""`
 * au lieu de `"[object Object]"`, qu'aucune assertion ne doit comparer
 * (règle `@typescript-eslint/no-base-to-string`, `ADR-012`).
 */

/**
 * Convertit une valeur inconnue en texte.
 *
 * @param valeur - Valeur à convertir.
 * @returns Le texte de la valeur.
 */
export function enTexte(valeur: unknown): string {
  switch (typeof valeur) {
    case "string":
      return valeur;
    case "number":
    case "boolean":
    case "bigint":
      return String(valeur);
    case "symbol":
      return valeur.toString();
    case "undefined":
      return "undefined";
    case "function":
      return "";
    case "object":
      return texteObjet(valeur);
  }
}

/**
 * Texte d'un objet (ou de `null`), comme `String` hors objet simple.
 *
 * @param valeur - Objet ou `null`.
 * @returns Le texte de l'objet.
 */
function texteObjet(valeur: object | null): string {
  if (valeur === null) return "null";
  if (Array.isArray(valeur)) {
    const elements: readonly unknown[] = valeur;
    return elements.map((e) => (e == null ? "" : enTexte(e))).join(",");
  }
  const avecTexte = valeur as { toString?: unknown };
  if (
    typeof avecTexte.toString === "function" &&
    avecTexte.toString !== Object.prototype.toString
  ) {
    return (valeur as { toString(): string }).toString();
  }
  return "";
}
