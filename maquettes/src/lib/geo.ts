import type { Point } from '../types/index.ts'

const rad = (degres: number) => (degres * Math.PI) / 180

/** Distance à vol d'oiseau, en km. */
export function distance(a: Point, b: Point): number {
  const h =
    Math.sin(rad(b[0] - a[0]) / 2) ** 2 +
    Math.cos(rad(a[0])) * Math.cos(rad(b[0])) * Math.sin(rad(b[1] - a[1]) / 2) ** 2
  return 2 * 6371 * Math.asin(Math.sqrt(h))
}

export function longueur(trace: Point[]): number {
  let total = 0
  for (let i = 1; i < trace.length; i++) total += distance(trace[i - 1], trace[i])
  return total
}

const PAS = 12

function avecLacets(passages: Point[], amplitude: number): Point[] {
  const trace: Point[] = []
  for (let i = 1; i < passages.length; i++) {
    const [a, b] = [passages[i - 1], passages[i]]
    const norme = Math.hypot(b[0] - a[0], b[1] - a[1])
    for (let k = 0; k < PAS; k++) {
      const t = k / PAS
      // Nul aux extrémités : les jonctions entre sentiers restent exactes.
      const ecart = (amplitude * Math.sin(t * Math.PI * 4)) / norme
      trace.push([
        a[0] + (b[0] - a[0]) * t - (b[1] - a[1]) * ecart,
        a[1] + (b[1] - a[1]) * t + (b[0] - a[0]) * ecart,
      ])
    }
  }
  trace.push(passages[passages.length - 1])
  return trace
}

/**
 * Tracé ILLUSTRATIF (ce n'est pas un relevé) qui passe par les points donnés et dont la
 * longueur égale la distance affichée : la trace exportée reste cohérente avec l'écran.
 */
export function traceIllustratif(passages: Point[], km: number): Point[] {
  let bas = 0
  let haut = 0.05
  for (let i = 0; i < 40; i++) {
    const milieu = (bas + haut) / 2
    if (longueur(avecLacets(passages, milieu)) < km) bas = milieu
    else haut = milieu
  }
  return avecLacets(passages, bas).map(([lat, lon]) => [Number(lat.toFixed(6)), Number(lon.toFixed(6))])
}
