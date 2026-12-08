/**
 * Formes de trace et de résultats des moteurs `calc/` (`SPEC-CALC-01`,
 * `SPEC-CALC-02`, `ADR-008`).
 *
 * @pendingAudit Sous-module extrait de `calculation-context.types.ts`
 * (SRV-DOM-030) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ;
 * à rattacher à l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */

/** Mode d'allure déduit du palier de VMA (`SPEC-CALC-01` AC-5). */
export type ModeAllure = 'randonnee' | 'trail';

/** Sens de parcours d'un tronçon. */
export type SensParcours = 'aller' | 'retour';

/** Élément de trace générique (manque, défaut, version…). */
export interface ElementTraceCalcul {
  /** Code ou libellé. */
  readonly code?: string;
  /** Message humain. */
  readonly message?: string;
  /** Champ / ressource concerné. */
  readonly champ?: string;
  /** Identifiant de tronçon éventuel. */
  readonly tronconId?: string;
  /** Détail libre. */
  readonly [cle: string]: unknown;
}

/** Trace commune jointe aux résultats. */
export interface TraceCalcul {
  /** Avertissements. */
  readonly avertissements?: readonly (string | ElementTraceCalcul)[];
  /** Défauts de profil appliqués. */
  readonly defautsAppliques?: readonly (string | ElementTraceCalcul)[];
  /** Manques signalés aux calculs en aval. */
  readonly manques?: readonly (string | ElementTraceCalcul)[];
  /** Mode d'allure retenu. */
  readonly modeAllure?: ModeAllure;
  /** Allure effective (km/h). */
  readonly allureKmH?: number;
  /** Niveau / palier. */
  readonly niveau?: string;
  readonly identifiantPalier?: string;
  /** VMA issue du défaut. */
  readonly estDefautVma?: boolean;
  /** Durée totale éventuelle. */
  readonly tempsTotalMinutes?: number | null;
  readonly [cle: string]: unknown;
}

/** Temps estimé d'un tronçon. */
export interface TempsParTroncon {
  /** Identifiant du tronçon. */
  readonly identifiant: string;
  /** Minutes brutes, `null` si non calculable. */
  readonly tempsMinutes: number | null;
  /** Motif si non calculable. */
  readonly motifNonCalculable?: string;
  /** Sens éventuel. */
  readonly sens?: SensParcours;
}

/** Résultat de `calculerTempsParcours`. */
export interface ResultatTempsParcours {
  /** Temps par tronçon, dans l'ordre du trajet. */
  readonly tempsParTroncon: readonly TempsParTroncon[];
  /** Somme exacte, `null` si un tronçon est non calculable. */
  readonly tempsTotalMinutes: number | null;
  /** Alias éventuel. */
  readonly dureeTotaleMinutes?: number | null;
  /** Mode d'allure appliqué. */
  readonly modeAllure?: ModeAllure;
  /** Allure effective (km/h). */
  readonly allureKmH?: number;
  /** Avertissements (VMA par défaut, etc.). */
  readonly avertissements?: readonly string[];
  /** Signalements (altitude manquante, …). */
  readonly signalements?: readonly string[];
  /** Trace détaillée. */
  readonly trace?: TraceCalcul;
}

/** Plage d'entrée–sortie d'un tronçon. */
export interface PassageTroncon {
  /** Identifiant du tronçon. */
  readonly identifiant: string;
  /** Sens. */
  readonly sens: SensParcours;
  /** Instant d'entrée (ISO ou `Date`). */
  readonly entree: string | Date;
  /** Instant de sortie (ISO ou `Date`). */
  readonly sortie: string | Date;
  /** Durée du tronçon (min). */
  readonly dureeMinutes: number;
}

/** Résultat de `calculerHeuresPassage`. */
export interface ResultatHeuresPassage {
  /** Plages cumulées aller puis retour. */
  readonly passages: readonly PassageTroncon[];
  /** Durée totale sans pause (min). */
  readonly dureeTotaleMinutes: number | null;
  /** Heure d'arrivée finale (ISO Réunion). */
  readonly heureArrivee: string | null;
  /** Arrivée après le coucher du soleil. */
  readonly apresCoucherSoleil: boolean;
  /** Arrivée après minuit (jour local suivant). */
  readonly apresMinuit: boolean;
  /** Avertissements. */
  readonly avertissements?: readonly string[];
  /** Trace. */
  readonly trace?: TraceCalcul;
}

/** Résultat de `calculerNiveauUtilisateur`. */
export interface ResultatNiveauUtilisateur {
  /** Identifiant du palier retenu. */
  readonly niveau: string;
  /** Alias explicite. */
  readonly identifiantPalier: string;
  /** VMA utilisée pour le rattachement. */
  readonly vmaUtilisee: number;
  /** `true` si la VMA était un défaut. */
  readonly estDefautVma: boolean;
  /** Avertissements (`R-17`). */
  readonly avertissements?: readonly string[];
  /** Défauts rappelés. */
  readonly defautsAppliques?: readonly string[];
  /** Trace. */
  readonly trace?: TraceCalcul;
}
