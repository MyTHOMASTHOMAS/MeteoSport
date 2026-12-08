/**
 * [SHD-CST-001] Niveaux de verdict d'une sortie et issues d'évaluation d'une règle.
 *
 * Valeurs figées partagées entre le moteur de verdict (`server/src/domain/calc`),
 * les schémas de contrat (`assessment.schema.ts`) et l'affichage frontend
 * (`SPEC-CALC-06`, `R-19`, `ADR-008`).
 *
 * @packageDocumentation
 */

/** Verdict favorable : aucune règle défavorable ni à risque déclenchée. */
export const VERDICT_FAVORABLE = 'favorable' as const;

/** Verdict défavorable : au moins une règle bloquante déclenchée. */
export const VERDICT_DEFAVORABLE = 'defavorable' as const;

/** Verdict à risque : au moins une règle de vigilance déclenchée, sans blocage. */
export const VERDICT_A_RISQUE = 'a_risque' as const;

/** Ensemble fermé des niveaux de verdict, réutilisé par `z.enum(...)`. */
export const NIVEAUX_VERDICT = Object.freeze([
  VERDICT_FAVORABLE,
  VERDICT_DEFAVORABLE,
  VERDICT_A_RISQUE,
] as const);

/** Niveau de verdict admis. */
export type NiveauVerdict = (typeof NIVEAUX_VERDICT)[number];

/** Issue d'une règle dont la condition est remplie. */
export const ISSUE_REGLE_DECLENCHEE = 'declenchee' as const;

/** Issue d'une règle évaluée dont la condition n'est pas remplie. */
export const ISSUE_REGLE_NON_DECLENCHEE = 'non_declenchee' as const;

/** Issue d'une règle impossible à évaluer (donnée absente, périmée ou indisponible). */
export const ISSUE_REGLE_NON_EVALUABLE = 'non_evaluable' as const;

/** Ensemble fermé des issues d'évaluation d'une règle, réutilisé par `z.enum(...)`. */
export const ISSUES_REGLE = Object.freeze([
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
] as const);

/** Issue d'évaluation d'une règle admise. */
export type IssueRegle = (typeof ISSUES_REGLE)[number];

/** Critère rattaché à une zone météo traversée. */
export const PORTEE_CRITERE_ZONE = 'zone' as const;

/** Critère rattaché à un sentier (règle de sécurité propre, état). */
export const PORTEE_CRITERE_SENTIER = 'sentier' as const;

/** Critère rattaché à une commune (vigilance officielle). */
export const PORTEE_CRITERE_COMMUNE = 'commune' as const;

/** Critère rattaché à l'ensemble de l'itinéraire. */
export const PORTEE_CRITERE_ITINERAIRE = 'itineraire' as const;

/** Ensemble fermé des portées d'un critère du verdict (`SPEC-CALC-06` AC-2), réutilisé par `z.enum(...)`. */
export const PORTEES_CRITERE = Object.freeze([
  PORTEE_CRITERE_ZONE,
  PORTEE_CRITERE_SENTIER,
  PORTEE_CRITERE_COMMUNE,
  PORTEE_CRITERE_ITINERAIRE,
] as const);

/** Portée d'un critère admise. */
export type PorteeCritere = (typeof PORTEES_CRITERE)[number];
