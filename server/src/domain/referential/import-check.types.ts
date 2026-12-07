/**
 * Types d'entrée et de sortie des contrôles d'import référentiel
 * (`SPEC-REF-04`, `SPEC-REF-05`, `ADR-007`).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

import type { PointAltitude } from "../geo/index.js";

/** Identifiants figés des 3 parcours du panel pilote (`REQ-023`, `CR-001/§5.3`). */
export const IDS_PARCOURS_PANEL_PILOTE = Object.freeze([
  "possession-mafate",
  "roche-ecrite",
  "piton-des-neiges",
] as const);

/** Motif exact — critères hors panel (`SPEC-REF-04` AC-10, cas limite 15). */
export const MOTIF_CRITERES_RESERVES_PANEL =
  "critères réservés au panel pilote" as const;

/** Motif — panel fermé (`SPEC-REF-05` cas limite 4). */
export const MOTIF_PANEL_PILOTE_FERME = "panel pilote fermé" as const;

/** Motif — doublon d'identifiant dans le fichier. */
export const MOTIF_DOUBLON = "doublon" as const;

/** Motif — alias ambigu dans le fichier. */
export const MOTIF_ALIAS_AMBIGU = "correspondance ambiguë" as const;

/** Motif — alias déjà porté en base par un autre élément. */
export const MOTIF_ALIAS_EN_BASE =
  "alias déjà utilisé par un autre élément en base" as const;

/** Motif — cotation officielle absente. */
export const MOTIF_COTATION_MANQUANTE =
  "cotation officielle manquante" as const;

/** Motif — position / tracé hors La Réunion. */
export const MOTIF_HORS_REUNION = "hors La Réunion" as const;

/** Critère de sécurité présenté à l'import ou au panel. */
export interface CritereImportBrut {
  /** Identifiant du critère. */
  readonly id?: string;
  /** Sentier porteur, si fourni hors du sentier parent. */
  readonly sentierId?: string;
  /** Sensibilité du terrain (`R-06`). */
  readonly sensibilite?: string;
  /** Zone météo dédiée, si renseignée. */
  readonly zoneId?: string | null;
  /** Autres champs de condition (non figés). */
  readonly [cle: string]: unknown;
}

/** Sentier candidat à l'import. */
export interface SentierImportBrut {
  /** Identifiant interne. */
  readonly id?: string;
  /** Nom affiché. */
  readonly nom?: string;
  /** Cotation officielle (`REQ-032`). */
  readonly cotationOfficielle?: string;
  /** Tracé 3D (GeoJSON ou points nommés). */
  readonly trace?: readonly Coordonnee3d[] | readonly PointAltitude[];
  /** Marquage panel (optionnel ; sinon dérivé des parcours). */
  readonly estPanelPilote?: boolean;
  /** Critères de sécurité (synonyme de `criteresSecurite`). */
  readonly criteres?: readonly CritereImportBrut[];
  /** Critères de sécurité. */
  readonly criteresSecurite?: readonly CritereImportBrut[];
  /** Alias de source unique. */
  readonly aliasSource?: string;
  /** Alias de sources (forme liste). */
  readonly aliases?: readonly string[];
  /** Jonction de départ. */
  readonly jonctionDepartId?: string;
  /** Jonction d'arrivée. */
  readonly jonctionArriveeId?: string;
  /** Jonctions citées. */
  readonly jonctionIds?: readonly string[];
}

/** Spot candidat à l'import. */
export interface SpotImportBrut {
  /** Identifiant. */
  readonly id?: string;
  /** Nom. */
  readonly nom?: string;
  /** Position WGS 84. */
  readonly position?: Readonly<{
    readonly lat?: number;
    readonly lon?: number;
    readonly latitude?: number;
    readonly longitude?: number;
    readonly altitude?: number | null;
  }>;
  /** Zone du secteur de pluie. */
  readonly secteurPluieZoneId?: string | null;
  /** Alias synonyme. */
  readonly secteurPluieId?: string | null;
  /** Alias de source. */
  readonly aliasSource?: string;
  /** Alias de sources. */
  readonly aliases?: readonly string[];
}

/** Point d'eau candidat à l'import. */
export interface PointEauImportBrut {
  /** Identifiant. */
  readonly id?: string;
  /** Nom facultatif. */
  readonly nom?: string | null;
  /** Position. */
  readonly position?: SpotImportBrut["position"];
  /** Sentiers de rattachement. */
  readonly sentierIds?: readonly string[];
  /** Date de source externe. */
  readonly dateMiseAJourSource?: string | null;
}

/** Jonction candidate. */
export interface JonctionImportBrute {
  /** Identifiant. */
  readonly id?: string;
  /** Position. */
  readonly position?: SpotImportBrut["position"] & {
    readonly altitude?: number | null;
  };
}

/** Parcours pilote candidat. */
export interface ParcoursPiloteImportBrut {
  /** Identifiant. */
  readonly id?: string;
  /** Nom. */
  readonly nom?: string;
  /** Liste ordonnée de sentiers. */
  readonly sentierIds?: readonly string[];
  /** Alias de `sentierIds`. */
  readonly sentiers?: readonly string[];
}

/** Alias déjà présent en base. */
export interface AliasEnBase {
  /** Alias chez la source. */
  readonly alias: string;
  /** Élément qui le porte déjà. */
  readonly elementId: string;
}

/**
 * Paramètres injectés du contrôle d'import (seuils, découpage, état base).
 * Les valeurs métier ne sont jamais figées dans le moteur.
 */
