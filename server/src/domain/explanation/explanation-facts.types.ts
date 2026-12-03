/**
 * @pendingAudit Formes des faits d'explication (`SPEC-CALC-07`, `ADR-009`
 * points 1–2) extraites de `explanation-facts.engine.ts` pour respecter le
 * plafond de 300 lignes (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import type { ResultatVerdict } from "../calc/index.js";

/** Clés de données personnelles interdites dans les faits (`ADR-009` pt 2). */
export type ClePersonnelleInterdite =
  | "age"
  | "poids"
  | "taille"
  | "vma"
  | "email"
  | "identifiant"
  | "compteId"
  | "auteur"
  | "motif";

/** Vigilance officielle exposée dans les faits. */
export interface VigilanceFaits {
  /** Commune concernée. */
  readonly commune: string;
  /** Niveau de vigilance (ex. `orange`). */
  readonly niveau: string;
}

/** Critère problématique (zone / heure / passage). */
export interface CritereFaits {
  /** Libellé du critère. */
  readonly nom: string;
  /** Zone météo. */
  readonly zone?: string;
  /** Heure de passage (HH:mm). */
  readonly heure?: string;
  /** Passage aller ou retour. */
  readonly passage?: string;
  /** Valeur observée formatée. */
  readonly valeur?: string;
  /** Sentier concerné. */
  readonly sentier?: string;
  /** Commune (vigilance). */
  readonly commune?: string;
}

/** Sentier évité par le trajet conseillé (sans auteur / motif R-08). */
export interface SentierEviteFaits {
  /** Nom du sentier. */
  readonly nom: string;
  /**
   * Motif fonctionnel : `ferme_forcage`, `ferme`, `regle`, ou autre code
   * métier exposable.
   */
  readonly raison: string;
  /** Date du forçage `R-08` (ISO jour), si applicable. */
  readonly dateForcage?: string;
  /** Date de l'information de fermeture. */
  readonly dateFermeture?: string;
  /** Règle de sécurité déclenchée. */
  readonly regle?: string;
  /** Heure de passage concernée. */
  readonly heure?: string;
}

/** Trajet conseillé nommé, éventuellement dans un autre secteur. */
export interface ConseilleDetailFaits {
  /** Nom du sentier / trajet. */
  readonly nom: string;
  /** Secteur géographique. */
  readonly secteur?: string;
}

/**
 * Faits d'explication : uniquement résultats calculés et noms du référentiel.
 * Les clés personnelles sont exclues par construction (`never`).
 */
export type FaitsExplication = {
  /** Libellé français du verdict (`favorable` / `défavorable` / `à risque`). */
  readonly verdict?: string;
  /** Vigilances majeures. */
  readonly vigilances?: readonly VigilanceFaits[];
  /** Critères en cause (forme structurée). */
  readonly criteres?: readonly CritereFaits[];
  /** `true` si verdict incomplet (R-07). */
  readonly incomplet?: boolean;
  /** Descriptions des données manquantes. */
  readonly donneesManquantes?: readonly string[];
  /** Sentiers hors panel pilote. */
  readonly sentiersNonPilotes?: readonly string[];
  /** Sentiers évités par le trajet conseillé. */
  readonly sentiersEvites?: readonly SentierEviteFaits[];
  /** Trajet conseillé (nom, détail, ou `null` si absent). */
  readonly conseille?: string | ConseilleDetailFaits | null;
  /** Motif d'absence d'alternative. */
  readonly motifAbsence?: string;
  /** Secteur du trajet choisi. */
  readonly secteurDemande?: string;
  /** Mode suggestion (`SPEC-TRAIL-04`). */
  readonly modeSuggestion?: boolean;
  /** Plage de distance demandée [min, max] km. */
  readonly fourchetteDemandeeKm?: readonly number[];
  /** Distance du trajet conseillé (km). */
  readonly distanceConseilleeKm?: number;
  /** Plage de durée demandée (min). */
  readonly fourchetteDemandeeMin?: readonly number[];
  /** Durée estimée du trajet conseillé (min). */
  readonly dureeConseilleeMin?: number;
  /** Zone (forme aplatie, contrôle de fidélité). */
  readonly zone?: string;
  /** Alias zone. */
  readonly nomZone?: string;
  /** Critère aplati (ex. `vent 85 km/h`). */
  readonly critere?: string;
  /** Heure aplatie. */
  readonly heure?: string;
  /** Passage aplati. */
  readonly passage?: string;
  /** Sentier aplati. */
  readonly sentier?: string;
  /** Mention non calibré exigée. */
  readonly mentionNonCalibre?: boolean;
  /** Quantité d'eau (L) issue du calcul (jamais le poids du profil). */
  readonly eauLitres?: number;
  /** Forçage admin sans auteur/motif. */
  readonly estForcageAdmin?: boolean;
  /** Date du forçage. */
  readonly dateForcage?: string;
} & { readonly [cle in ClePersonnelleInterdite]?: never };

/** Entrée de construction des faits à partir des moteurs. */
export interface EntreeConstructionFaits {
  /** Résultat du moteur de verdict (`domain/calc`). */
  readonly verdict?: Readonly<ResultatVerdict> | null;
  /** Sentiers évités (déjà sans auteur / motif R-08). */
  readonly sentiersEvites?: readonly SentierEviteFaits[];
  /** Trajet conseillé. */
  readonly conseille?: string | ConseilleDetailFaits | null;
  /** Motif d'absence d'alternative. */
  readonly motifAbsence?: string;
  /** Secteur du trajet choisi. */
  readonly secteurDemande?: string;
  /** Mode suggestion actif. */
  readonly modeSuggestion?: boolean;
  /** Fourchette km demandée. */
  readonly fourchetteDemandeeKm?: readonly number[];
  /** Distance conseillée km. */
  readonly distanceConseilleeKm?: number;
  /** Fourchette durée. */
  readonly fourchetteDemandeeMin?: readonly number[];
  /** Durée conseillée. */
  readonly dureeConseilleeMin?: number;
  /** Eau calculée (L), optionnelle. */
  readonly eauLitres?: number;
}
