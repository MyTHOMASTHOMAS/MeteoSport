/**
 * [WEB-UTL-004] Conversion des erreurs de validation Zod en messages par champ
 * de formulaire (`SPEC-ARCH-08`, `ADR-001`, `ADR-012`).
 *
 * @packageDocumentation
 */
import type { ZodError, ZodType } from "zod";

/** Clé utilisée lorsqu'une erreur de validation ne vise pas un champ précis. */
export const CLE_ERREUR_GENERALE = "_general" as const;

/** Résultat d'une validation locale de formulaire par schéma Zod. */
export type ResultatValidationFormulaire<T> =
  | { readonly succes: true; readonly donnees: T }
  | {
      readonly succes: false;
      readonly erreurs: Readonly<Record<string, string>>;
    };

/**
 * Extrait le premier message d'erreur pour chaque champ issu d'une `ZodError`.
 *
 * @param erreur - Erreur de validation Zod.
 * @returns Dictionnaire figé associant chaque nom de champ à son message.
 */
export function extraireErreursFormulaire(
  erreur: ZodError,
): Readonly<Record<string, string>> {
  const erreurs: Record<string, string> = {};
  for (const issue of erreur.issues) {
    const cle =
      issue.path.length > 0 ? issue.path.join(".") : CLE_ERREUR_GENERALE;
    if (erreurs[cle] === undefined) {
      erreurs[cle] = issue.message;
    }
  }
  return Object.freeze(erreurs);
}

/**
 * Valide des données de formulaire avec un schéma Zod et retourne soit les
 * données typées, soit les erreurs indexées par champ.
 *
 * @param schema - Schéma Zod cible.
 * @param donnees - Données brutes à valider.
 * @returns Issue typée de la validation.
 */
export function validerAvecSchema<T>(
  schema: ZodType<T>,
  donnees: unknown,
): ResultatValidationFormulaire<T> {
  const resultat = schema.safeParse(donnees);
  if (resultat.success) {
    return Object.freeze({ succes: true, donnees: resultat.data });
  }
  return Object.freeze({
    succes: false,
    erreurs: extraireErreursFormulaire(resultat.error),
  });
}
