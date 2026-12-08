/**
 * @pendingAudit Types du moteur d'état d'un sentier [SRV-DOM-046] extraits pour
 * respecter `SPEC-ARCH-07` (compacité <= 300 lignes par fichier).
 *
 * @packageDocumentation
 */
import type { EtatSentier } from "@meteosport/shared/constants/trail.constants.js";

import type { ForcageTemporel } from "../admin/index.js";

/** Information d'état brute reçue d'une source. */
export type InformationEtatSource = Readonly<{
  sourceId?: string;
  source?: string;
  etat?: string | null;
  date?: string | Date | null;
  dateInfoEtat?: string | Date | null;
  majLe?: string | Date | null;
  recuLe?: string | Date | null;
  horodatage?: string | Date | null;
  aJour?: boolean;
  perime?: boolean;
  sourceDisponible?: boolean;
  disponible?: boolean;
  enPanne?: boolean;
}>;

/** Issue d'évaluation de règle lue en entrée. */
export type IssueCritereEntree = Readonly<{
  id?: string;
  critereId?: string;
  ligneId?: string;
  issue?: string;
  resultat?: string;
  statut?: string;
  sensibilite?: string;
  sens?: string;
  sensPassage?: string;
  dateDonnee?: string | Date | null;
  dateUtilisee?: string | Date | null;
  /** Début du créneau de passage où la règle se déclenche. */
  heurePassage?: string | Date | null;
}>;

/** Alerte administrateur rattachée à un sentier (`R-11`). */
export type AlerteSentierEntree = Readonly<{
  id?: string;
  sentierId?: string;
  libelle?: string;
  message?: string;
  contenu?: string;
  debut?: Date | string | null;
  fin?: Date | string | null;
  expireLe?: Date | string | null;
  retireLe?: Date | string | null;
  enCours?: boolean;
  desactiveSentier?: boolean;
}>;

/** Descripteur de sentier pour l'évaluation d'état. */
export type SentierEtatEntree = Readonly<{
  id?: string;
  nom?: string;
  secteur?: string;
  secteurId?: string;
  zoneId?: string | null;
  dansPanelPilote?: boolean;
  estPanelPilote?: boolean;
  panelPilote?: boolean;
  aucuneSourceJamais?: boolean;
  aucuneSourceRattachee?: boolean;
  criteres?: readonly unknown[];
}>;

/** Forçage candidat passé au moteur d'état. */
export type ForcageEtatEntree = ForcageTemporel &
  Readonly<{
    etat?: string;
    etatForce?: string;
    date?: string | Date | null;
    poseLe?: string | Date | null;
    creeLe?: string | Date | null;
  }>;

/** Entrée complète du moteur `evaluerEtatSentier`. */
export type EntreeEtatSentier = Readonly<{
  sentierId?: string;
  sentier?: SentierEtatEntree;
  informationsEtat?: readonly unknown[];
  informationEtat?: InformationEtatSource | null;
  sourceEtat?: Readonly<{
    id?: string;
    enPanne?: boolean;
    disponible?: boolean;
  }> | null;
  sourceEnPanne?: boolean;
  forcage?: unknown;
  forcageEnVigueur?: unknown;
  passages?: readonly unknown[];
  heurePassage?: Date | string | null;
  criteresDeclenches?: readonly string[];
  issuesCriteres?: readonly IssueCritereEntree[];
  evaluationRegles?: unknown;
  evaluationReglesAller?: unknown;
  evaluationReglesRetour?: unknown;
  criteres?: readonly Readonly<{ id?: string; sensibilite?: string }>[];
  observations?: unknown;
  alertes?: readonly AlerteSentierEntree[];
  ageMaxHeures?: number;
  ageMaxPluieHeures?: number;
  ageMaxPrevisionsHeures?: number;
  heureDepart?: Date | string;
  iaActive?: boolean;
  iaIndisponible?: boolean;
  instant?: Date | string;
}>;

/** Résultat d'analyse de la source d'état et du forçage. */
export type EtatSourceResolu = Readonly<{
  etatEffectif: "ouvert" | "ferme" | null;
  dateEffectif: string | null;
  viaForcage: boolean;
  disponibleParDefaut: boolean;
  sourceIndisponible: boolean;
  dateDerniereInfo: string | null;
  /** Source en panne alors qu'une fermeture à jour est conservée (`P-17`). */
  fermetureConserveeEnPanne?: boolean;
}>;

/** Résumé des issues de règles collectées. */
export type IssuesCollectees = Readonly<{
  declenchees: readonly Readonly<{
    id: string;
    libelle: string;
    sens: string | null;
    date: string | null;
  }>[];
  nonEvaluables: readonly Readonly<{
    id: string;
    libelle: string;
    sens: string | null;
  }>[];
  datesDonnees: readonly string[];
}>;

/** Résultat complet de l'évaluation de l'état d'un sentier. */
export type ResultatEtatSentier = Readonly<{
  sentierId: string;
  etat: EtatSentier;
  etatSentier: EtatSentier;
  libelleEtat: string;
  estDesactive: boolean;
  desactive: boolean;
  etatConnu: boolean;
  disponibleParDefaut: boolean;
  sourceIndisponible: boolean;
  regleNonEvaluable: boolean;
  invitationVerifierEtat: boolean;
  /** Alias de `invitationVerifierEtat`. */
  invitationVerifier: boolean;
  /** Sens des passages dont une règle est non évaluable (`null` = sens non précisé). */
  sensReglesNonEvaluables: readonly (string | null)[];
  /** `true` si l'état provient d'un forçage administrateur actif (`R-08`). */
  estForcageAdmin: boolean;
  dateInfoEtat: string | null;
  dates: readonly string[];
  datesDonnees: readonly string[];
  reglesDeclenchees: readonly string[];
  reglesNonEvaluables: readonly string[];
  alertes: readonly string[];
  alertesAdmin: readonly AlerteSentierEntree[];
  messages: readonly string[];
  message: string | null;
}>;
