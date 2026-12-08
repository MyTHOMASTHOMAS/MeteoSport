/**
 * [SRV-DOM-016] Point d'entrée public du sous-domaine `meteo/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6).
 *
 * Exporte les moteurs de zones, de fraîcheur, de cumul de pluies, de météo
 * au passage, de fenêtre de prévisions et le solunaire de la Partie 1.
 *
 * @packageDocumentation
 */

export type {
  PaireZonesChevauchement,
  Point3D,
  PointAvecAltitude,
  ResultatDecoupageArete,
  TronconParZone,
  ZoneMeteo,
} from "./zone-segment.types.js";

export {
  detecterChevauchementZones,
  listerChevauchementsZones,
} from "./zone-overlap.engine.js";

export {
  decouperAreteParZones,
  trouverZoneDuPoint,
  zonePrincipale,
  type EntreeDecoupageArete,
} from "./zone-cutting.engine.js";

export {
  evaluerFraicheur,
  formulerMessageIndisponibilite,
  formulerMessagePanne,
  type EntreeFraicheur,
  type EntreeMessageIndisponibilite,
  type ResultatFraicheur,
  type SecteurMessage,
} from "./freshness.engine.js";

export {
  calculerCumulPluies,
  type ContexteCumulPluies,
  type PeriodeCumul,
  type PluieHoraireEntree,
  type ResultatCumulPluies,
} from "./rain-history.engine.js";

export {
  calculerMeteoAuPassage,
  type ContexteMeteoPassage,
  type MesuresPassage,
  type MeteoPartiePassage,
  type PaquetZonePassage,
} from "./passage-weather.engine.js";

export {
  preparerPrevisions,
  preparerPrevisionsSpot,
  type ContextePrevisionsSpot,
  type ContextePrevisionsZone,
  type JourPrevisionsAffiche,
  type PaquetPrevisionsZone,
  type ResultatPrevisionsZone,
  type ResultatSpotHorsZone,
} from "./forecast-window.engine.js";

export {
  calculerLeverCoucherSoleil,
  calculerPhaseLune,
  calculerPositionLune,
  type EvolutionLune,
  type ResultatLeverCoucherSoleil,
  type ResultatPhaseLune,
  type ResultatPositionLune,
} from "./solunar.engine.js";
export {
  CLE_CONSERVATION_PLUIES_H,
  CLE_FENETRE_PLUIES_RECENTES_H,
  controlerConservationPluies,
  periodeCumulCritere,
  periodeMaxCriteres,
} from "./rain-conservation.helper.js";
export type { ReglagesConservationPluies } from "./rain-conservation.helper.js";
