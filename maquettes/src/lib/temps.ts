/**
 * Horloge de démonstration : la date est celle du jour (R-18), l'heure est figée à 07:12
 * pour que chaque démonstration donne les mêmes heures de passage.
 */
export const HEURE_DEMO = '07:12'

export function jour(decalage: number, heureDuJour = '00:00'): Date {
  const [h, m] = heureDuJour.split(':').map(Number)
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + decalage)
  d.setHours(h, m)
  return d
}

export const maintenant = (): Date => jour(0, HEURE_DEMO)

const deux = (n: number) => String(n).padStart(2, '0')

export const dateCourte = (d: Date) => `${deux(d.getDate())}/${deux(d.getMonth() + 1)}`
export const dateLongue = (d: Date) => `${dateCourte(d)}/${d.getFullYear()}`
export const heure = (d: Date) => `${deux(d.getHours())}:${deux(d.getMinutes())}`
export const dateHeure = (d: Date) => `${dateCourte(d)} à ${heure(d)}`
export const dateIso = (d: Date) => `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`
export const jourSemaine = (d: Date) =>
  d.toLocaleDateString('fr-FR', { weekday: 'short', day: '2-digit', month: '2-digit' })

export function enMinutes(texte: string): number {
  const [h, m] = texte.split(':').map(Number)
  return h * 60 + m
}

/** Minutes depuis minuit → « HH:MM », avec « (+1 j) » après minuit. */
export function enHeure(minutes: number): string {
  const m = Math.round(minutes)
  const texte = `${deux(Math.floor(m / 60) % 24)}:${deux(m % 60)}`
  return m >= 1440 ? `${texte} (+1 j)` : texte
}

/** Durée arrondie à 5 minutes (SPEC-CALC-01). */
export function enDuree(minutes: number): string {
  const m = Math.round(minutes / 5) * 5
  const h = Math.floor(m / 60)
  return h === 0 ? `${m} min` : `${h} h ${deux(m % 60)}`
}

export const nombre = (n: number, decimales = 0) =>
  n.toLocaleString('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
