/**
 * @pendingAudit Formes de résultat des moteurs vivres / équipement /
 * points d'eau / verdict (`SPEC-CALC-03`..`06`, `ADR-008`) extraites pour
 * respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à rattacher à
 * l'inventaire de `signature-server-domain.md` (SRV-DOM-030).
 *
 * @packageDocumentation
 */
import type { NiveauVerdict } from '@meteosport/shared/constants/verdict.constants.js';
import type { ValeurParDefaut } from '@meteosport/shared/types/assessment.types.js';

import type { ElementTraceCalcul, TraceCalcul } from './calculation-result.types.js';

/** Motif d'ajout d'un équipement (zone, heure, condition). */
export interface MotifEquipement {
  /** Libellé de la condition déclenchée. */
  readonly libelleCondition?: string;
  /** Alias libre. */
  readonly condition?: string;
  /** Zone météo. */
  readonly zone?: string;
  /** Sens de passage (`SensParcours` attendu). */
  readonly sens?: string;
  /** Alias passage (`SensParcours` attendu). */
  readonly passage?: string;
  /** Heure de passage (HH:mm). */
  readonly heure?: string;
  readonly heurePassage?: string;
  /** Valeur observée ayant déclenché la condition. */
  readonly valeurObservee?: number | string;
  readonly valeur?: number | string;
}

/** Article d'équipement (base ou météo). */
export interface ArticleEquipement {
  /** Libellé de l'article. */
  readonly nom: string;
  /** Alias. */
  readonly libelle?: string;
  readonly article?: string;
  /** `true` si issu de la liste de base. */
  readonly estBase: boolean;
  /** Motifs agrégés (vide pour la liste de base). */
  readonly motifs: readonly MotifEquipement[];
}

/** Point d'eau retenu pour l'affichage. */
export interface PointEauAffiche {
  /** Identifiant stable. */
  readonly identifiant: string;
  /** Nom affiché. */
  readonly nom?: string;
  /** Distance au tracé (m). */
  readonly distanceAuTraceM?: number;
  /** Sentier d'appartenance éventuel. */
  readonly sentier?: string;
  /** Statut du sentier (informatif). */
  readonly statutSentier?: string;
  /** Date de mise à jour de la source externe. */
  readonly dateMiseAJourSource?: string | null;
  /** Source éventuelle. */
  readonly source?: Readonly<{
    readonly type?: string;
    readonly dateMiseAJour?: string;
  }>;
}

/** Avertissement R-09 toujours présent. */
export interface AvertissementR09 {
  /** Texte réglementaire. */
  readonly texte: string;
  /** Jamais masquable. */
  readonly masquable: false;
  /** Toujours actif. */
  readonly present: true;
}

/** Critère du verdict (déclenché ou non évaluable). */
export interface CritereVerdict {
  /** Libellé du critère / de la règle. */
  readonly libelle: string;
  /** Niveau associé (`NiveauVerdict`, `favorable` exclus). */
  readonly niveau?: string;
  /** Issue (`declenchee` / `non_evaluable`). */
  readonly issue?: string;
  readonly statut?: string;
  /** Zone concernée. */
  readonly zone?: string;
  /** Sentier concerné. */
  readonly sentier?: string;
  /** Commune (vigilance). */
  readonly commune?: string;
  /** Heure de passage. */
  readonly heure?: string;
  readonly heurePassage?: string;
  /** Sens (`SensParcours` attendu). */
  readonly sens?: string;
  readonly passage?: string;
  /** Sévérité grille. */
  readonly severite?: string;
  /** Donnée source. */
  readonly donnee?: string;
  /** Forçage admin (sans auteur / motif internes). */
  readonly estForcageAdmin?: boolean;
  readonly dateForcage?: string;
  /** Cumul pluie récente retenu (mm). */
  readonly cumulRetenuMm?: number;
  readonly valeurObservee?: number;
  /** Règle propre sentier. */
  readonly estReglePropreSentier?: boolean;
  readonly reglePropre?: boolean;
  /** Motif libre. */
  readonly motif?: string;
  readonly [cle: string]: unknown;
}

/** Alerte prioritaire (vigilance majeure). */
export interface AlertePrioritaireVerdict {
  /** Libellé. */
  readonly libelle: string;
  /** Commune. */
  readonly commune?: string;
  /** Niveau de vigilance. */
  readonly niveau?: string;
  readonly majeure?: true;
  readonly prioritaire?: true;
}

/** Résultat de `calculerQuantites` (`SPEC-CALC-03`). */
export interface ResultatQuantites {
  /** Eau brute (L), `null` si non estimable. */
  readonly eauLitres: number | null;
  /** Calories brutes, `null` si non estimable. */
  readonly caloriesKcal: number | null;
  /** Alias. */
  readonly eau?: number | null;
  readonly calories?: number | null;
  readonly nourritureKcal?: number | null;
  /** `true` si durée / altitude manquante. */
  readonly nonEstimable: boolean;
  /** Qualifie l'eau de minimum (sans majoration chaleur). */
  readonly estMinimumEau: boolean;
  /** Déduction liée aux points d'eau — toujours 0 (`R-09`). */
  readonly deductionPointsEauLitres: number;
  /** Zones sans température exploitable, nommées. */
  readonly zonesSansTemperature?: readonly string[];
  /** Données de profil remplacées par leur valeur par défaut (`R-17`). */
  readonly valeursParDefaut?: readonly ValeurParDefaut[];
  /** Avertissements (défauts profil, zones sans T°). */
  readonly avertissements: readonly string[];
  /** Signalements. */
  readonly signalements: readonly string[];
  readonly messages?: readonly string[];
  readonly message?: string;
  readonly messageTemperature?: string;
  readonly messageNonEstimable?: string;
  readonly trace?: TraceCalcul & {
    readonly eauLitres?: number | null;
    readonly caloriesKcal?: number | null;
    readonly estMinimumEau?: boolean;
    readonly deductionPointsEauLitres?: number;
    readonly manques?: readonly (string | ElementTraceCalcul)[];
  };
}

