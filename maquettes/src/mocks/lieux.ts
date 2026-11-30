import type { Lieu, Spot } from '../types/index.ts'

/** Lieux reconnus à la saisie, tous à La Réunion (contrainte 4). */
export const LIEUX: Lieu[] = [
  { nom: 'La Possession', position: [-20.9265, 55.335] },
  { nom: 'Mafate', position: [-21.0005, 55.389] },
  { nom: 'Îlet à Malheur', position: [-21.033, 55.434] },
  { nom: "Dos d'Âne", position: [-20.976, 55.381] },
  { nom: 'Cap Noir', position: [-20.992, 55.398] },
  { nom: 'Le Brûlé', position: [-20.958, 55.442] },
  { nom: 'Roche Écrite', position: [-21.014, 55.455] },
  { nom: 'Cilaos', position: [-21.1245, 55.4805] },
  { nom: 'Piton des Neiges', position: [-21.0989, 55.4797] },
  { nom: 'Plaine-des-Palmistes', position: [-21.136, 55.627] },
  { nom: 'Petite Plaine', position: [-21.121, 55.6] },
  { nom: 'Saint-Denis', position: [-20.8789, 55.4481] },
  { nom: 'Sainte-Marie', position: [-20.8969, 55.5494] },
  { nom: 'Saint-Paul', position: [-21.0096, 55.2707] },
  { nom: 'Saint-Gilles', position: [-21.0556, 55.2269] },
  { nom: 'Saint-Leu', position: [-21.1697, 55.2883] },
  { nom: 'Saint-Pierre', position: [-21.3393, 55.4781] },
]

/** Position simulée par le bouton « ma position ». */
export const POSITION_SIMULEE = 'La Possession'

const normaliser = (texte: string) =>
  texte
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/’/g, "'")

export const trouverLieu = (saisie: string): Lieu | undefined =>
  LIEUX.find((l) => normaliser(l.nom) === normaliser(saisie))

/** Spots de démonstration : conditions FICTIVES. */
export const SPOTS: Spot[] = [
  {
    id: 'saint-paul', nom: 'Baie de Saint-Paul', commune: 'Saint-Paul',
    position: [-21.0065, 55.268], zone: 'littoral-ouest',
    houle: 0.8, maree: 'montante', clarte: 'bonne',
  },
  {
    id: 'roches-noires', nom: 'Roches Noires', commune: 'Saint-Gilles',
    position: [-21.0537, 55.223], zone: 'littoral-ouest',
    houle: 1.2, maree: 'montante', clarte: 'moyenne',
  },
  {
    id: 'saint-leu', nom: 'Saint-Leu', commune: 'Saint-Leu',
    position: [-21.1665, 55.2855], zone: 'littoral-ouest',
    houle: 2.1, maree: 'descendante', clarte: 'bonne',
  },
  {
    // La côte nord n'est dans aucune des 4 zones : « hors des zones météo couvertes ».
    id: 'sainte-marie', nom: 'Sainte-Marie', commune: 'Sainte-Marie',
    position: [-20.8935, 55.5495], zone: null,
    houle: 1, maree: 'montante', clarte: 'bonne',
  },
]

export const trouverSpot = (id: string): Spot | undefined => SPOTS.find((s) => s.id === id)
