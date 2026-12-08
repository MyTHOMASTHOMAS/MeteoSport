/**
 * @pendingAudit Sous-module extrait de `parameter-catalog.config.ts` pour
 * respecter `SPEC-ARCH-07` : correspondance entre les clés historiques /
 * de test (`age_max.*`) et les clés canoniques du catalogue (`METEO.*`).
 *
 * @packageDocumentation
 */

interface EquivalenceAliasParametre {
  readonly cleCanonique: string;
  readonly facteur: number;
}

const ALIAS_PARAMETRES: Readonly<Record<string, EquivalenceAliasParametre>> =
  Object.freeze({
    "age_max.previsions": {
      cleCanonique: "METEO.age_max_previsions_h",
      facteur: 1,
    },
    "age_max.marines": { cleCanonique: "METEO.age_max_marines_h", facteur: 1 },
    "age_max.etat_sentiers": {
      cleCanonique: "METEO.age_max_etat_sentiers_h",
      facteur: 1,
    },
    "age_max.vigilances": {
      cleCanonique: "METEO.age_max_vigilances_min",
      facteur: 60,
    },
  });

/**
 * Résout une clé (ou alias documenté) vers la clé canonique du catalogue et
 * convertit sa valeur numérique si un changement d'unité s'applique.
 *
 * @param cle - Clé demandée.
 * @param valeur - Valeur proposée.
 * @returns Clé canonique et valeur convertie.
 */
export function resoudreAliasParametre(
  cle: string,
  valeur?: unknown,
): { readonly cleCanonique: string; readonly valeurConvertie: unknown } {
  const equiv = ALIAS_PARAMETRES[cle];
  if (equiv === undefined) {
    return { cleCanonique: cle, valeurConvertie: valeur };
  }
  const valeurConvertie =
    typeof valeur === "number" && Number.isFinite(valeur)
      ? valeur * equiv.facteur
      : valeur;
  return { cleCanonique: equiv.cleCanonique, valeurConvertie };
}
