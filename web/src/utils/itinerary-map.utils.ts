/**
 * @pendingAudit Données de la carte plein écran d'un itinéraire : départ,
 * arrivée et état de chaque sentier (`ECR-TRAIL-04`, `R-08`).
 *
 * @packageDocumentation
 */
import type { Trajet, Troncon } from '@meteosport/shared/types/itinerary.types.js';

import type { PositionCarte } from '../types/map.types.js';

/** État effectif d'un sentier. */
export type EtatTrace = Trajet['sentiers'][number]['etat']['etat'];

/** Tracé d'un tronçon avec l'état de son sentier. */
export interface TraceEtat {
  readonly cle: string;
  readonly sentierId: string;
  readonly nom: string;
  readonly etat: EtatTrace;
  readonly positions: readonly [number, number][];
}

/** Libellé de chaque état, écrit en toutes lettres dans la légende et les repères. */
export const LIBELLES_ETAT_TRACE: Readonly<Record<EtatTrace, string>> = Object.freeze({
  ouvert: 'ouvert',
  ferme: 'fermé',
  desactive: 'désactivé',
  inconnu: 'état inconnu',
});

/** Pictogramme de chaque état : la couleur n'est jamais le seul repère. */
export const PICTOS_ETAT_TRACE: Readonly<Record<EtatTrace, string>> = Object.freeze({
  ouvert: '✓',
  ferme: '✖',
  desactive: '⛔',
  inconnu: '?',
});

/**
 * Positions Leaflet d'un tronçon, dans son sens de parcours.
 *
 * @param troncon - Tronçon du trajet.
 * @returns Positions `[latitude, longitude]`.
 */
export function positionsTroncon(troncon: Troncon): [number, number][] {
  return troncon.trace.coordinates.map((coord) => [coord[1], coord[0]]);
}

/**
 * Départ et arrivée du trajet : début et fin du parcours à l'aller.
 *
 * @param trajet - Trajet affiché.
 * @returns Positions du départ et de l'arrivée, `null` sans tracé.
 */
export function extremitesTrajet(trajet: Trajet): {
  readonly depart: PositionCarte | null;
  readonly arrivee: PositionCarte | null;
} {
  const aller = trajet.troncons.filter((troncon) => troncon.sens === 'aller');
  const premier = aller[0];
  const dernier = aller.at(-1);
  return {
    depart: premier ? (positionsTroncon(premier)[0] ?? null) : null,
    arrivee: dernier ? (positionsTroncon(dernier).at(-1) ?? null) : null,
  };
}

/**
 * Tracés à dessiner, chacun avec le nom et l'état de son sentier.
 *
 * @param trajet - Trajet affiché.
 * @returns Un tracé par tronçon.
 */
export function tracesParEtat(trajet: Trajet): readonly TraceEtat[] {
  const sentiers = new Map(trajet.sentiers.map((sentier) => [sentier.id, sentier]));
  return trajet.troncons.map((troncon) => {
    const sentier = sentiers.get(troncon.sentierId);
    return {
      cle: `${troncon.sens}-${troncon.ordre}`,
      sentierId: troncon.sentierId,
      nom: sentier?.nom ?? 'Sentier',
      etat: sentier?.etat.etat ?? 'inconnu',
      positions: positionsTroncon(troncon),
    };
  });
}

/**
 * Repères à poser sur les sentiers qui ne sont pas ouverts, un par sentier.
 *
 * @param trajet - Trajet affiché.
 * @returns Tracé de référence et position du repère, au milieu du tracé.
 */
export function reperesEtat(
  trajet: Trajet,
): readonly (TraceEtat & { readonly position: [number, number] })[] {
  const reperes = new Map<string, TraceEtat & { readonly position: [number, number] }>();
  for (const trace of tracesParEtat(trajet)) {
    const position = milieu(trace.positions);
    if (trace.etat !== 'ouvert' && position !== null && !reperes.has(trace.sentierId)) {
      reperes.set(trace.sentierId, { ...trace, position });
    }
  }
  return [...reperes.values()];
}

/** Point situé à mi-parcours d'un tracé (en nombre de segments). */
function milieu(positions: readonly [number, number][]): [number, number] | null {
  const avant = positions[Math.floor((positions.length - 1) / 2)];
  const apres = positions[Math.ceil((positions.length - 1) / 2)];
  if (!avant || !apres) {
    return null;
  }
  return [(avant[0] + apres[0]) / 2, (avant[1] + apres[1]) / 2];
}
