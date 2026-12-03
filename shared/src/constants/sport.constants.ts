/**
 * [SHD-CST-002] Sports du classement des favoris et activités comparées.
 *
 * Les codes reprennent exactement ceux de la table de référence `sport`
 * du MPD (`'trail'`, `'peche'`) afin d'être persistés sans conversion
 * (`SPEC-AUTH-07`, `SPEC-COMP-03`).
 *
 * @packageDocumentation
 */

/** Activité trail (code `sport.code_sport` du MPD). */
export const ACTIVITE_TRAIL = "trail" as const;

/** Activité pêche (code `sport.code_sport` du MPD). */
export const ACTIVITE_PECHE = "peche" as const;

/** Ensemble fermé des sports classables et activités comparées, réutilisé par `z.enum(...)`. */
export const ACTIVITES = Object.freeze([
  ACTIVITE_TRAIL,
  ACTIVITE_PECHE,
] as const);

/** Sport ou activité admis. */
export type Activite = (typeof ACTIVITES)[number];

/** Rang minimal d'un sport dans le classement des favoris (contrainte MPD `rang IN (1, 2)`). */
export const RANG_CLASSEMENT_MIN = 1 as const;

/** Rang maximal d'un sport dans le classement des favoris (contrainte MPD `rang IN (1, 2)`). */
export const RANG_CLASSEMENT_MAX = 2 as const;
