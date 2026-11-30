import { INVITATION_REGLEMENTATION } from '../constants/index.ts'
import { jour } from '../lib/temps.ts'
import type { Alerte, Compte, Forcage } from '../types/index.ts'

/** Comptes FICTIFS, propres à cette maquette : rien n'est envoyé ni conservé. */
export const COMPTES: Compte[] = [
  {
    email: 'julien@exemple.re',
    motDePasse: 'demo-sportif',
    admin: false,
    consentement: { accorde: true, date: jour(-6, '18:30') },
    forme: { age: 34, poids: null, taille: 178, vma: null },
    classement: ['trail', 'peche'],
  },
  {
    email: 'admin@exemple.re',
    motDePasse: 'demo-admin',
    admin: true,
    consentement: { accorde: true, date: jour(-20, '09:00') },
    forme: { age: 41, poids: 74, taille: 180, vma: 14 },
    classement: ['trail', 'peche'],
  },
]

/** Du plus récent au plus ancien. */
export const FORCAGES: Forcage[] = [
  {
    id: 'F3', type: 'forcage', sentierId: 'S3', etat: 'ferme', jusquau: jour(2, '18:00'),
    motif: 'Éboulement signalé km 2', auteur: 'admin@exemple.re', date: jour(-1, '17:40'),
  },
  {
    id: 'F2', type: 'saisie', sentierId: 'S9', etat: 'ouvert', jusquau: null,
    motif: '', auteur: 'admin@exemple.re', date: jour(-10, '09:30'),
  },
  {
    id: 'F1', type: 'forcage', sentierId: 'S3', etat: 'ferme', jusquau: null,
    motif: 'Passage endommagé', auteur: 'admin@exemple.re',
    date: jour(-18, '07:02'), retireLe: jour(-15, '09:30'),
  },
]

export const ALERTES: Alerte[] = [
  {
    id: 'A1', modele: 'requin', titre: 'Risque requin', texte: INVITATION_REGLEMENTATION,
    cibles: ['saint-paul', 'roches-noires', 'saint-leu'], jusquau: null,
  },
  {
    id: 'A2', modele: 'reserve', titre: 'Réserve naturelle marine', texte: INVITATION_REGLEMENTATION,
    cibles: ['roches-noires', 'saint-leu'], jusquau: null,
  },
  {
    id: 'A3', modele: 'libre', titre: 'Travaux signalés', texte: 'Des travaux sont en cours sur le sentier.',
    cibles: ['S1'], jusquau: jour(3, '18:00'),
  },
  {
    id: 'A4', modele: 'libre', titre: 'Éboulement signalé', texte: 'Éboulement au km 2.',
    cibles: ['S3'], jusquau: jour(2, '18:00'),
  },
  {
    id: 'A5', modele: 'libre', titre: 'Course locale', texte: 'Affluence prévue sur le sentier.',
    cibles: ['S12'], jusquau: jour(-4, '18:00'),
  },
]
