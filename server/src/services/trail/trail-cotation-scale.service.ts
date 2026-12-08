/**
 * @pendingAudit Sous-module extrait de `trail-advice-completion.service.ts`
 * pour supprimer le cycle dans `services/trail/` (`CASE-ARCH-01`,
 * `CASE-ARCH-04`).
 *
 * @packageDocumentation
 */

/**
 * Résout l'échelle de cotation depuis les dépendances ou les paramètres.
 *
 * @param deps - Dépendances portant `echelleCotation` ou `serviceParametres`.
 * @param defaut - Échelle de repli si aucun paramètre n'est défini.
 * @returns Liste ordonnée des cotations.
 */
export async function resoudreEchelleCotation(
  deps: Readonly<{
    readonly echelleCotation?: readonly string[];
    readonly serviceParametres?: {
      readonly lireJeuCourant: () => Promise<Readonly<Record<string, unknown>>>;
    };
  }>,
  defaut: readonly string[],
): Promise<readonly string[]> {
  if (deps.echelleCotation && deps.echelleCotation.length > 0) {
    return deps.echelleCotation;
  }
  const jeu = deps.serviceParametres
    ? await deps.serviceParametres.lireJeuCourant()
    : undefined;
  const brute = jeu?.["echelle.cotation"] ?? jeu?.["TRAIL.echelle_cotation"];
  return Array.isArray(brute) && brute.length > 0
    ? brute.filter((x): x is string => typeof x === "string")
    : defaut;
}
