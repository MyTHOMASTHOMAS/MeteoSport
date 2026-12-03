/**
 * [SRV-DOM-019] Point d'entrée public du sous-domaine `referential/`
 * (`SPEC-ARCH-02`, `ADR-012` point 6, `SPEC-REF-01`..`06`).
 *
 * @packageDocumentation
 */

export {
  calculerMetriquesTrace,
  consulterCriteresSentier,
  controlerImport,
  controlerPanelPilote,
  IDS_PARCOURS_PANEL_PILOTE,
  MOTIF_ALIAS_AMBIGU,
  MOTIF_ALIAS_EN_BASE,
  MOTIF_COTATION_MANQUANTE,
  MOTIF_CRITERES_RESERVES_PANEL,
  MOTIF_DOUBLON,
  MOTIF_HORS_REUNION,
  MOTIF_PANEL_PILOTE_FERME,
  type AliasEnBase,
  type CritereImportBrut,
  type DetailRefusImport,
  type EntreeConsultationCriteres,
  type EntreeControleImport,
  type MetriquesTrace,
  type ParametresControleImport,
  type ParcoursPiloteImportBrut,
  type PointEauImportBrut,
  type ReferentielCriteresPanel,
  type ResultatControleImport,
  type ResultatControlePanel,
  type SentierAdmisImport,
  type SentierImportBrut,
  type SpotImportBrut,
} from "./import-check.engine.js";

export {
  listerReferencesZonesAbsentes,
  type EntreeReferencesZones,
  type ReferenceZoneAbsente,
} from "./zone-reference.engine.js";

export {
  rattacherDonneesExternes,
  type DonneeMarineExterne,
  type ElementReferentielRattache,
  type EntreeRattachementExterne,
  type InformationEtatExterne,
  type RattachementEtatSentier,
  type RattachementMarineSpot,
  type ResultatRattachementExterne,
} from "./external-attach.helper.js";
