/**
 * [SRV-DOM-007] Point d'entrée public du sous-domaine `rules/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * @packageDocumentation
 */

export { evaluerRegles } from "./rule-evaluator.engine.js";

export type {
  AgregationRegle,
  CodeIssueEvaluation,
  ConditionRegle,
  ContexteEvaluationRegles,
  CritereSentier,
  EnTeteTableRegles,
  EntreeEvaluationRegles,
  IssueRegle,
  LigneRegle,
  ObservationsRegle,
  OperateurComparaisonRegle,
  PeriodeCritere,
  ResultatEvaluationRegles,
  TableRegles,
} from "./rule-table.types.js";
