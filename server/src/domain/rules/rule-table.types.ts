/**
 * [SRV-DOM-005] Forme d'une table de règles, d'un contexte d'évaluation et
 * d'une issue (`SPEC-CALC-06`, `SPEC-REF-05`, `ADR-008`).
 *
 * Les seuils et grilles restent hors du code (`server/data/regles/`) : ce
 * module ne décrit que la forme consommée par l'évaluateur commun.
 *
 * @packageDocumentation
 */
import type {
  IssueRegle as CodeIssueRegle,
  NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

/** Opérateurs de comparaison admis sur une ligne de règle. */
export type OperateurComparaisonRegle = ">=" | ">" | "<=" | "<" | "==";

/**
 * Agrégations admises : valeur à l'heure de passage (`R-03`), cumul sur la
 * fenêtre paramétrée (`R-10`), cumul sur une période propre au critère.
 */
export type AgregationRegle =
  "valeur_a_heure_passage" | "cumul_fenetre" | "cumul_periode";

/** Code d'issue d'une règle (déclenchée / non déclenchée / non évaluable). */
export type CodeIssueEvaluation = CodeIssueRegle;

/** Période d'un critère évalué sur une durée (cumul). */
export interface PeriodeCritere {
  /** Durée de la période, en heures. */
  readonly dureeHeures: number;
}

/**
 * Condition commune d'une ligne de table ou d'un critère de sentier :
 * donnée nommée, agrégation, opérateur, seuil.
 */
export interface ConditionRegle {
  /** Identifiant technique de la ligne ou du critère. */
  readonly id?: string;
  /** Nom de la donnée d'entrée (ex. `pluiePassage`, `ventRafales`). */
  readonly donnee?: string;
  /** Mode d'agrégation de la donnée. */
  readonly agregation?: AgregationRegle;
  /** Opérateur de comparaison au seuil. */
  readonly operateur?: OperateurComparaisonRegle;
  /** Seuil numérique. */
  readonly seuil?: number;
  /** Unité affichée (informational). */
  readonly unite?: string;
  /** Libellé humain de la condition. */
  readonly libelleCondition?: string;
  /** Libellé / sensibilité du critère (sentier pilote). */
  readonly sensibilite?: string;
  /** Libellé alternatif. */
  readonly libelle?: string;
  /** Nom alternatif. */
  readonly nom?: string;
  /** Période pour un cumul sur durée. */
  readonly periode?: PeriodeRegleOuDuree;
  /** Identifiant de zone météo explicite ou déduite. */
  readonly zoneId?: string;
  /** Zone météo dédiée (hypothèse d'équipe). */
  readonly zoneDediee?: boolean;
  /** Zone déduite du tronçon (`R-03`). */
  readonly zoneDedduiteDuTroncon?: boolean;
  readonly zoneDeduiteDuTroncon?: boolean;
  /** Identifiant du sentier porteur. */
  readonly sentierId?: string;
  readonly sentier?: string;
  /** Critère validé à la recette (`REQ-023`). */
  readonly valideALaRecette?: boolean;
  /** Statut de validation à la recette. */
  readonly statutValidationRecette?: "valide" | "non_valide";
  /** Date de validation à la recette (`AAAA-MM-JJ`). */
  readonly dateValidationRecette?: string;
  /** Résultat associé (grille verdict / équipement). */
  readonly resultat?: NiveauVerdict | string;
  /** Sévérité (grille verdict). */
  readonly severite?: "inconfort" | "danger" | string;
}

/** Période exprimée soit en objet, soit tolérée pour les entrées souples. */
export type PeriodeRegleOuDuree =
  PeriodeCritere | Readonly<Record<string, unknown>>;

/** Ligne générique d'une table de règles. */
export type LigneRegle = ConditionRegle;

/** Critère de sécurité d'un sentier du panel pilote (`SPEC-REF-05`). */
export type CritereSentier = ConditionRegle;

/** En-tête commun d'une table de règles versionnée (`ADR-008` point 5). */
export interface EnTeteTableRegles {
  /** Identifiant stable de la table. */
  readonly identifiant: string;
  /** Version de la table. */
  readonly version: string;
  /** Référence publique citée (`R-05`). */
  readonly referencePublique: string;
  /** Date de validation client (`AAAA-MM-JJ`) ou `null` si provisoire. */
  readonly dateValidationClient?: string | null;
}

/** Table de règles complète (en-tête + lignes). */
export interface TableRegles extends EnTeteTableRegles {
  /** Lignes évaluables par l'évaluateur commun. */
  readonly lignes: readonly LigneRegle[];
}

/**
 * Observations météo / mesures fournies par l'appelant.
 * Peut être plat (`{ pluiePassage: 6 }`) ou indexé par zone
 * (`{ Z_A: { pluiePassage: 6 } }`).
 */
export interface ObservationsRegle {
  readonly [cle: string]:
    | number
    | string
    | boolean
    | null
    | ObservationsRegle
    | readonly unknown[]
    | undefined;
}

/** Contexte d'évaluation passé à l'évaluateur commun. */
export interface ContexteEvaluationRegles {
  /** Identifiant du sentier évalué. */
  readonly sentierId?: string;
  /** Zone du tronçon courant (`R-03`). */
  readonly zoneId?: string;
  /** Rattachement de zone (alias). */
  readonly rattachementZone?: string;
  /** Sens de passage. */
  readonly sensPassage?: "aller" | "retour" | string;
  /** Heure de passage estimée (`null` si non estimable). */
  readonly heurePassage?: Date | string | null;
  /** Indique si l'heure de passage est estimable. */
  readonly heurePassageEstimable?: boolean;
  /** Début / fin de passage (informational). */
  readonly debutPassage?: Date | string | null;
  readonly finPassage?: Date | string | null;
  /** Heure de la prévision utilisée. */
  readonly heurePrevision?: Date | string | null;
  /** Observations (plates ou par zone). */
  readonly observations?: ObservationsRegle;
  /** Zones encore présentes dans le découpage actif. */
  readonly zonesActives?: readonly string[];
  /** Âge maximal des prévisions, en heures. */
  readonly ageMaxPrevisionsHeures?: number;
  /** Âge maximal des pluies, en heures. */
  readonly ageMaxPluieHeures?: number;
  /** Instant de référence pour la fraîcheur (injecté). */
  readonly instant?: Date | string;
  /** Prévision absente signalée par l'appelant. */
  readonly previsionAbsente?: boolean;
  /** Motif d'heure non estimable. */
  readonly motifHeureNonEstimable?: string;
  /** Sentier hors / dans le panel pilote. */
  readonly dansPanelPilote?: boolean;
  readonly estPanelPilote?: boolean;
}

/** Entrée de `evaluerRegles`. */
export interface EntreeEvaluationRegles {
  /** Critères / lignes à évaluer. */
  readonly criteres?: readonly ConditionRegle[];
  /** Alias de `criteres` (tables). */
  readonly lignes?: readonly ConditionRegle[];
  /** Table complète optionnelle. */
  readonly table?: TableRegles;
  /** Contexte d'observation et de passage. */
  readonly contexte: ContexteEvaluationRegles;
}

/**
 * Issue détaillée d'une ligne / d'un critère après évaluation.
 * (Distinct du code d'issue partagé `IssueRegle` de `shared`.)
 */
export interface IssueRegle {
  /** Identifiant de la ligne / du critère. */
  readonly id: string;
  /** Identifiant du critère (alias de `id`). */
  readonly critereId: string;
  /** Identifiant de ligne (alias). */
  readonly ligneId: string;
  /** Code d'issue. */
  readonly issue: CodeIssueEvaluation;
  /** Alias de `issue` pour les consommateurs souples. */
  readonly resultat: CodeIssueEvaluation;
  readonly statut: CodeIssueEvaluation;
  /** `false` si le critère est inactif (non validé à la recette). */
  readonly active: boolean;
  /** `true` si le critère a été ignoré (non évalué en service). */
  readonly ignoree: boolean;
  /** Indique si le critère a été effectivement évalué. */
  readonly evaluee: boolean;
  /** Motif de non-évaluabilité éventuel. */
  readonly motif?: string;
  /** Zone utilisée pour l'évaluation. */
  readonly zoneId?: string;
  /** Donnée lue. */
  readonly donnee?: string;
  /** Valeur observée (si disponible). */
  readonly valeurObservee?: number;
  /** Seuil comparé (si disponible). */
  readonly seuil?: number;
  /** Date ISO de mise à jour de la donnée utilisée (si fournie, `REQ-104`). */
  readonly dateDonnee?: string;
  /** Sensibilité / libellé. */
  readonly sensibilite?: string;
  readonly libelle?: string;
}

/** Résultat agrégé de l'évaluateur commun. */
export interface ResultatEvaluationRegles {
  /** Issues dans l'ordre stable des identifiants. */
  readonly issues: readonly IssueRegle[];
  /** Identifiants des critères actifs (validés à la recette). */
  readonly criteresActifs: readonly string[];
  /** Alias de `criteresActifs`. */
  readonly reglesActives: readonly string[];
}
