/**
 * [SRV-DOM-029] Point d'entrée public du sous-domaine `gpx/`
 * (`SPEC-ARCH-02`, `ADR-010`, `ADR-012` point 6).
 *
 * @packageDocumentation
 */

export {
  calculerEmpreinteCriteres,
  criteresModifies,
  evaluerRelectureTelechargement,
  evaluerValidationTrace,
  type AlertePrioritaireValidationGpx,
  type AlerteValidationGpx,
  type ContexteRelectureTelechargement,
  type ContexteValidationTrace,
  type InstantaneEtatValidation,
  type RappelValidationGpx,
  type ResultatRelectureTelechargement,
  type ResultatValidationTrace,
  type SentierValidationGpx,
} from "./validated-track.engine.js";

export {
  projeterWgs84VersUtm40Sud,
  simplifierTrace,
  type ContexteSimplificationGpx,
  type ParametresSimplificationGpx,
  type PointTraceSimplifiable,
  type ResultatSimplificationGpx,
} from "./track-simplification.engine.js";

export {
  AVERTISSEMENT_R09_POINTS_EAU,
  construireDocumentGpx,
  CREATEUR_GPX,
  ELEMENTS_GABARIT_AIDE_INDICATIVE,
  type ContexteDocumentGpx,
  type DocumentGpx,
  type PointEauDocumentGpx,
  type PointProjeteGpx,
  type PointTraceGpx,
  type ProductionDocumentGpx,
  type SentierDocumentGpx,
  type TraceValideDocumentGpx,
} from "./gpx-document.engine.js";
