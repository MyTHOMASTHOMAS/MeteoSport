/**
 * [SRV-DOM-053] Point d'entrée public du sous-domaine `peche/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * Exporte les moteurs purs d'estimation de la clarté de l'eau (`R-10`), de
 * tendance de la marée et de classement multi-critères des spots (`REQ-024`,
 * `REQ-025`, `R-07`, `R-19`).
 *
 * @packageDocumentation
 */

export {
  estimerClariteEau,
  type BaremeClariteEau,
  type EntreeClariteEau,
  type ResultatClariteEau,
} from "./water-clarity.engine.js";

export {
  evaluerTendanceMaree,
  type EntreeTendanceMaree,
  type PointHauteurMaree,
  type ResultatTendanceMaree,
} from "./tide-trend.engine.js";

export {
  classerSpots,
  scorerSpots,
  type AlertePrioritaireSpot,
  type BaremePeche,
  type ContextePeche,
  type DonneesSpotPeche,
  type EvaluationCritereSpot,
  type ResultatClassementSpots,
  type SpotClasse,
  type SpotPecheEntree,
  type VigilanceSpotEntree,
} from "./spot-scoring.engine.js";
