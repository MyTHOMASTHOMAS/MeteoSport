import { AVERTISSEMENT_EAU, ETATS, MARQUE } from '../constants/index.ts'
import type { TypeSortie } from '../types/index.ts'
import { dateIso, dateHeure } from './temps.ts'
import { nomTrajet, type Trajet } from './trail.ts'

export const MENTION_DEMO =
  'FICHIER DE DÉMONSTRATION : tracé illustratif et données fictives, à ne pas suivre sur le terrain.'

const echapper = (texte: string) =>
  texte.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/**
 * Fichier GPX 1.1 (contenu : ADR-010, décision 5). Ni donnée personnelle ni temps estimé.
 * Aucune altitude : le référentiel de démonstration n'en a pas, et on n'en invente pas.
 */
export function genererGpx(t: Trajet, type: TypeSortie, prepareLe: Date): string {
  const signales = t.passages
    .filter((p) => p.sens === 'aller' && (p.etat.etat === 'ferme' || p.etat.etat === 'desactive'))
    .map((p) => `${p.sentier.id} (${ETATS[p.etat.etat].toLowerCase()})`)
  const description = [
    MENTION_DEMO,
    'Aide à la décision indicative, ne remplace pas les bulletins officiels.',
    "Vérifiez l'état des sentiers et la météo avant de partir.",
    signales.length > 0 ? `Sentiers signalés à la préparation : ${signales.join(', ')}.` : '',
    t.pointsEau.length === 0 ? "Aucun point d'eau connu sur ce tracé." : '',
    AVERTISSEMENT_EAU,
    `Préparé le ${dateHeure(prepareLe)} (heure de La Réunion), ${type === 'aller' ? 'aller simple' : 'aller-retour'}.`,
  ].filter(Boolean).join(' ')

  const points = t.pointsEau.map(
    (p) => `  <wpt lat="${p.position[0]}" lon="${p.position[1]}">
    <name>${echapper(`${p.nom} (indicatif)`)}</name>
    <desc>${echapper(AVERTISSEMENT_EAU)}</desc>
  </wpt>`,
  )
  const trace = t.trace.map(([lat, lon]) => `      <trkpt lat="${lat}" lon="${lon}"/>`)
  const nom = echapper(nomTrajet(t))

  return `${[
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<gpx version="1.1" creator="${echapper(MARQUE)}" xmlns="http://www.topografix.com/GPX/1/1" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:schemaLocation="http://www.topografix.com/GPX/1/1 http://www.topografix.com/GPX/1/1/gpx.xsd">`,
    '  <metadata>',
    `    <name>${nom}</name>`,
    `    <desc>${echapper(description)}</desc>`,
    `    <time>${prepareLe.toISOString()}</time>`,
    '  </metadata>',
    ...points,
    '  <trk>',
    `    <name>${nom}</name>`,
    `    <desc>${echapper(MENTION_DEMO)}</desc>`,
    '    <trkseg>',
    ...trace,
    '    </trkseg>',
    '  </trk>',
    '</gpx>',
  ].join('\n')}\n`
}

const translitterer = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

export const nomFichierGpx = (t: Trajet, date: Date) =>
  `meteosport_${translitterer(t.itineraire.depart)}_${translitterer(t.itineraire.arrivee)}_${dateIso(date)}.gpx`
