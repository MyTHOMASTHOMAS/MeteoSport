/**
 * [SRV-DOM-038] Point d'entrée public du sous-domaine `calc/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6, `SPEC-CALC-01`..`06`).
 *
 * Exporte le contexte de calcul, les défauts de profil, le niveau VMA,
 * le temps / les heures de passage, les quantités, l'équipement, les
 * points d'eau et le verdict.
 *
 * @packageDocumentation
 */

export type {
  ContexteCalcul,
  ElementTraceCalcul,
  EntreeDefautsProfil,
  ModeAllure,
  PalierVmaCalcul,
  ParametresCalcul,
  PassageTroncon,
  ProfilEffectif,
  ProfilSaisi,
  RegleEffortEquivalent,
  ResultatHeuresPassage,
  ResultatNiveauUtilisateur,
  ResultatTempsParcours,
  SensParcours,
  SentierConsulteCalcul,
  TablesReglesCalcul,
  TempsParTroncon,
  TraceCalcul,
  TrajetCalcul,
  TronconCalcul,
} from "./calculation-context.types.js";

export type {
  AlertePrioritaireVerdict,
  ArticleEquipement,
  AvertissementR09,
  CritereVerdict,
  MotifEquipement,
  PointEauAffiche,
  ResultatEquipement,
  ResultatPointsEau,
  ResultatQuantites,
  ResultatVerdict,
} from "./calculation-engines.types.js";

export { appliquerDefautsProfil } from "./profile-defaults.engine.js";

export { calculerNiveauUtilisateur } from "./user-level.engine.js";

export {
  calculerHeuresPassage,
  calculerTempsParcours,
} from "./travel-time.engine.js";

export { formaterIsoReunion } from "./travel-time-passage.helper.js";

export { calculerQuantites } from "./supplies.engine.js";

export { calculerEquipement } from "./equipment.engine.js";

export { calculerPointsEau } from "./water-points.engine.js";

export { calculerVerdict } from "./verdict.engine.js";
