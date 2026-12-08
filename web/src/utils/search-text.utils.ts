/**
 * @pendingAudit Recherche par nom insensible à la casse et aux accents
 * (`ECR-ADM-02`, `ECR-ADM-04`).
 *
 * @packageDocumentation
 */
function normaliser(texte: string): string {
  return texte
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .trim();
}

/**
 * Indique si un nom contient le texte cherché.
 *
 * @param nom - Nom affiché.
 * @param recherche - Texte saisi ; vide, il retient tout.
 * @returns `true` si le nom correspond.
 */
export function correspond(nom: string, recherche: string): boolean {
  return normaliser(nom).includes(normaliser(recherche));
}
