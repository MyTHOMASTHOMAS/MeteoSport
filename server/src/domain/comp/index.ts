/**
 * [SRV-DOM-060] Point d'entrée public du sous-domaine `comp/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * Exporte le moteur pur du comparateur trail / pêche et ses types associés
 * (`SPEC-COMP-01`..`03`, `R-12`, `R-19`, `R-07`).
 *
 * @packageDocumentation
 */

export { comparerActivites } from './comparator.engine.js';

export type {
  AlertePrioritaireComparateur,
  CandidatActiviteComparateur,
  CandidatSentierComparateur,
  CandidatSpotComparateur,
  DateSourceComparateur,
  EntreeComparateur,
  EtatVigilancesComparateur,
  EvaluationActiviteComparateur,
  FraicheurComparateur,
  IndisponibiliteSecteurComparateur,
  ParametresComparateur,
  ResultatComparateurDomaine,
  SecteurComparateur,
  VigilanceComparateur,
} from './comparator.types.js';
