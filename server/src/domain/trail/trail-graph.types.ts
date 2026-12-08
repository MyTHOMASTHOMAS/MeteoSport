/**
 * [SRV-DOM-039] Types du graphe des sentiers, du rattachement de points,
 * de la construction de trajet, du diagnostic de contraintes bloquantes,
 * de la suggestion et de l'ajustement (`SPEC-TRAIL-01..04`, `ADR-007`).
 *
 * @packageDocumentation
 */
import type {
  ContrainteBloquante,
  ModeRecherche,
  SensPassage,
  TypeSortie,
  TypeTrajet,
} from '@meteosport/shared/constants/trail.constants.js';

/** Coordonnée géographique 3D utilisée dans le graphe des sentiers. */
export interface Point3d {
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
}

/** Jonction déclarée du référentiel. */
export interface JonctionReferentiel {
  readonly id: string;
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
}

/** Portion pré-découpée d'un sentier entre deux jonctions. */
export interface PortionSentierReferentiel {
  readonly de: string;
  readonly vers: string;
  readonly longueurM?: number;
  readonly denivelePositifM?: number;
  readonly deniveleNegatifM?: number;
  readonly geometrie: readonly Point3d[];
}

/** Sentier officiel balisé issu du référentiel interne. */
export interface SentierReferentiel {
  readonly id: string;
  readonly nom?: string;
  readonly jonctionDepartId: string;
  readonly jonctionArriveeId: string;
  readonly longueurM?: number;
  readonly denivelePositifM?: number;
  readonly deniveleNegatifM?: number;
  readonly cotation?: string | null;
  readonly dansPanelPilote?: boolean;
  readonly geometrie: readonly Point3d[];
  readonly jonctionsDeclarees?: readonly string[];
  readonly portions?: readonly PortionSentierReferentiel[];
}

/** Nœud du graphe (jonction déclarée ou extrémité de sentier). */
export interface NoeudGraphe {
  readonly id: string;
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
}

/** Arête orientée canoniquement (`deNoeudId` → `versNoeudId`) d'un sentier. */
export interface AreteGraphe {
  readonly id: string;
  readonly sentierId: string;
  readonly nomSentier: string;
  readonly deNoeudId: string;
  readonly versNoeudId: string;
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
  readonly cotation: string | null;
  readonly dansPanelPilote: boolean;
  readonly geometrie: readonly Point3d[];
}

/** Traversée orientée d'une arête dans le graphe (aller ou retour). */
export interface TraverseeArete {
  readonly arete: AreteGraphe;
  readonly deNoeudId: string;
  readonly versNoeudId: string;
  readonly sensInverse: boolean;
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
  readonly geometrie: readonly Point3d[];
}

/** Graphe en mémoire des sentiers du référentiel. */
export interface GrapheSentiers {
  readonly noeuds: ReadonlyMap<string, NoeudGraphe>;
  readonly aretes: readonly AreteGraphe[];
  readonly adjacence: ReadonlyMap<string, readonly TraverseeArete[]>;
  readonly sentiers: ReadonlyMap<string, SentierReferentiel>;
  readonly jonctions: ReadonlyMap<string, JonctionReferentiel>;
}

/** Entrée de construction du graphe. */
export interface EntreeConstructionGraphe {
  readonly sentiers: readonly SentierReferentiel[];
  readonly jonctions: readonly JonctionReferentiel[];
}

/** Résultat du rattachement d'un point saisi au graphe. */
export interface PointRattache {
  readonly horsReferentiel: boolean;
  readonly contrainte: 'hors_referentiel' | null;
  readonly jonctionId: string | null;
  readonly noeudId: string | null;
  readonly sentierId: string | null;
  readonly distanceM: number;
  readonly pointProjete: Point3d | null;
}

/** Entrée du rattachement d'un point au graphe. */
export interface EntreeRattachementPoint {
  readonly graphe: GrapheSentiers;
  readonly point: Point3d;
  readonly distanceMaximaleM: number;
}

/** Passage sur un sentier dans un sens donné. */
export interface PassageTrajet {
  readonly sentierId: string;
  readonly nomSentier: string;
  readonly sens: SensPassage;
  readonly departId: string;
  readonly arriveeId: string;
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
  readonly cotation: string | null;
  readonly dansPanelPilote: boolean;
  readonly geometrie: readonly Point3d[];
}

/** Trajet choisi ou parcours proche construit sur le graphe. */
export interface TrajetChoisi {
  readonly type: TypeTrajet;
  readonly departId: string;
  readonly arriveeId: string;
  readonly typeSortie: TypeSortie;
  readonly allerRetour: boolean;
  readonly passages: readonly PassageTrajet[];
  readonly troncons?: readonly PassageTrajet[];
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
  readonly geometrie: readonly Point3d[];
  readonly horsPanelPilote: boolean;
}

