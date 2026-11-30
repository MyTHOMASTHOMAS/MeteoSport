import { traceIllustratif } from '../lib/geo.ts'
import { jour } from '../lib/temps.ts'
import type { Itineraire, Point, PointEau, Sentier } from '../types/index.ts'

const ONF = { nom: 'ONF', etat: 'ouvert' as const, date: jour(0, '06:00'), indisponible: false }

type Brouillon = Omit<Sentier, 'trace'> & { passages: Point[] }

const BROUILLONS: Brouillon[] = [
  {
    id: 'S1', nom: 'La Possession – rivière des Galets', secteur: 'La Possession',
    panel: true, cotation: 'moyen', zone: 'littoral-ouest',
    km: 10.6, dplusAller: 850, dplusRetour: 860, source: ONF,
    passages: [[-20.9265, 55.335], [-20.945, 55.35], [-20.972, 55.372], [-20.99, 55.38]],
  },
  {
    id: 'S2', nom: 'Traversée de la rivière des Galets', secteur: 'Cirque de Mafate',
    panel: true, cotation: 'moyen', zone: 'cirques',
    km: 0.9, dplusAller: 70, dplusRetour: 70, source: ONF,
    regle: { nom: 'radier submersible', motif: 'pluie récente', declenchee: true },
    passages: [[-20.99, 55.38], [-20.9955, 55.385]],
  },
  {
    id: 'S3', nom: "Dos d'Âne – Cap Noir", secteur: "Dos d'Âne",
    panel: false, cotation: 'facile', zone: 'littoral-ouest',
    km: 3.2, dplusAller: 260, dplusRetour: 60, source: ONF,
    passages: [[-20.976, 55.381], [-20.984, 55.39], [-20.992, 55.398]],
  },
  {
    id: 'S4', nom: 'Le Brûlé – Plaine des Chicots', secteur: 'Roche Écrite',
    panel: true, cotation: 'moyen', zone: 'sommets',
    km: 5.2, dplusAller: 650, dplusRetour: 40, source: ONF,
    regle: { nom: 'boue', motif: 'pluie récente', declenchee: false },
    passages: [[-20.958, 55.442], [-20.971, 55.444], [-20.986, 55.447]],
  },
  {
    id: 'S5', nom: 'Plaine des Chicots – Roche Écrite', secteur: 'Roche Écrite',
    panel: true, cotation: 'moyen', zone: 'sommets',
    km: 4.4, dplusAller: 450, dplusRetour: 60, source: ONF,
    passages: [[-20.986, 55.447], [-21.0, 55.45], [-21.014, 55.455]],
  },
  {
    id: 'S6', nom: 'Rivière des Galets – entrée de Mafate', secteur: 'Cirque de Mafate',
    panel: true, cotation: 'difficile', zone: 'cirques',
    km: 0.8, dplusAller: 50, dplusRetour: 50,
    source: { nom: 'ONF', etat: 'ouvert', date: jour(-1, '18:00'), indisponible: true },
    passages: [[-20.9955, 55.385], [-21.0005, 55.389]],
  },
  {
    id: 'S7', nom: 'Le Bloc – Caverne Dufour', secteur: 'Cilaos',
    panel: true, cotation: 'difficile', zone: 'cirques',
    km: 4.4, dplusAller: 1100, dplusRetour: 30, source: ONF,
    regle: { nom: 'ravine', motif: 'pluie récente', declenchee: false },
    passages: [[-21.1245, 55.4805], [-21.118, 55.487], [-21.1115, 55.493]],
  },
  {
    id: 'S8', nom: 'Caverne Dufour – Piton des Neiges', secteur: 'Cilaos',
    panel: true, cotation: 'difficile', zone: 'sommets',
    km: 2.6, dplusAller: 600, dplusRetour: 20, source: ONF,
    passages: [[-21.1115, 55.493], [-21.105, 55.486], [-21.0989, 55.4797]],
  },
  {
    id: 'S9', nom: 'Sentier de la Petite Plaine', secteur: 'Plaine-des-Palmistes',
    panel: false, cotation: 'facile', zone: 'plaines',
    km: 4.5, dplusAller: 180, dplusRetour: 160, source: null,
    passages: [[-21.136, 55.627], [-21.129, 55.612], [-21.121, 55.6]],
  },
  {
    id: 'S10', nom: 'Rivière des Galets – Îlet à Malheur', secteur: 'Cirque de Mafate',
    panel: false, cotation: 'difficile', zone: 'cirques',
    km: 10.4, dplusAller: 780, dplusRetour: 410, source: ONF,
    passages: [[-20.99, 55.38], [-21.006, 55.402], [-21.02, 55.423], [-21.033, 55.434]],
  },
  {
    id: 'S12', nom: "La Possession – Dos d'Âne", secteur: 'La Possession',
    panel: false, cotation: 'moyen', zone: 'littoral-ouest',
    km: 8.4, dplusAller: 940, dplusRetour: 40, source: ONF,
    passages: [[-20.9265, 55.335], [-20.952, 55.362], [-20.976, 55.381]],
  },
  {
    id: 'S13', nom: 'Variante par la rive haute', secteur: 'Cirque de Mafate',
    panel: false, cotation: 'difficile', zone: 'cirques',
    km: 1.6, dplusAller: 140, dplusRetour: 140, source: ONF,
    passages: [[-20.99, 55.38], [-20.9905, 55.386], [-20.9955, 55.385]],
  },
]

