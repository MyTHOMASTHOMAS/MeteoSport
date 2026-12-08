/**
 * @pendingAudit Découpe de `spot-scoring.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`, `ADR-012`) : types et barème par
 * défaut du classement des spots de pêche.
 *
 * @packageDocumentation
 */

import type {
  CriterePeche,
  StatutCriterePeche,
} from "@meteosport/shared/constants/fishing.constants.js";
import type { BaremeClariteEau } from "./water-clarity.engine.js";

/** Barème injectable des seuils de pêche (`ADR-008`, `REQ-024`, `REQ-025`). */
export interface BaremePeche {
  readonly identifiant?: string;
  readonly version?: string;
  readonly referencePublique?: string;
  readonly vent?: {
    readonly favorableMaxKmH: number;
    readonly defavorableMinKmH: number;
  };
  readonly houle?: { readonly favorableMaxM: number };
  readonly maree?: { readonly tendancesFavorables: readonly string[] };
  readonly solunaire?: { readonly coefficientMinFavorable: number };
  readonly pluie?: { readonly favorableMaxMmH: number };
  readonly clarte?: Readonly<BaremeClariteEau>;
  readonly distance?: {
    readonly penaliteLineaireParKm: number;
    readonly exclusionAutomatique?: boolean;
  };
}

/** Données météo, marines et de pluie d'un spot sur le créneau. */
export interface DonneesSpotPeche {
  readonly ventKmH?: number | null;
  readonly dateMiseAJourVent?: string | null;
  readonly ventEtat?: string | null;
  readonly houleM?: number | null;
  readonly dateMiseAJourHoule?: string | null;
  readonly houleEtat?: string | null;
  readonly mareeTendance?: string | null;
  readonly dateMiseAJourMaree?: string | null;
  readonly mareeEtat?: string | null;
  readonly solunaireCoefficient?: number | null;
  readonly dateMiseAJourSolunaire?: string | null;
  readonly solunaireEtat?: string | null;
  readonly pluieMmH?: number | null;
  readonly dateMiseAJourPluie?: string | null;
  readonly pluieEtat?: string | null;
  readonly cumulPluie48hMm?: number | null;
  readonly dateMiseAJourCumulPluie?: string | null;
  readonly cumulPluieEtat?: string | null;
}

/** État de vigilance officielle sur la zone du spot (`R-19`). */
export interface VigilanceSpotEntree {
  readonly niveau?: string | null;
  readonly majeure?: boolean | null;
  readonly dateMiseAJour?: string | null;
  readonly sourceDisponible?: boolean;
  readonly etat?: string | null;
}

/** Spot candidat fourni en entrée du moteur de classement. */
export interface SpotPecheEntree {
  readonly identifiant?: string;
  readonly id?: string;
  readonly nom?: string | null;
  readonly secteurPluie?: string | null;
  readonly distanceKm?: number;
  readonly distanceM?: number;
  readonly zoneMeteo?: string | null;
  readonly vigilance?: Readonly<VigilanceSpotEntree> | null;
  readonly donnees?: Readonly<DonneesSpotPeche> | null;
}

/** Évaluation normalisée d'un critère `REQ-024` sur un spot. */
export interface EvaluationCritereSpot {
  readonly critere: CriterePeche;
  readonly statut: StatutCriterePeche;
  readonly favorable: boolean | null;
  readonly valeur: string | null;
  readonly estimation: boolean;
  readonly explication: string;
  readonly dateDonnee: string | null;
  readonly scoreNormalise: number | null;
}

/** Alerte prioritaire `R-19` attachée à un spot sous vigilance majeure. */
export interface AlertePrioritaireSpot {
  readonly code: "R-19";
  readonly niveau: string;
  readonly message: string;
  readonly dateMiseAJour: string | null;
}

/** Résultat d'évaluation de la vigilance officielle d'un spot. */
export interface EvaluationVigilanceSpot {
  readonly alertePrioritaireR19: boolean;
  readonly alertePrioritaire: AlertePrioritaireSpot | boolean | null;
  readonly vigilanceConfirmeeAbsente: boolean;
  readonly sansVigilance: false;
  readonly dateMiseAJourVigilance: string | null;
  readonly signalementVigilance: string | null;
}

/** Barème par défaut utilisé si aucun barème complet n'est injecté. */
export const BAREME_PECHE_DEFAUT: Required<
  Pick<
    BaremePeche,
    "vent" | "houle" | "maree" | "solunaire" | "pluie" | "clarte" | "distance"
  >
> = Object.freeze({
  vent: Object.freeze({ favorableMaxKmH: 25, defavorableMinKmH: 40 }),
  houle: Object.freeze({ favorableMaxM: 1.5 }),
  maree: Object.freeze({
    tendancesFavorables: Object.freeze(["montante", "etale"]),
  }),
  solunaire: Object.freeze({ coefficientMinFavorable: 50 }),
  pluie: Object.freeze({ favorableMaxMmH: 0.5 }),
  clarte: Object.freeze({
    fenetreHeures: 48,
    claireEstimeeMaxCumulMm: 10,
    defavorableMinCumulMm: 30,
  }),
  distance: Object.freeze({
    penaliteLineaireParKm: 1,
    exclusionAutomatique: false,
  }),
});
