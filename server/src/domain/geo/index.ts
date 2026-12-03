/**
 * [SRV-DOM-004] Point d'entrée public du sous-domaine `geo/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * @packageDocumentation
 */

export {
  calculerDeniveles,
  calculerLongueur3d,
  coordonnee3dDepuisPoint,
  interpolerPointSurTrace,
  pointDepuisCoordonnee3d,
  type DenivelesTrace,
  type PointAltitude,
  type SensParcoursTrace,
} from "./line-geometry.helper.js";

export {
  abscisseCurviligneSurLigne,
  distancePointLigne,
  projeterPointSurLigne,
  type ProjectionSurLigne,
} from "./projection.helper.js";

export {
  decouperLigneParEmprise,
  emprisesSeChevauchent,
  pointDansEmprise,
  type Emprise2d,
  type PolygoneEmprise,
  type SegmentDecoupeEmprise,
} from "./polygon.helper.js";
