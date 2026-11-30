import { PARAMS, SPORTS, ZONES } from '../constants/index.ts'
import { trouverLieu } from '../mocks/lieux.ts'
import { itineraire, PANEL_PILOTE } from '../mocks/trail.ts'
import type { Sport, Verdict } from '../types/index.ts'
import { distance } from './geo.ts'
import { spotsProches } from './peche.ts'
import { HEURE_DEMO } from './temps.ts'
import { calculerTrajet, zoneEnPanne, type Contexte, type Profil } from './trail.ts'

export type Issue = 'vigilance' | 'aucune' | 'equivalent' | 'devant'

export interface Comparaison {
  scores: Record<Sport, number>
  /** Justification sans nom de sentier ni de spot (SPEC-COMP-01). */
  raisons: Record<Sport, string[]>
  issue: Issue
  propice: Sport | null
  /** Zones dont la prévision manque : le score est calculé sur les critères restants. */
  zonesManquantes: string[]
}

const BASE: Record<Verdict, number> = { favorable: 72, defavorable: 45, 'a-risque': 20 }
const RAISON_TRAIL: Record<Verdict, string> = {
  favorable: 'Des sentiers pilotes proches sont ouverts, sans critère météo gênant.',
  defavorable: 'Sur les sentiers pilotes proches, au moins un critère est défavorable ou non évaluable.',
  'a-risque': 'Les sentiers pilotes proches sont à risque : règle de sécurité ou météo dangereuse.',
}

/** Score de démonstration : sa formule n'est pas définie par SPEC-COMP-01. */
export function comparer(
  depart: string, dureeH: number, classement: [Sport, Sport], profil: Profil, ctx: Contexte,
): Comparaison | null {
  const origine = trouverLieu(depart)?.position
  if (!origine) return null

  const criteres = { heureDepart: HEURE_DEMO, type: 'aller-retour' as const, remplacements: {} }
  const trails = PANEL_PILOTE.map((id) => calculerTrajet(itineraire(id), criteres, profil, ctx))
    .map((trajet) => {
      const km = distance(origine, trajet.trace[0])
      const tropLong = Math.max(0, trajet.duree / 60 - dureeH)
      return { trajet, km, tropLong, score: Math.round(Math.max(0, BASE[trajet.verdict] - tropLong * 3 - km * 0.4)) }
    })
    .filter((t) => t.km <= PARAMS.rayonProcheKm)
    .sort((a, b) => b.score - a.score)
  const spots = spotsProches(depart, dureeH, ctx)

  const trail = trails[0]
  const peche = spots[0]
  const raisons: Comparaison['raisons'] = { trail: [], peche: [] }
  if (!trail) raisons.trail.push(`Aucun sentier pilote à moins de ${PARAMS.rayonProcheKm} km.`)
  else {
    raisons.trail.push(RAISON_TRAIL[trail.trajet.verdict])
    if (trail.tropLong > 0) raisons.trail.push('Le parcours le mieux noté dépasse votre temps disponible.')
  }
  if (!peche) raisons.peche.push(`Aucun spot à moins de ${PARAMS.rayonProcheKm} km.`)
  else {
    const textes = (type: string) => peche.criteres.filter((c) => c.type === type).map((c) => c.texte)
    raisons.peche.push(`${textes('favorable').length} critères favorables sur ${peche.criteres.length}.`)
    if (textes('defavorable').length > 0) raisons.peche.push(`À surveiller : ${textes('defavorable').join(' ; ')}.`)
    if (textes('indisponible').length > 0) raisons.peche.push(`${textes('indisponible').join(' ; ')}.`)
  }

  const zones = new Set([
    ...trails.flatMap((t) => t.trajet.sentiers.map((s) => s.zone)),
    ...spots.flatMap((s) => (s.spot.zone ? [s.spot.zone] : [])),
  ])
  const scores = { trail: trail?.score ?? 0, peche: peche?.score ?? 0 }
  const trailDefavorable = !trail || trail.trajet.verdict !== 'favorable'
  const pecheDefavorable = scores.peche < PARAMS.scoreDefavorable

  let issue: Issue = 'devant'
  let propice: Sport | null = scores.trail >= scores.peche ? 'trail' : 'peche'
  if (ctx.vigilance) {
    issue = 'vigilance'
    propice = null
  } else if (trailDefavorable && pecheDefavorable) {
    // Prime sur l'équivalence (SPEC-COMP-02 AC-2).
    issue = 'aucune'
    propice = null
  } else if (Math.abs(scores.trail - scores.peche) < PARAMS.seuilEquivalence) {
    issue = 'equivalent'
    propice = classement[0]
  }
  return {
    scores, raisons, issue, propice,
    zonesManquantes: [...zones].filter((z) => zoneEnPanne(z, ctx)).map((z) => ZONES[z]),
  }
}

export const titreIssue = (c: Comparaison): string => {
  if (c.issue === 'vigilance') return 'Vigilance officielle majeure'
  if (c.issue === 'aucune') return "Aucune sortie n'est recommandée"
  if (c.issue === 'equivalent') return 'Scores équivalents'
  return `${c.propice === 'trail' ? 'Le' : 'La'} ${SPORTS[c.propice ?? 'trail'].toLowerCase()} est l'activité la plus propice`
}
