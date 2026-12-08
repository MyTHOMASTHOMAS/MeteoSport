/**
 * [SHD-CST-006] Critères d'évaluation d'un spot de pêche et tendances de marée
 * (`SPEC-PECHE-02`, `ADR-005`, `ADR-008`).
 *
 * @packageDocumentation
 */

/** Critère de vent. */
export const CRITERE_VENT = 'vent' as const;

/** Critère de houle. */
export const CRITERE_HOULE = 'houle' as const;

/** Critère de marée. */
export const CRITERE_MAREE = 'maree' as const;

/** Critère solunaire (périodes majeures et mineures). */
export const CRITERE_SOLUNAIRE = 'solunaire' as const;

/** Critère de pluie (récente ou prévue). */
export const CRITERE_PLUIE = 'pluie' as const;

/** Critère de clarté de l'eau. */
export const CRITERE_CLARTE = 'clarte' as const;

/** Ensemble fermé des critères de pêche, réutilisé par `z.enum(...)`. */
export const CRITERES_PECHE = Object.freeze([
  CRITERE_VENT,
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_SOLUNAIRE,
  CRITERE_PLUIE,
  CRITERE_CLARTE,
] as const);

/** Critère de pêche admis. */
export type CriterePeche = (typeof CRITERES_PECHE)[number];

/** Noms affichés des critères d'évaluation d'un spot. */
export const LIBELLES_CRITERE_PECHE: Readonly<Record<CriterePeche, string>> = Object.freeze({
  [CRITERE_VENT]: 'Vent',
  [CRITERE_HOULE]: 'Houle',
  [CRITERE_MAREE]: 'Marée',
  [CRITERE_SOLUNAIRE]: 'Période solunaire',
  [CRITERE_PLUIE]: 'Pluie',
  [CRITERE_CLARTE]: "Clarté de l'eau",
});

/** Marée montante. */
export const TENDANCE_MAREE_MONTANTE = 'montante' as const;

/** Marée descendante. */
export const TENDANCE_MAREE_DESCENDANTE = 'descendante' as const;

/** Étale (pleine ou basse mer). */
export const TENDANCE_MAREE_ETALE = 'etale' as const;

/** Ensemble fermé des tendances de marée, réutilisé par `z.enum(...)`. */
export const TENDANCES_MAREE = Object.freeze([
  TENDANCE_MAREE_MONTANTE,
  TENDANCE_MAREE_DESCENDANTE,
  TENDANCE_MAREE_ETALE,
] as const);

/** Tendance de marée admise. */
export type TendanceMaree = (typeof TENDANCES_MAREE)[number];

/** Critère évalué à partir de données disponibles et à jour. */
export const STATUT_CRITERE_EVALUE = 'evalue' as const;

/** Critère non évaluable : donnée indisponible ou périmée (`R-07`, `REQ-103`). */
export const STATUT_CRITERE_INDISPONIBLE = 'indisponible' as const;

/** Critère retiré du calcul faute de source gratuite (`SPEC-PECHE-02` AC-3). */
export const STATUT_CRITERE_RETIRE = 'retire_sans_source' as const;

/** Ensemble fermé des statuts d'un critère de pêche, réutilisé par `z.enum(...)`. */
export const STATUTS_CRITERE_PECHE = Object.freeze([
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_INDISPONIBLE,
  STATUT_CRITERE_RETIRE,
] as const);

/** Statut d'un critère de pêche admis. */
export type StatutCriterePeche = (typeof STATUTS_CRITERE_PECHE)[number];