/** Référentiel de démonstration : états, cotations, distances et tracés FICTIFS. */
export const SENTIERS: Sentier[] = BROUILLONS.map(({ passages, ...reste }) => ({
  ...reste,
  trace: traceIllustratif(passages, reste.km),
}))

export function sentier(id: string): Sentier {
  const trouve = SENTIERS.find((s) => s.id === id)
  if (!trouve) throw new Error(`Sentier inconnu : ${id}`)
  return trouve
}

export const ITINERAIRES: Itineraire[] = [
  {
    id: 'mafate', depart: 'La Possession', arrivee: 'Mafate',
    sentiers: ['S1', 'S2', 'S6'], variantes: { S2: 'S13' },
  },
  { id: 'roche-ecrite', depart: 'Le Brûlé', arrivee: 'Roche Écrite', sentiers: ['S4', 'S5'] },
  { id: 'piton-des-neiges', depart: 'Cilaos', arrivee: 'Piton des Neiges', sentiers: ['S7', 'S8'] },
  { id: 'ilet-a-malheur', depart: 'La Possession', arrivee: 'Îlet à Malheur', sentiers: ['S1', 'S10'] },
  { id: 'dos-d-ane', depart: 'La Possession', arrivee: "Dos d'Âne", sentiers: ['S12'] },
  { id: 'cap-noir', depart: "Dos d'Âne", arrivee: 'Cap Noir', sentiers: ['S3'] },
  { id: 'petite-plaine', depart: 'Plaine-des-Palmistes', arrivee: 'Petite Plaine', sentiers: ['S9'] },
]

/** Panel pilote fermé (REQ-023). */
export const PANEL_PILOTE = ['mafate', 'roche-ecrite', 'piton-des-neiges']

export function itineraire(id: string): Itineraire {
  const trouve = ITINERAIRES.find((i) => i.id === id)
  if (!trouve) throw new Error(`Itinéraire inconnu : ${id}`)
  return trouve
}

/** Chaque point est un sommet du tracé illustratif : il est toujours sur le sentier. */
export const POINTS_EAU: PointEau[] = [
  { nom: "Point d'eau X", sentierId: 'S1', position: sentier('S1').trace[26] },
  { nom: 'Gîte de la Plaine des Chicots', sentierId: 'S4', position: sentier('S4').trace[24] },
  { nom: 'Gîte de la Caverne Dufour', sentierId: 'S7', position: sentier('S7').trace[24] },
]
export const DATE_POINTS_EAU = jour(-10)