/** Entrée de construction du trajet choisi. */
export interface EntreeTrajetChoisi {
  readonly graphe: GrapheSentiers;
  readonly departId: string;
  readonly arriveeId: string;
  readonly typeSortie?: TypeSortie;
  readonly allerRetour?: boolean;
  readonly deniveleAccepteM?: number | null;
  readonly difficulteMaximale?: string | null;
  readonly echelleCotation?: readonly string[];
  readonly depart?: PointRattache;
  readonly arrivee?: PointRattache | { readonly jonctionId: string };
  readonly idsPanelPilote?: readonly string[];
}

/** Résultat du diagnostic des contraintes bloquantes. */
export interface ResultatContraintesBloquantes {
  readonly contraintes: readonly ContrainteBloquante[];
  readonly deniveleMinimalNecessaireM: number | null;
  readonly parcoursProche: TrajetChoisi | null;
  readonly aucunParcoursProche: boolean;
  readonly trajetChoisi: TrajetChoisi | null;
}

/** Palier VMA utilisé pour l'estimation de durée en suggestion par niveau. */
export interface PalierVmaSuggestion {
  readonly identifiant: string;
  readonly vminInclusive: number;
  readonly vmaxExclusive: number;
}

/** Plage de durée cible associée à un niveau souhaité. */
export interface PlageDureeNiveau {
  readonly niveau: string;
  readonly dureeMinMinutes: number;
  readonly dureeMaxMinutes: number;
}

/** Paramètres injectés pour la suggestion par niveau. */
export interface ParametresSuggestion {
  readonly paliersVma?: readonly PalierVmaSuggestion[];
  readonly plagesDureeParNiveau?: readonly PlageDureeNiveau[];
  readonly pourcentageAllureRandonnee?: number;
  readonly pourcentageAllureTrail?: number;
  readonly vmaDefaut?: number;
}

/** Trace suggérée (ou trace proche) retournée par `suggererTrace`. */
export interface TraceSuggeree extends TrajetChoisi {
  readonly dansLaPlage: boolean;
  readonly estTraceProche: boolean;
  readonly dureeEstimeeMinutes: number | null;
}

/** Résultat complet de la suggestion de trace. */
export interface ResultatSuggestion {
  readonly dansLaPlage: boolean;
  readonly suggestionValide: boolean;
  readonly trace: TraceSuggeree | null;
  readonly traceProche: TraceSuggeree | null;
  readonly aucuneTraceProche: boolean;
  readonly contraintes: readonly ContrainteBloquante[];
}

/** Entrée de la suggestion de trace par distance ou par niveau. */
export interface EntreeSuggestionTrace {
  readonly graphe: GrapheSentiers;
  readonly departId: string;
  readonly mode: ModeRecherche;
  readonly typeSortie?: TypeSortie;
  readonly allerRetour?: boolean;
  readonly distanceMinM?: number | null;
  readonly distanceMaxM?: number | null;
  readonly niveauSouhaite?: string | null;
  readonly deniveleAccepteM?: number | null;
  readonly difficulteMaximale?: string | null;
  readonly echelleCotation?: readonly string[];
  readonly profil?: { readonly vma?: number | null };
  readonly parametres?: ParametresSuggestion;
  readonly nombreMaximalCheminsExplores?: number;
}

/** Entrée d'ajustement d'un trajet choisi. */
export interface EntreeAjustementTrajet {
  readonly graphe: GrapheSentiers;
  readonly trajet: TrajetChoisi;
  readonly sentierRemplaceId: string;
  readonly sentierRemplacantId: string;
  readonly deniveleAccepteM?: number | null;
  readonly difficulteMaximale?: string | null;
  readonly echelleCotation?: readonly string[];
}

/** Alias d'arête de sentier utilisé par le domaine référentiel. */
export type AreteSentier = AreteGraphe;

/** Alias de jonction déclarée utilisé par le domaine référentiel. */
export type JonctionDeclaree = JonctionReferentiel;

/** Alias de sentier pour graphe utilisé par le domaine référentiel. */
export type SentierPourGraphe = SentierReferentiel;

/** Résultat de l'ajustement d'un trajet choisi. */
export interface ResultatAjustementTrajet {
  readonly accepte: boolean;
  readonly refuse: boolean;
  readonly motif: 'hors_referentiel' | 'trajet_discontinu' | null;
  readonly trajet: TrajetChoisi;
  readonly avertissements: readonly string[];
}
