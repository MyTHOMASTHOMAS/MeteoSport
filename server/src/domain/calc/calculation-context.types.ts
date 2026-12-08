/**
 * [SRV-DOM-030] Contexte complet d'entrée des moteurs de calcul et formes
 * de trace / résultats partagés (`SPEC-CALC-01`, `SPEC-CALC-02`,
 * `SPEC-CALC-08`, `R-17`, `ADR-008`).
 *
 * Aucune I/O : les services assemblent ce contexte avant d'appeler les
 * moteurs purs de `domain/calc/`.
 *
 * @packageDocumentation
 */

import type { ModeAllure, SensParcours } from './calculation-result.types.js';

/**
 * Palier de VMA injecté (paramètre `TRAIL.paliers_vma` ou fixture de test).
 * Accepte les clés seed (`min`/`max`/`allure`) et les clés de cas
 * (`vminInclusive`/`vmaxExclusive`/`modeAllure`).
 */
export interface PalierVmaCalcul {
  /** Identifiant technique du palier (ex. `debutant`). */
  readonly identifiant: string;
  /** Libellé d'affichage facultatif. */
  readonly libelle?: string;
  /** Borne basse incluse (km/h), alias seed `min`. */
  readonly vminInclusive?: number;
  /** Borne haute exclue (km/h), alias seed `max`. */
  readonly vmaxExclusive?: number;
  /** Alias seed de la borne basse. */
  readonly min?: number;
  /** Alias seed de la borne haute. */
  readonly max?: number;
  /** Mode d'allure associé au palier. */
  readonly modeAllure?: ModeAllure;
  /** Alias seed du mode d'allure. */
  readonly allure?: ModeAllure;
}

/**
 * Paramètres scalaires métier passés explicitement aux moteurs
 * (`ADR-003`, `REQ-115` et extensions `SPEC-ARCH-05`).
 */
export interface ParametresCalcul {
  /** VMA par défaut (km/h) quand le profil n'en a pas (`R-17`). */
  readonly vmaDefaut?: number;
  /** Âge par défaut (années). */
  readonly ageDefaut?: number;
  /** Poids par défaut (kg). */
  readonly poidsDefaut?: number;
  /** Taille par défaut (cm). */
  readonly tailleDefaut?: number;
  /** Pourcentage de VMA pour l'allure de randonnée. */
  readonly pourcentageAllureRandonnee?: number;
  /** Pourcentage de VMA pour l'allure de trail. */
  readonly pourcentageAllureTrail?: number;
  /** Alias décimal éventuel du pourcentage randonnée (0–1). */
  readonly allureRandonneePct?: number;
  /** Alias décimal éventuel du pourcentage trail (0–1). */
  readonly allureTrailPct?: number;
  /** Paliers de VMA (`SPEC-CALC-02`). */
  readonly paliersVma?: readonly PalierVmaCalcul[];
  /** Pas d'arrondi d'affichage des temps (minutes). */
  readonly pasArrondiAffichageMinutes?: number;
  /** Autres paramètres scalaires (eau, IA, etc.) non lus ici. */
  readonly [cle: string]: unknown;
}

/**
 * Profil saisi (facultatif) avant application des défauts (`R-17`).
 */
export interface ProfilSaisi {
  /** Âge en années, `null` si absent. */
  readonly age?: number | null;
  /** Poids en kg. */
  readonly poids?: number | null;
  /** Alias poids. */
  readonly poidsKg?: number | null;
  /** Taille en cm. */
  readonly taille?: number | null;
  /** Alias taille. */
  readonly tailleCm?: number | null;
  /** VMA en km/h, `null` si absente ou effacée (`R-13`). */
  readonly vma?: number | null;
  /** Indicateur de retrait de consentement (informational). */
  readonly consentementRetire?: boolean;
}

/**
 * Entrée de `appliquerDefautsProfil` : profil brut et paramètres.
 */
export interface EntreeDefautsProfil {
  /** Profil facultatif stocké. */
  readonly profil: Readonly<ProfilSaisi>;
  /** Paramètres portant les valeurs par défaut. */
  readonly parametres: Readonly<ParametresCalcul>;
}

/**
 * Profil effectif après remplacement des champs absents (`R-17`).
 */
export interface ProfilEffectif {
  /** Âge effectif. */
  readonly age: number | null;
  /** Poids effectif (kg). */
  readonly poids: number | null;
  /** Alias poids. */
  readonly poidsKg: number | null;
  /** Taille effective (cm). */
  readonly taille: number | null;
  /** Alias taille. */
  readonly tailleCm: number | null;
  /** VMA effective (jamais `null` si un défaut est fourni). */
  readonly vma: number | null;
  /** `true` si la VMA vient du paramètre par défaut. */
  readonly estDefautVma: boolean;
  /** Champs remplacés (identifiants minuscules : `age`, `vma`, …). */
  readonly defautsAppliques: readonly string[];
  /** Messages d'avertissement destinés à la trace / à l'UI. */
  readonly avertissements: readonly string[];
}

