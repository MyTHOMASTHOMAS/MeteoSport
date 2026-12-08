/**
 * @pendingAudit Types du moteur de trajet conseillé [SRV-DOM-048] extraits pour
 * respecter `SPEC-ARCH-07` (compacité <= 300 lignes par fichier).
 *
 * @packageDocumentation
 */
import type {
  AlerteSentierEntree,
  ResultatEtatSentier,
} from "./trail-status.types.js";

/** Coordonnée 2D simple pour le calcul de proximité du départ. */
export type PointGeoSimple = Readonly<{
  lat?: number;
  lon?: number;
  latitude?: number;
  longitude?: number;
}>;

/** Passage d'un trajet ou d'un candidat. */
export type PassageTrajetConseille = Readonly<{
  sentierId?: string;
  sens?: string;
  debut?: string | null;
  fin?: string | null;
  /** Heure de la prévision applicable au passage. */
  heurePrevision?: string | null;
  /** Zone météo du passage. */
  zoneId?: string;
  etat?: unknown;
  desactive?: boolean;
  estDesactive?: boolean;
  etatConnu?: boolean;
  aJour?: boolean;
  disponibleParDefaut?: boolean;
  regleNonEvaluable?: boolean;
  sourceIndisponible?: boolean;
  dansPanelPilote?: boolean;
  estPanelPilote?: boolean;
  panelPilote?: boolean;
  resultatEtat?: ResultatEtatSentier;
}>;

/** Candidat du panel pilote pour le trajet conseillé. */
export type CandidatTrajetConseille = Readonly<{
  parcoursId?: string;
  id?: string;
  nom?: string;
  sentierIds?: readonly string[];
  sentierId?: string;
  secteurId?: string;
  passages?: readonly unknown[];
  etatsSentiers?: Readonly<Record<string, ResultatEtatSentier>>;
  etatSentier?: string;
  denivelePositifM?: number;
  deniveleNegatifM?: number;
  deniveleSortieM?: number;
  cotation?: string | null;
  verdict?: unknown;
  incomplet?: unknown;
  disponible?: boolean;
  disponibleStructurelle?: boolean;
  horsPanel?: boolean;
  dansPanelPilote?: boolean;
  regleDeclenchee?: boolean;
  regleNonEvaluable?: boolean;
  sourceEnPanne?: unknown;
  dernierEtatPerime?: unknown;
  departId?: string;
  arriveeId?: string;
  depart?: PointGeoSimple;
  positionDepart?: PointGeoSimple;
  positionArrivee?: PointGeoSimple;
  distanceDepartVolOiseauM?: number;
  vigilanceMajeure?: boolean;
  alertes?: readonly unknown[];
  typeSortie?: string;
}>;

/** Entrée complète du moteur `choisirTrajetConseille`. */
export type EntreeTrajetConseille = Readonly<{
  instant?: Date | string;
  pointDepartSaisi?: PointGeoSimple;
  trajetChoisi: Readonly<{
    parcoursId?: string;
    departId?: string;
    arriveeId?: string;
    depart?: PointGeoSimple;
    typeSortie?: string;
    allerRetour?: boolean;
    sentierIds?: readonly string[];
    passages?: readonly unknown[];
  }>;
  filtres?: Readonly<{
    typeSortie?: string;
    allerRetour?: boolean;
    deniveleAccepte?: number | null;
    difficulteMaximale?: string | null;
  }>;
  echelleCotation?: readonly string[];
  parcoursPilotes?: readonly Readonly<{
    id: string;
    nom?: string;
    sentierIds?: readonly string[];
  }>[];
  sentiers?: Readonly<
    Record<
      string,
      Readonly<{
        id?: string;
        dansPanelPilote?: boolean;
        estPanelPilote?: boolean;
        panelPilote?: boolean;
        denivelePositifM?: number;
        deniveleNegatifM?: number;
        cotation?: string;
      }>
    >
  >;
  etatsSentiers?: Readonly<Record<string, ResultatEtatSentier>>;
  etatsSources?: readonly Readonly<{
    sentierId?: string;
    etat?: string;
    aJour?: boolean;
    connu?: boolean;
    disponibleParDefaut?: boolean;
  }>[];
  alertes?: readonly AlerteSentierEntree[];
  regles?: readonly unknown[];
  forcages?: readonly unknown[];
  /** Prévisions par zone : créneaux `{ debutIso, <donnée>: valeur }`. */
  previsions?: Readonly<Record<string, readonly unknown[]>>;
  vigilance?: unknown;
  candidats?: readonly CandidatTrajetConseille[];
  typeSortie?: string;
}>;

/** Candidat écarté avec son motif de rejet pour la traçabilité. */
export type CandidatEcarte = Readonly<{
  parcoursId: string;
  nom: string | null;
  motif: string;
  /** Sentier en cause, si identifié. */
  sentierId?: string;
  /** Sens du passage en cause, si identifié. */
  sens?: string | null;
}>;

/** Résultat d'évaluation d'admissibilité d'un candidat. */
export type ResultatAdmissibiliteCandidat =
  | Readonly<{ admissible: true }>
  | Readonly<{
      admissible: false;
      motif: string;
      sentierId?: string;
      sens?: string | null;
    }>;
