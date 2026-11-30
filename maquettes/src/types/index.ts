export type Role = 'visiteur' | 'sportif' | 'admin'
export type Reseau = 'en-ligne' | 'hors-ligne' | 'serveur-502' | 'meteo-panne'
export type Sport = 'trail' | 'peche'
export type ZoneId = 'cirques' | 'littoral-ouest' | 'plaines' | 'sommets'
export type Cotation = 'facile' | 'moyen' | 'difficile'
export type EtatSource = 'ouvert' | 'ferme'
export type EtatSentier = EtatSource | 'desactive' | 'inconnu'
export type Verdict = 'favorable' | 'defavorable' | 'a-risque'
export type TypeSortie = 'aller' | 'aller-retour'
export type Sens = 'aller' | 'retour'
/** [latitude, longitude] */
export type Point = [number, number]

export interface RegleSecurite {
  nom: string
  motif: string
  declenchee: boolean
}

export interface Sentier {
  id: string
  nom: string
  secteur: string
  panel: boolean
  cotation: Cotation
  zone: ZoneId
  km: number
  dplusAller: number
  dplusRetour: number
  trace: Point[]
  /** null : aucune source automatique (saisie manuelle par l'administrateur). */
  source: { nom: string; etat: EtatSource; date: Date; indisponible: boolean } | null
  regle?: RegleSecurite
}

export interface Itineraire {
  id: string
  depart: string
  arrivee: string
  sentiers: string[]
  /** Remplacements possibles : sentier remplacé → sentier de remplacement. */
  variantes?: Record<string, string>
}

export interface PointEau {
  nom: string
  sentierId: string
  position: Point
}

export interface Lieu {
  nom: string
  position: Point
}

export interface HeurePrevue {
  heure: number
  ciel: string
  temperature: number
  vent: number
  pluie: number
}

export interface Spot {
  id: string
  nom: string
  commune: string
  position: Point
  /** null : hors des zones météo couvertes. */
  zone: ZoneId | null
  houle: number
  maree: 'montante' | 'descendante' | 'étale'
  clarte: 'bonne' | 'moyenne' | 'faible'
}

export interface Forcage {
  id: string
  type: 'forcage' | 'saisie'
  sentierId: string
  etat: EtatSource
  /** null : sans limite, jusqu'au retrait. */
  jusquau: Date | null
  motif: string
  auteur: string
  date: Date
  retireLe?: Date
}

export type ModeleAlerte = 'libre' | 'reserve' | 'requin'

export interface Alerte {
  id: string
  modele: ModeleAlerte
  titre: string
  texte: string
  /** Identifiants de sentiers ou de spots, choisis un par un. */
  cibles: string[]
  jusquau: Date | null
  retireeLe?: Date
}

export type DonneeForme = 'age' | 'poids' | 'taille' | 'vma'
export type Forme = Record<DonneeForme, number | null>

export interface Compte {
  email: string
  motDePasse: string
  admin: boolean
  consentement: { accorde: boolean; date: Date }
  forme: Forme
  classement: [Sport, Sport]
}

export interface CriteresTrail {
  itineraireId: string
  heureDepart: string
  type: TypeSortie
  denivele: number | null
  cotationMax: Cotation | null
  /** Rappel de la demande initiale, en mode suggestion. */
  demande?: string
  /** Sentiers remplacés par l'utilisateur : identifiant d'origine → identifiant de remplacement. */
  remplacements: Record<string, string>
}

export interface CriteresPeche {
  depart: string
  dureeH: number
}

export interface TraceValide {
  trajet: 'choisi' | 'conseille'
  itineraireId: string
  /** États des sentiers du tracé à la validation, relus au téléchargement (SPEC-GPX-02 AC-8). */
  etats: Record<string, EtatSentier>
  prepareLe: Date
}