/** Résultat de `calculerEquipement` (`SPEC-CALC-04`). */
export interface ResultatEquipement {
  /** Liste dédupliquée (base + météo). */
  readonly equipements: readonly ArticleEquipement[];
  readonly articles?: readonly ArticleEquipement[];
  readonly liste?: readonly ArticleEquipement[];
  readonly avertissements: readonly string[];
  readonly signalements?: readonly string[];
  readonly messages?: readonly string[];
  readonly message?: string;
  readonly messagePrevision?: string;
  readonly zonesSansPrevision?: readonly string[];
  readonly portionsNonEvaluables?: readonly string[];
  readonly zonesNonEvaluables?: readonly string[];
  readonly passagesEvalues?: readonly Readonly<{
    readonly zone?: string;
    readonly heurePassage?: string | null;
  }>[];
  readonly trace?: TraceCalcul & {
    readonly equipements?: readonly ArticleEquipement[];
    readonly zonesSansPrevision?: readonly string[];
    readonly passagesEvalues?: readonly unknown[];
    readonly manques?: readonly unknown[];
    readonly messages?: readonly string[];
  };
}

/** Résultat de `calculerPointsEau` (`SPEC-CALC-05`). */
export interface ResultatPointsEau {
  /** Points retenus, dédupliqués. */
  readonly pointsEau: readonly PointEauAffiche[];
  readonly points?: readonly PointEauAffiche[];
  readonly liste?: readonly PointEauAffiche[];
  /** Avertissement R-09. */
  readonly avertissementObligatoireR09: AvertissementR09;
  readonly avertissementR09?: AvertissementR09;
  /** Source indisponible / périmée. */
  readonly sourceIndisponible: boolean;
  /** Dernière mise à jour connue de la source, même périmée (`R-07`). */
  readonly dateDerniereMiseAJour?: string;
  readonly message?: string;
  readonly messageAbsence?: string;
  readonly messageSource?: string;
  readonly messages?: readonly string[];
  readonly signalements?: readonly string[];
  readonly trace?: TraceCalcul & {
    readonly pointsEau?: readonly PointEauAffiche[];
    readonly sourceIndisponible?: boolean;
    readonly avertissementObligatoireR09?: AvertissementR09;
    readonly messages?: readonly string[];
    readonly manques?: readonly unknown[];
  };
}

/** Résultat de `calculerVerdict` (`SPEC-CALC-06`). */
export interface ResultatVerdict {
  /** Valeur globale. */
  readonly verdict: NiveauVerdict;
  readonly valeur?: NiveauVerdict;
  readonly niveau?: NiveauVerdict;
  readonly verdictGlobal?: NiveauVerdict;
  /** Critères déclenchés et non évaluables. */
  readonly criteres: readonly CritereVerdict[];
  readonly criteresDeclenches?: readonly CritereVerdict[];
  readonly criteresEnCause?: readonly CritereVerdict[];
  readonly criteresNonEvaluables?: readonly CritereVerdict[];
  readonly problemes?: readonly CritereVerdict[];
  /** Mention « verdict incomplet ». */
  readonly verdictIncomplet: boolean;
  readonly incomplet?: boolean;
  readonly mentionVerdictIncomplet?: boolean | string;
  /** Mention hors panel. */
  readonly mentionIndicatif?: string | null;
  readonly mentionSentierNonCalibre?: string | null;
  readonly indicatifSentierNonCalibre?: string | null;
  readonly mentions?: readonly string[];
  readonly mentionsParSentier?: readonly Readonly<{
    readonly sentier: string;
    readonly mention: string;
  }>[];
  readonly sentiersNonCalibres?: readonly string[];
  readonly estMixteNonCalibre?: boolean;
  /** Alertes prioritaires (vigilance). */
  readonly alertes: readonly AlertePrioritaireVerdict[];
  readonly alertesPrioritaires?: readonly AlertePrioritaireVerdict[];
  readonly alertePrioritaire?: AlertePrioritaireVerdict | null;
  readonly messages?: readonly string[];
  readonly avertissements?: readonly string[];
  readonly heuresPassage?: readonly Readonly<{
    readonly identifiant?: string;
    readonly troncon?: string;
    readonly zone?: string;
    readonly heurePassage?: string | null;
  }>[];
  readonly passages?: readonly unknown[];
  readonly troncons?: readonly unknown[];
  readonly trace?: TraceCalcul & {
    readonly verdict?: NiveauVerdict;
    readonly criteres?: readonly CritereVerdict[];
    readonly criteresDeclenches?: readonly CritereVerdict[];
    readonly verdictIncomplet?: boolean;
    readonly mentionIndicatif?: string | null;
    readonly mentions?: readonly string[];
    readonly alertes?: readonly AlertePrioritaireVerdict[];
    readonly cumulsPluieRecente?: Readonly<Record<string, number>>;
  };
}
