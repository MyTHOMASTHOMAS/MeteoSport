import { ETATS } from '../../constants/index.ts'
import type { Trajet } from '../../lib/trail.ts'
import type { EtatSentier } from '../../types/index.ts'
import type { Repere, Trace } from './Carte.tsx'

const PICTOS: Record<EtatSentier, string> = { ouvert: '✓', ferme: '✕', desactive: '⊖', inconnu: '?' }

const allers = (t: Trajet) => t.passages.filter((p) => p.sens === 'aller')

export const tracesTrajet = (t: Trajet): Trace[] =>
  allers(t).map((p) => ({ points: p.sentier.trace, style: p.etat.etat }))

const reperesEau = (t: Trajet, choisir?: (nom: string) => void): Repere[] =>
  t.pointsEau.map((e) => ({
    position: e.position,
    texte: '💧',
    titre: `${e.nom} (indicatif)`,
    classe: 'eau',
    onClick: choisir && (() => choisir(e.nom)),
  }))

/** Départ, arrivée, état de chaque sentier (pictogramme et nom) et points d'eau. */
export function reperesTrajet(
  t: Trajet, choisir?: { sentier: (id: string) => void; eau: (nom: string) => void },
): Repere[] {
  const passages = allers(t)
  const dernier = passages[passages.length - 1].sentier.trace
  return [
    { position: passages[0].sentier.trace[0], texte: 'D', titre: `Départ : ${t.itineraire.depart}` },
    { position: dernier[dernier.length - 1], texte: 'A', titre: `Arrivée : ${t.itineraire.arrivee}` },
    // Étiquettes alternées de part et d'autre du tracé : un état n'est jamais caché par un voisin.
    ...passages.map((p, i) => ({
      decalage: i % 2 === 0 ? 52 : -52,
      position: p.sentier.trace[Math.floor(p.sentier.trace.length / 2)],
      texte: `${PICTOS[p.etat.etat]} ${p.sentier.id}`,
      titre: `Sentier ${p.sentier.id} : ${ETATS[p.etat.etat]}`,
      classe: `sentier ${p.etat.etat}`,
      onClick: choisir && (() => choisir.sentier(p.sentier.id)),
    })),
    ...reperesEau(t, choisir?.eau),
  ]
}

/** Trajet conseillé sur la carte du trajet choisi : son nom suffit, pour ne pas cacher les états. */
export const reperesConseil = (t: Trajet, choisirEau: (nom: string) => void): Repere[] => [
  { position: t.trace[0], texte: t.itineraire.arrivee, titre: `Trajet conseillé : ${t.itineraire.arrivee}`, classe: 'conseil' },
  ...reperesEau(t, choisirEau),
]
