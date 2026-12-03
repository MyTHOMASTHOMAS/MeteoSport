/**
 * Constructeurs des schémas Zod d'une variable d'environnement (texte requis,
 * adresse URL, texte facultatif, entier borné, indicateur booléen, plafond et
 * marge de quota). Chaque motif d'erreur nomme la variable en cause, repris
 * tel quel dans le refus de démarrer (`SPEC-ARCH-05` AC-2).
 *
 * @pendingAudit Sous-module extrait de `env.config.ts` (SRV-CFG-001) pour
 * respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import { z } from "zod";

/**
 * Texte obligatoire non vide.
 *
 * @param nom - Nom de la variable (repris dans le motif).
 * @returns Le schéma du texte.
 */
export function texteRequis(nom: string): z.ZodString {
  return z
    .string({ required_error: `Variable d'environnement ${nom} manquante.` })
    .trim()
    .min(1, { message: `Variable d'environnement ${nom} vide.` });
}

/**
 * Adresse URL obligatoire.
 *
 * @param nom - Nom de la variable.
 * @returns Le schéma de l'adresse.
 */
export function urlRequise(nom: string): z.ZodString {
  return texteRequis(nom).url({
    message: `Variable d'environnement ${nom} : adresse URL invalide.`,
  });
}

/**
 * Texte facultatif : absent ou vide donne `null`.
 *
 * @param nom - Nom de la variable.
 * @returns Le schéma du texte facultatif.
 */
export function texteFacultatif(nom: string) {
  return z
    .string({ invalid_type_error: `Variable d'environnement ${nom} invalide.` })
    .trim()
    .optional()
    .transform((valeur) =>
      valeur === undefined || valeur === "" ? null : valeur,
    );
}

/**
 * Entier écrit en décimal, borné, avec valeur par défaut éventuelle.
 *
 * @param nom - Nom de la variable.
 * @param bornes - Bornes incluses et valeur par défaut (texte).
 * @returns Le schéma de l'entier.
 */
export function entier(
  nom: string,
  bornes: Readonly<{ min: number; max: number; defaut?: string }>,
) {
  const message = `Variable d'environnement ${nom} : entier entre ${bornes.min} et ${bornes.max} attendu.`;
  const texte = z
    .string({ required_error: `Variable d'environnement ${nom} manquante.` })
    .trim()
    .regex(/^\d+$/u, { message });
  const avecDefaut =
    bornes.defaut === undefined ? texte : texte.default(bornes.defaut);
  return avecDefaut
    .transform(Number)
    .pipe(
      z
        .number()
        .int()
        .min(bornes.min, { message })
        .max(bornes.max, { message }),
    );
}

/**
 * Indicateur booléen écrit `true`/`false` (ou `1`/`0`).
 *
 * @param nom - Nom de la variable.
 * @param defaut - Valeur par défaut (texte).
 * @returns Le schéma de l'indicateur.
 */
export function indicateur(nom: string, defaut: "true" | "false") {
  return z
    .enum(["true", "false", "1", "0"], {
      errorMap: () => ({
        message: `Variable d'environnement ${nom} : « true » ou « false » attendu.`,
      }),
    })
    .default(defaut)
    .transform((valeur) => valeur === "true" || valeur === "1");
}

/**
 * Plafond quotidien facultatif d'une source : entier strictement positif.
 *
 * @param nom - Nom de la variable.
 * @returns Le schéma du plafond (`null` si absent).
 */
export function plafondFacultatif(nom: string) {
  const message = `Variable d'environnement ${nom} : entier strictement positif attendu.`;
  return z
    .string()
    .trim()
    .optional()
    .transform((valeur) =>
      valeur === undefined || valeur === "" ? null : valeur,
    )
    .pipe(
      z
        .string()
        .regex(/^[1-9]\d*$/u, { message })
        .transform(Number)
        .nullable(),
    );
}

/**
 * Marge de sécurité facultative sous un quota publié, entre 0 et 0,9.
 *
 * @param nom - Nom de la variable.
 * @returns Le schéma de la marge (`null` si absente).
 */
export function margeFacultative(nom: string) {
  const message = `Variable d'environnement ${nom} : nombre entre 0 et 0,9 attendu.`;
  return z
    .string()
    .trim()
    .optional()
    .transform((valeur) =>
      valeur === undefined || valeur === "" ? null : Number(valeur),
    )
    .pipe(
      z
        .number({ invalid_type_error: message })
        .min(0, { message })
        .max(0.9, { message })
        .nullable(),
    );
}