export interface ParametresControleImport {
  /** Zones du découpage météo actif. */
  readonly zonesActives?: readonly string[];
  /** Distance max point d'eau ↔ tracé (m). */
  readonly distanceMaxPointEauMetres?: number;
  /** Tolérance jonction ↔ tracé (m). */
  readonly toleranceJonctionMetres?: number;
  /** Alias déjà en base (conflit inter-imports). */
  readonly aliasEnBase?: readonly AliasEnBase[];
  /** Identifiants déjà présents (mise à jour vs ajout). */
  readonly idsExistants?: readonly string[];
  /**
   * Tracés des sentiers déjà en base, par identifiant : un point d'eau peut
   * se rattacher à un sentier absent du fichier (`CASE-REF-19`).
   */
  readonly tracesExistantes?: ReadonlyMap<string, readonly Coordonnee3d[]>;
}

/** Lot brut soumis au contrôle. */
export interface EntreeControleImport extends ParametresControleImport {
  /** Sentiers du fichier. */
  readonly sentiers?: readonly SentierImportBrut[];
  /** Spots du fichier. */
  readonly spots?: readonly SpotImportBrut[];
  /** Points d'eau du fichier. */
  readonly pointsEau?: readonly PointEauImportBrut[];
  /** Jonctions du fichier. */
  readonly jonctions?: readonly JonctionImportBrute[];
  /** Parcours pilotes du fichier. */
  readonly parcoursPilotes?: readonly ParcoursPiloteImportBrut[];
}

/** Détail d'un refus motivé. */
export interface DetailRefusImport {
  /** Identifiant de l'élément ou de l'alias refusé. */
  readonly id: string;
  /** Motif lisible. */
  readonly motif: string;
  /** Nature d'élément, si connue. */
  readonly type?: string;
}

/** Sentier admis après contrôle, avec métriques calculées. */
export interface SentierAdmisImport extends SentierImportBrut {
  /** Identifiant garanti. */
  readonly id: string;
  /** Longueur 3D calculée (m). */
  readonly longueurMetres: number;
  /** Dénivelé positif calculé (m). */
  readonly denivelePositifM: number;
  /** Dénivelé négatif calculé (m). */
  readonly deniveleNegatifM: number;
  /** Appartenance panel après cohérence. */
  readonly estPanelPilote: boolean;
  /** Critères retenus (vides hors panel). */
  readonly criteres: readonly CritereImportBrut[];
}

/** Résultat du contrôle d'import. */
export interface ResultatControleImport {
  /** Contrôle globalement réussi (aucun refus bloquant d'élément). */
  readonly ok: boolean;
  /** Alias de `ok`. */
  readonly valide: boolean;
  /** Sentiers admis. */
  readonly admis: readonly SentierAdmisImport[];
  /** Alias de `admis`. */
  readonly sentiersAdmis: readonly SentierAdmisImport[];
  /** Spots admis. */
  readonly spotsAdmis: readonly SpotImportBrut[];
  /** Points d'eau admis. */
  readonly pointsEauAdmis: readonly PointEauImportBrut[];
  /** Parcours admis. */
  readonly parcoursAdmis: readonly ParcoursPiloteImportBrut[];
  /** Refus motivés. */
  readonly refuses: readonly DetailRefusImport[];
  /** Alias de `refuses`. */
  readonly detailsRefus: readonly DetailRefusImport[];
  /** Alias refusés sans bloquer l'élément. */
  readonly aliasRefuses: readonly DetailRefusImport[];
}

/** Résultat du contrôle du panel pilote fermé. */
export interface ResultatControlePanel {
  /** Panel conforme. */
  readonly ok: boolean;
  /** Alias de `ok`. */
  readonly valide: boolean;
  /** Panel fermé (refus d'un hors-panel). */
  readonly panelFerme: boolean;
  /** Parcours admis (≤ 3, ids autorisés). */
  readonly admis: readonly ParcoursPiloteImportBrut[];
  /** Alias. */
  readonly parcoursAdmis: readonly ParcoursPiloteImportBrut[];
  /** Alias. */
  readonly parcours: readonly ParcoursPiloteImportBrut[];
  /** Refus. */
  readonly refuses: readonly DetailRefusImport[];
  /** Alias. */
  readonly detailsRefus: readonly DetailRefusImport[];
  /** Motif global éventuel. */
  readonly motif?: string;
}

/** Référentiel en mémoire pour consultation des critères. */
export interface ReferentielCriteresPanel {
  /** Parcours pilotes. */
  readonly parcoursPilotes?: readonly ParcoursPiloteImportBrut[];
  /** Jeu unique de critères par sentier. */
  readonly criteresParSentierId: Readonly<
    Record<string, readonly CritereImportBrut[]>
  >;
}

/** Entrée de consultation des critères d'un sentier. */
export interface EntreeConsultationCriteres {
  /** Identifiant du sentier. */
  readonly sentierId: string;
  /** Parcours via lequel on consulte (informatif). */
  readonly parcoursId?: string;
  /** Référentiel porteur. */
  readonly referentiel: ReferentielCriteresPanel;
}

/** Métriques calculées d'un tracé. */
export interface MetriquesTrace {
  /** Longueur 3D (m). */
  readonly longueurMetres: number;
  /** Dénivelé positif aller (m). */
  readonly denivelePositifM: number;
  /** Dénivelé négatif aller (m). */
  readonly deniveleNegatifM: number;
}
