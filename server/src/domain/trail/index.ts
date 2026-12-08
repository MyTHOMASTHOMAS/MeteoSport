/**
 * [SRV-DOM-049] Point d'entrée public du sous-domaine `trail/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * @packageDocumentation
 */

export type {
  AreteGraphe,
  AreteSentier,
  EntreeAjustementTrajet,
  EntreeConstructionGraphe,
  EntreeRattachementPoint,
  EntreeSuggestionTrace,
  EntreeTrajetChoisi,
  GrapheSentiers,
  JonctionDeclaree,
  JonctionReferentiel,
  NoeudGraphe,
  PalierVmaSuggestion,
  ParametresSuggestion,
  PassageTrajet,
  PlageDureeNiveau,
  Point3d,
  PointRattache,
  PortionSentierReferentiel,
  ResultatAjustementTrajet,
  ResultatContraintesBloquantes,
  ResultatSuggestion,
  SentierPourGraphe,
  SentierReferentiel,
  TraceSuggeree,
  TrajetChoisi,
  TraverseeArete,
} from './trail-graph.types.js';

export { construireGraphe } from './graph-builder.engine.js';

export { rattacherPoint } from './point-snapping.engine.js';

export { construireTrajetChoisi } from './constrained-path.engine.js';

export { identifierContraintesBloquantes } from './blocking-constraints.engine.js';

export { suggererTrace } from './route-suggestion.engine.js';

export { ajusterTrajetChoisi } from './route-adjustment.engine.js';

export {
  evaluerEtatSentier,
  passagesDeclencheurs,
  type PassageDeclencheur,
  type EntreeEtatSentier,
  type InformationEtatSource,
  type IssueCritereEntree,
  type ResultatEtatSentier,
  type SentierEtatEntree,
} from './trail-status.engine.js';

export {
  COTATION_NON_RENSEIGNEE,
  determinerDifficulteParcours,
  DIFFICULTE_NON_RENSEIGNEE,
  MENTION_DIFFICULTE_DEDUITE,
  type EntreeDifficulteParcours,
  type PassageEntreeDifficulte,
  type PassageResultatDifficulte,
  type ResultatDifficulteParcours,
} from './route-difficulty.engine.js';

export {
  choisirTrajetConseille,
  MESSAGE_AUCUN_CANDIDAT,
  MESSAGE_HORS_PANEL,
  type CandidatEcarte,
  type CandidatTrajetConseille,
  type EntreeTrajetConseille,
  type PassageTrajetConseille,
  type PointGeoSimple,
  type ResultatTrajetConseille,
  type TrajetConseilleSelectionne,
} from './advised-route.engine.js';
