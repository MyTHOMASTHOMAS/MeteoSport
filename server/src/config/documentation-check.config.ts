/**
 * Outils communs aux contrôles documentaires de `config/` : normalisation des
 * textes, détection des champs vides ou provisoires (« à définir », « à
 * valider »…) et forme commune d'un résultat de contrôle (accepté ou liste
 * d'erreurs nommant l'élément en cause). Utilisé par le catalogue des sources
 * (`SPEC-METEO-01`, `REQ-113`) et la documentation des règles de sécurité
 * (`SPEC-TRAIL-05` AC-10, `R-05`).
 *
 * Fonctions pures, sans I/O ni horloge (`SPEC-ARCH-02`, `SPEC-ARCH-05`).
 *
 * @pendingAudit Sous-module extrait de `source-catalog.config.ts` et
 * `rule-tables.config.ts` (SRV-CFG-005/006) pour respecter le plafond de
 * 300 lignes (`SPEC-ARCH-07`) ; à inscrire à l'inventaire de
 * `signature-server-config.md`.
 *
 * @packageDocumentation
 */

/**
 * Marqueurs d'une valeur provisoire, sous forme normalisée (minuscules, sans
 * accents) : une fiche ou une règle qui les contient n'est pas finalisée.
 */
export const MARQUEURS_VALEUR_PROVISOIRE = [
  "a definir",
  "a valider",
  "a completer",
  "a confirmer",
] as const;

/** Détail d'une erreur de contrôle documentaire. */
export interface DetailErreurControle {
  /** Identifiant de l'élément en cause (source, règle, critère…). */
  readonly id: string;
  /** Code court de l'erreur (`snake_case`, sans accents). */
  readonly erreur: string;
  /** Motif lisible en français. */
  readonly motif: string;
  /** Champ concerné, s'il y en a un. */
  readonly champ?: string;
}

/** Résultat d'un contrôle documentaire. */
export interface ResultatControleDocumentaire<
  D extends DetailErreurControle = DetailErreurControle,
> {
  /** `true` si aucune erreur n'a été relevée. */
  readonly accepte: boolean;
  /** Erreurs relevées, dans l'ordre du contrôle. */
  readonly erreurs: readonly D[];
}

/**
 * Normalise un texte pour comparaison : minuscules, sans accents, espaces
 * internes réduits, apostrophes typographiques remplacées.
 *
 * @param texte - Texte à normaliser.
 * @returns Le texte normalisé.
 */
export function normaliserTexte(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[’‘]/gu, "'")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/**
 * Indique si une valeur est un texte renseigné (non vide après suppression
 * des espaces).
 *
 * @param valeur - Valeur à examiner.
 * @returns `true` si la valeur est une chaîne non vide.
 */
export function isTexteRenseigne(valeur: unknown): valeur is string {
  return typeof valeur === "string" && valeur.trim().length > 0;
}

/**
 * Indique si un texte porte un marqueur de valeur provisoire.
 *
 * @param texte - Texte à examiner.
 * @returns `true` si le texte contient « à définir », « à valider »,
 * « à compléter » ou « à confirmer » (accents et casse ignorés).
 */
export function isValeurProvisoire(texte: string): boolean {
  const normalise = normaliserTexte(texte);
  return MARQUEURS_VALEUR_PROVISOIRE.some((marqueur) =>
    normalise.includes(marqueur),
  );
}

/**
 * Contrôle un champ texte obligatoire : renseigné et non provisoire.
 *
 * @param id - Identifiant de l'élément contrôlé.
 * @param champ - Nom du champ contrôlé.
 * @param valeur - Valeur lue.
 * @returns L'erreur relevée, ou `undefined` si le champ est valide.
 */
export function controlerChampTexte(
  id: string,
  champ: string,
  valeur: unknown,
): DetailErreurControle | undefined {
  if (!isTexteRenseigne(valeur)) {
    return {
      id,
      champ,
      erreur: "champ_vide",
      motif: `« ${id} » : le champ ${champ} est vide.`,
    };
  }
  if (isValeurProvisoire(valeur)) {
    return {
      id,
      champ,
      erreur: "valeur_provisoire_a_definir",
      motif: `« ${id} » : le champ ${champ} porte une valeur provisoire (« ${valeur.trim()} »).`,
    };
  }
  return undefined;
}

/**
 * Construit un résultat de contrôle figé à partir des erreurs relevées.
 *
 * @param erreurs - Erreurs relevées (les valeurs `undefined` sont ignorées).
 * @returns Le résultat, accepté si aucune erreur n'est présente.
 */
export function construireResultatControle<D extends DetailErreurControle>(
  erreurs: readonly (D | undefined)[],
): ResultatControleDocumentaire<D> {
  const retenues = erreurs.filter(
    (erreur): erreur is D => erreur !== undefined,
  );
  return Object.freeze({
    accepte: retenues.length === 0,
    erreurs: Object.freeze(retenues.map((erreur) => Object.freeze(erreur))),
  });
}

/**
 * Compte les occurrences de chaque identifiant d'une liste.
 *
 * @param identifiants - Identifiants à compter.
 * @returns Le nombre d'occurrences par identifiant.
 */
export function compterOccurrences(
  identifiants: readonly string[],
): ReadonlyMap<string, number> {
  const occurrences = new Map<string, number>();
  for (const identifiant of identifiants) {
    occurrences.set(identifiant, (occurrences.get(identifiant) ?? 0) + 1);
  }
  return occurrences;
}
