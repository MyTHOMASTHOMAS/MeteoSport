import { PARAMS, ZONES } from '../constants/index.ts'
import { trouverLieu, SPOTS } from '../mocks/lieux.ts'
import { DATE_MARINE, PREVISIONS } from '../mocks/meteo.ts'
import type { HeurePrevue, Spot } from '../types/index.ts'
import { distance } from './geo.ts'
import { dateCourte, dateHeure, enHeure, enMinutes, HEURE_DEMO, jour, nombre } from './temps.ts'
import { dateDonneeZone, zoneEnPanne, type Contexte } from './trail.ts'

export interface CriterePeche {
  type: 'favorable' | 'defavorable' | 'indisponible'
  texte: string
  /** Date de la donnée, ou dernière mise à jour connue si elle est indisponible. */
  date: string
}

export interface SpotClasse {
  spot: Spot
  km: number
  score: number
  criteres: CriterePeche[]
}

/** Créneau sur place, à partir de l'heure courante (hypothèse de SPEC-PECHE-01). */
export function creneau(dureeH: number) {
  const debut = enMinutes(HEURE_DEMO)
  return { debut, fin: debut + dureeH * 60, texte: `de ${HEURE_DEMO} à ${enHeure(debut + dureeH * 60)}` }
}

function heuresDuCreneau(spot: Spot, dureeH: number): HeurePrevue[] {
  if (!spot.zone) return []
  const { debut, fin } = creneau(dureeH)
  return PREVISIONS[spot.zone][0].filter((h) => (h.heure + 1) * 60 > debut && h.heure * 60 < fin)
}

/** Message d'indisponibilité : il nomme toujours le spot et, si elle existe, la zone (SPEC-METEO-06). */
export function meteoIndisponible(spot: Spot, ctx: Contexte): string | null {
  if (!spot.zone) return `${spot.nom} est hors des zones météo couvertes.`
  if (zoneEnPanne(spot.zone, ctx)) return `Prévision indisponible pour la zone ${ZONES[spot.zone]} (${spot.nom}).`
  return null
}

export function criteresDuSpot(spot: Spot, dureeH: number, ctx: Contexte): CriterePeche[] {
  const si = (favorable: boolean): CriterePeche['type'] => (favorable ? 'favorable' : 'defavorable')
  const marine = `Donnée Open-Meteo du ${dateHeure(DATE_MARINE)}`
  const criteres: CriterePeche[] = []

  if (spot.zone && !zoneEnPanne(spot.zone, ctx)) {
    const heures = heuresDuCreneau(spot, dureeH)
    const vent = Math.max(...heures.map((h) => h.vent))
    const pluie = Math.max(...heures.map((h) => h.pluie))
    const date = `Donnée du ${dateHeure(dateDonneeZone(spot.zone, ctx))}`
    criteres.push(
      { type: si(vent <= 20), texte: `Vent ${vent <= 20 ? 'faible' : 'fort'}, ${vent} km/h au maximum`, date },
      { type: si(pluie === 0), texte: pluie === 0 ? 'Pas de pluie prévue' : `Pluie prévue, ${pluie} mm/h au maximum`, date },
      {
        type: si(spot.clarte === 'bonne'),
        texte: `Clarté de l'eau : ${spot.clarte} (estimation d'après les pluies récentes)`,
        date,
      },
    )
  } else {
    const date = spot.zone
      ? `Dernière mise à jour : ${dateHeure(dateDonneeZone(spot.zone, ctx))}`
      : 'Hors des zones météo couvertes'
    for (const nom of ['Vent', 'Pluie', "Clarté de l'eau"]) {
      criteres.push({ type: 'indisponible', texte: `${nom} : indisponible`, date })
    }
  }

  criteres.push(
    { type: si(spot.houle <= 1.5), texte: `Houle ${nombre(spot.houle, 1)} m (précision limitée près des côtes)`, date: marine },
    { type: si(spot.maree === 'montante'), texte: `Marée ${spot.maree} (tendance estimée)`, date: marine },
    { type: 'favorable', texte: 'Solunaire : période majeure', date: `Calculé pour le ${dateCourte(jour(0))}` },
  )
  return criteres
}

/**
 * Pondération de démonstration : chaque critère favorable compte pareil, un critère
 * indisponible n'apporte aucun point, et la distance pèse sans exclure de spot.
 */
export function classerSpots(depart: string, dureeH: number, ctx: Contexte): SpotClasse[] {
  const origine = trouverLieu(depart)?.position
  if (!origine) return []
  return SPOTS.map((spot) => {
    const criteres = criteresDuSpot(spot, dureeH, ctx)
    const km = distance(origine, spot.position)
    const favorables = criteres.filter((c) => c.type === 'favorable').length
    const score = Math.round(Math.max(0, (favorables / criteres.length) * 70 - km * 0.6))
    return { spot, km, score, criteres }
  }).sort((a, b) => b.score - a.score || a.km - b.km)
}

/** Spots pris en compte par le comparateur. */
export const spotsProches = (depart: string, dureeH: number, ctx: Contexte) =>
  classerSpots(depart, dureeH, ctx).filter((s) => s.km <= PARAMS.rayonProcheKm)
