/**
 * @pendingAudit Découpe de `comparator.engine.ts` pour respecter le plafond de
 * 300 lignes physiques et la complexité cyclomatique (`SPEC-ARCH-07`,
 * `ADR-012`).
 *
 * Types d'entrée et de sortie du moteur pur du comparateur trail / pêche
 * (`SRV-DOM-059`, `SPEC-COMP-01`..`03`, `R-12`, `R-19`, `R-07`).
 *
 * @packageDocumentation
 */

import type { CriterePeche } from '@meteosport/shared/constants/fishing.constants.js';
import type { Activite } from '@meteosport/shared/constants/sport.constants.js';
import type { NiveauVerdict } from '@meteosport/shared/constants/verdict.constants.js';
import type {
  EtatFraicheur,
  MotifIndisponibiliteMeteo,
  NiveauVigilance,
  TypeDonneeExterne,
  TypeSecteur,
} from '@meteosport/shared/constants/weather.constants.js';

/** Fraîcheur d'une donnée externe. */
export interface FraicheurComparateur {
  readonly etat: EtatFraicheur;
  readonly dateDonnee: string | null;
  readonly ageMinutes: number | null;
}

/** Vigilance officielle datée sur une zone ou commune. */
export interface VigilanceComparateur {
  readonly zoneId: string | null;
  readonly commune: string | null;
  readonly niveau: NiveauVigilance;
  readonly phenomene: string | null;
  readonly majeure: boolean;
  readonly dateDonnee: string;
}

/** État des vigilances et fraîcheur associée. */
export interface EtatVigilancesComparateur {
  readonly fraicheur: FraicheurComparateur;
  readonly vigilances: readonly VigilanceComparateur[];
  readonly message: string | null;
}

/** Alerte prioritaire en cas de vigilance officielle majeure (`R-19`). */
export interface AlertePrioritaireComparateur {
  readonly message: string;
  readonly vigilances: readonly VigilanceComparateur[];
}

/** Secteur nommé d'une indisponibilité (`SPEC-METEO-06`). */
export interface SecteurComparateur {
  readonly type: TypeSecteur;
  readonly id: string | null;
  readonly nom: string;
  readonly portion: string | null;
}

/** Indisponibilité d'une donnée externe sur un secteur nommé (`R-07`). */
export interface IndisponibiliteSecteurComparateur {
  readonly typeDonnee: TypeDonneeExterne;
  readonly secteur: SecteurComparateur;
  readonly motif: MotifIndisponibiliteMeteo;
  readonly message: string;
  readonly derniereDonnee: string | null;
}

/** Meilleur candidat d'une activité (si exposé). */
export interface CandidatActiviteComparateur {
  readonly id: string;
  readonly nom: string;
  readonly distanceKm: number;
}

/** Candidat sentier du panel pilote fourni au moteur du comparateur. */
export interface CandidatSentierComparateur {
  readonly id: string;
  readonly nom?: string;
  readonly distanceKm?: number;
  readonly longueurM?: number;
  readonly zoneMeteo?: string | null;
  readonly verdict?: NiveauVerdict | null;
  readonly incomplet?: boolean;
  readonly critereDefavorableEtabli?: boolean;
  readonly nbCriteresDefavorables?: number;
  readonly score?: number | null;
  readonly evaluable?: boolean;
  readonly criteresNonEvaluables?: readonly string[];
  readonly justification?: readonly string[];
}

/** Candidat spot de pêche fourni au moteur du comparateur. */
export interface CandidatSpotComparateur {
  readonly id: string;
  readonly nom?: string;
  readonly distanceKm?: number;
  readonly distanceM?: number;
  readonly zoneMeteo?: string | null;
  readonly verdict?: NiveauVerdict | null;
  readonly incomplet?: boolean;
  readonly critereDefavorableEtabli?: boolean;
  readonly nbCriteresDefavorables?: number;
  readonly score?: number | null;
  readonly evaluable?: boolean;
  readonly criteresRetires?: readonly CriterePeche[];
  readonly criteresNonEvaluables?: readonly string[];
  readonly justification?: readonly string[];
}

/** Paramètres métier injectables pour le comparateur (`ADR-008`). */
export interface ParametresComparateur {
  readonly seuilEquivalence?: number | null;
  readonly seuilFavorablePeche?: number | null;
}

/** Trace de date de mise à jour d'une source externe (`REQ-104`). */
export interface DateSourceComparateur {
  readonly source: string;
  readonly dateMiseAJour: string | null;
}

/** Entrée complète et immuable du moteur du comparateur. */
export interface EntreeComparateur {
  readonly jour?: string | null;
  readonly now?: Readonly<Date> | string | null;
  readonly creneau?: { readonly debut: string; readonly fin: string } | null;
  readonly dureeMinutes?: number | null;
  readonly sentiers?: readonly CandidatSentierComparateur[];
  readonly spots?: readonly CandidatSpotComparateur[];
  readonly vigilances?: Readonly<EtatVigilancesComparateur> | null;
  readonly vigilanceMajeure?: boolean;
  readonly alertePrioritaire?: Readonly<AlertePrioritaireComparateur> | null;
  readonly indisponibilites?: readonly IndisponibiliteSecteurComparateur[];
  readonly sportsFavoris?: readonly Activite[] | null;
  readonly seuilEquivalence?: number | null;
  readonly seuilFavorablePeche?: number | null;
  readonly parametres?: Readonly<ParametresComparateur> | null;
  readonly criteresRetiresSansSource?: readonly CriterePeche[];
  readonly datesSources?: readonly DateSourceComparateur[];
}

/** Évaluation interne normalisée d'une activité dans le moteur. */
export interface EvaluationActiviteComparateur {
  readonly activite: Activite;
  readonly evaluable: boolean;
  readonly score: number | null;
  readonly verdict: NiveauVerdict | null;
  readonly incomplet: boolean;
  readonly defavorableEtabli: boolean;
  readonly meilleurCandidat: CandidatActiviteComparateur | null;
  readonly justification: readonly string[];
  readonly criteresRetires: readonly CriterePeche[];
  readonly criteresNonEvaluables: readonly string[];
}

/** Résultat complet et figé du moteur du comparateur (`SPEC-COMP-01`..`03`). */
export interface ResultatComparateurDomaine {
  readonly jour: string;
  readonly creneau: { readonly debut: string; readonly fin: string };
  readonly trail: EvaluationActiviteComparateur;
  readonly peche: EvaluationActiviteComparateur;
  readonly activiteRecommandee: Activite | null;
  readonly aucuneSortieRecommandee: boolean;
  readonly departageParFavoris: boolean;
  readonly departageFavoris: Activite | null;
  readonly sortieJugeeFavorable: boolean;
  readonly alertePrioritaire: AlertePrioritaireComparateur | null;
  readonly vigilances: EtatVigilancesComparateur;
  readonly indisponibilites: readonly IndisponibiliteSecteurComparateur[];
  readonly criteresRetiresSansSource: readonly CriterePeche[];
  readonly message: string | null;
}