/**
 * Règle d'effort équivalent injectée (`server/data/regles/temps-parcours.json`
 * ou fixture de test). Coefficients jamais codés en dur dans le moteur.
 */
export interface RegleEffortEquivalent {
  /** Identifiant de la table. */
  readonly identifiant?: string;
  /** Version de la table. */
  readonly version?: string;
  /** Référence publique citée (`R-05`). */
  readonly referencePublique?: string;
  /** Allure figée (km/h) fournie par une fixture ; sinon dérivée de la VMA. */
  readonly allureKmH?: number;
  /** km d'effort ajoutés par 100 m de D+. */
  readonly kmPar100mDenivelePositif?: number;
  /** Alias seed `kmEffortPar100mDenivelePositif`. */
  readonly kmEffortPar100mDenivelePositif?: number;
  /** km d'effort (souvent 0 ou négatif) par 100 m de D-. */
  readonly kmPar100mDeniveleNegatif?: number;
  /** Alias seed. */
  readonly kmEffortPar100mDeniveleNegatif?: number;
  /** Garantit un temps strictement positif. */
  readonly plancherPositifGaranti?: boolean;
}

/** Tables de règles présentes dans le contexte. */
export interface TablesReglesCalcul {
  /** Coefficients du temps de parcours. */
  readonly effortEquivalent?: Readonly<RegleEffortEquivalent>;
  /** Alias éventuel des paliers dans les tables. */
  readonly paliersVma?: readonly PalierVmaCalcul[];
  /** Autres grilles (ravitaillement, verdict, …) pour les moteurs aval. */
  readonly [cle: string]: unknown;
}

/**
 * Tronçon d'itinéraire pour le calcul de temps / d'heures de passage.
 */
export interface TronconCalcul {
  /** Identifiant stable du tronçon. */
  readonly identifiant: string;
  /** Longueur horizontale (km), requise pour le temps. */
  readonly longueurKm?: number;
  /** Dénivelé positif (m) dans le sens parcouru. */
  readonly denivelePositifM?: number;
  /** Dénivelé négatif (m) dans le sens parcouru. */
  readonly deniveleNegatifM?: number;
  /**
   * Altitudes des sommets ; `null` = absence (filet `SPEC-CALC-01` cas 5).
   */
  readonly altitudes?: readonly (number | null)[] | null;
  /** Sens quand les heures sont pré-calculées. */
  readonly sens?: SensParcours;
  /** Temps déjà estimé (min), entrée de `calculerHeuresPassage`. */
  readonly tempsEstimeMinutes?: number | null;
  /** Zone météo éventuelle (moteurs aval). */
  readonly zoneId?: string | null;
}

/** Trajet choisi ou conseillé fourni au contexte. */
export interface TrajetCalcul {
  /** Nature du trajet (`choisi` ou `conseille`). */
  readonly type?: string;
  /** Suite ordonnée de tronçons (aller puis retour le cas échéant). */
  readonly troncons: readonly TronconCalcul[];
  /** `true` si le trajet comporte un retour. */
  readonly allerRetour?: boolean;
}

/** Sentier consulté (ex. cotation) — sans effet sur le niveau. */
export interface SentierConsulteCalcul {
  /** Cotation officielle éventuelle. */
  readonly cotationOfficielle?: string | null;
}

/**
 * Contexte complet d'entrée des moteurs (`ADR-008` point 2).
 * Les champs non utilisés par un moteur donné restent ignorés.
 */
export interface ContexteCalcul {
  /** Profil saisi ou déjà effectif. */
  readonly profil?: Readonly<ProfilSaisi> | Readonly<ProfilEffectif>;
  /** Trajet et tronçons. */
  readonly trajet?: Readonly<TrajetCalcul>;
  /** Paramètres scalaires. */
  readonly parametres?: Readonly<ParametresCalcul>;
  /** Tables de règles versionnées. */
  readonly tablesRegles?: Readonly<TablesReglesCalcul>;
  /** Heure de départ ISO (passage). */
  readonly heureDepart?: string;
  /** Coucher du soleil ISO injecté (`SPEC-METEO-01`). */
  readonly coucherSoleil?: string;
  /** Instant de référence éventuel (fraîcheur, forçages). */
  readonly maintenant?: string | Readonly<Date>;
  /** Sentier consulté (niveau indépendant de la cotation). */
  readonly sentierConsulte?: Readonly<SentierConsulteCalcul> | null;
  /** Données datées, forçages, etc. (moteurs aval). */
  readonly [cle: string]: unknown;
}

export type {
  ElementTraceCalcul,
  ModeAllure,
  PassageTroncon,
  ResultatHeuresPassage,
  ResultatNiveauUtilisateur,
  ResultatTempsParcours,
  SensParcours,
  TempsParTroncon,
  TraceCalcul,
} from './calculation-result.types.js';
