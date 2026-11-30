import { jour } from '../lib/temps.ts'
import type { HeurePrevue, ZoneId } from '../types/index.ts'

interface Profil {
  tMin: number
  tMax: number
  vent: number
  /** Heures où le vent diffère du vent courant. */
  ventHoraire?: Record<number, number>
  pluie?: Record<number, number>
}

function ciel(pluie: number, h: number): string {
  if (pluie >= 5) return 'Pluie'
  if (pluie > 0) return 'Averses'
  return h < 11 ? 'Soleil' : 'Nuageux'
}

function journee({ tMin, tMax, vent, ventHoraire = {}, pluie = {} }: Profil): HeurePrevue[] {
  return Array.from({ length: 24 }, (_, h) => {
    const mm = pluie[h] ?? 0
    const soleil = Math.max(0, Math.sin(((h - 5) / 15) * Math.PI))
    return {
      heure: h,
      ciel: ciel(mm, h),
      temperature: Math.round(tMin + (tMax - tMin) * soleil),
      vent: ventHoraire[h] ?? vent,
      pluie: mm,
    }
  })
}

/** Prévisions FICTIVES, par zone : aujourd'hui, demain, après-demain. */
export const PREVISIONS: Record<ZoneId, HeurePrevue[][]> = {
  cirques: [
    journee({ tMin: 13, tMax: 21, vent: 10, pluie: { 9: 2, 10: 12, 11: 6, 12: 4 } }),
    journee({ tMin: 13, tMax: 22, vent: 12, pluie: { 14: 3, 15: 3 } }),
    journee({ tMin: 14, tMax: 24, vent: 8 }),
  ],
  'littoral-ouest': [
    journee({ tMin: 20, tMax: 29, vent: 12, ventHoraire: { 13: 30, 14: 35, 15: 35 } }),
    journee({ tMin: 21, tMax: 29, vent: 15 }),
    journee({ tMin: 21, tMax: 30, vent: 10 }),
  ],
  plaines: [
    journee({ tMin: 12, tMax: 20, vent: 18, pluie: { 14: 3, 15: 4 } }),
    journee({ tMin: 12, tMax: 19, vent: 22, pluie: { 13: 5, 14: 6 } }),
    journee({ tMin: 11, tMax: 21, vent: 15 }),
  ],
  sommets: [
    journee({ tMin: 6, tMax: 15, vent: 22, ventHoraire: { 13: 45, 14: 48, 15: 50, 16: 46, 17: 42 } }),
    journee({ tMin: 6, tMax: 13, vent: 35 }),
    journee({ tMin: 7, tMax: 16, vent: 20 }),
  ],
}

export const DATE_PREVISION = jour(0, '05:00')
export const DATE_PREVISION_PERIMEE = jour(-1, '18:00')
export const DATE_MARINE = jour(0, '05:00')
export const DATE_VIGILANCE = jour(0, '06:00')

/** Zones touchées par la panne simulée ; les autres restent affichées (SPEC-METEO-06). */
export const ZONES_EN_PANNE: ZoneId[] = ['cirques', 'littoral-ouest']
