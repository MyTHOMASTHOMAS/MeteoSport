/**
 * [SRV-DOM-041] Rattachement d'un point de départ ou d'arrivée saisi au
 * graphe des sentiers du référentiel (`SPEC-TRAIL-01`, `SPEC-TRAIL-03` AC-5,
 * `ADR-007`). Au-delà de la distance maximale paramétrée, le point est
 * déclaré hors référentiel.
 *
 * @packageDocumentation
 */
import { distanceGeodesique } from "@meteosport/shared/utils/geo-distance.utils.js";

import { projeterPointSurLigne } from "../geo/index.js";

import type {
  AreteGraphe,
  EntreeRattachementPoint,
  GrapheSentiers,
  Point3d,
  PointRattache,
} from "./trail-graph.types.js";
import { altitudeVersPoint, pointVersAltitude } from "./trail-path.helper.js";

/** Résultat interne de recherche de l'arête la plus proche. */
interface MeilleureProjection {
  readonly arete: AreteGraphe;
  readonly distanceM: number;
  readonly pointProjete: Point3d;
}

/**
 * Sélectionne le nœud d'extrémité de l'arête le plus proche du point projeté.
 *
 * @param graphe - Graphe des sentiers.
 * @param arete - Arête retenue.
 * @param pointProjete - Point projeté sur l'arête.
 * @returns Identifiant du nœud le plus proche.
 */
function choisirNoeudExtremite(
  graphe: Readonly<GrapheSentiers>,
  arete: Readonly<AreteGraphe>,
  pointProjete: Readonly<Point3d>,
): string {
  const noeudDe = graphe.noeuds.get(arete.deNoeudId);
  const noeudVers = graphe.noeuds.get(arete.versNoeudId);
  if (noeudDe === undefined) {
    return arete.versNoeudId;
  }
  if (noeudVers === undefined) {
    return arete.deNoeudId;
  }
  const dDe = distanceGeodesique(pointProjete, noeudDe);
  const dVers = distanceGeodesique(pointProjete, noeudVers);
  if (dDe < dVers) {
    return arete.deNoeudId;
  }
  if (dVers < dDe) {
    return arete.versNoeudId;
  }
  return arete.deNoeudId.localeCompare(arete.versNoeudId) <= 0
    ? arete.deNoeudId
    : arete.versNoeudId;
}

/**
 * Projette un point sur l'arête la plus proche du graphe.
 *
 * @param graphe - Graphe des sentiers.
 * @param point - Point saisi.
 * @returns Meilleure projection, ou `null` si le graphe ne contient aucune arête.
 */
function trouverAretePlusProche(
  graphe: Readonly<GrapheSentiers>,
  point: Readonly<Point3d>,
): MeilleureProjection | null {
  const ptAlt = pointVersAltitude(point);
  let meilleure: MeilleureProjection | null = null;
  for (const arete of graphe.aretes) {
    if (arete.geometrie.length < 2) {
      continue;
    }
    const proj = projeterPointSurLigne(
      ptAlt,
      arete.geometrie.map(pointVersAltitude),
    );
    const estMeilleure =
      meilleure === null ||
      proj.distanceM < meilleure.distanceM ||
      (proj.distanceM === meilleure.distanceM &&
        arete.id.localeCompare(meilleure.arete.id) < 0);
    if (estMeilleure) {
      meilleure = {
        arete,
        distanceM: proj.distanceM,
        pointProjete: altitudeVersPoint(proj.point),
      };
    }
  }
  return meilleure;
}

/**
 * Rattache un point saisi (départ ou arrivée) à l'arête et à la jonction
 * les plus proches dans la limite `distanceMaximaleM`.
 *
 * @param entree - Graphe, point saisi et distance maximale de rattachement.
 * @returns Point rattaché ou signalement `hors_referentiel`.
 */
export function rattacherPoint(
  entree: Readonly<EntreeRattachementPoint>,
): PointRattache {
  const { graphe, point, distanceMaximaleM } = entree;
  const meilleure = trouverAretePlusProche(graphe, point);
  if (meilleure === null || meilleure.distanceM > distanceMaximaleM) {
    return Object.freeze({
      horsReferentiel: true,
      contrainte: "hors_referentiel",
      jonctionId: null,
      noeudId: null,
      sentierId: null,
      distanceM: meilleure?.distanceM ?? Number.POSITIVE_INFINITY,
      pointProjete: null,
    });
  }
  const noeudId = choisirNoeudExtremite(
    graphe,
    meilleure.arete,
    meilleure.pointProjete,
  );
  return Object.freeze({
    horsReferentiel: false,
    contrainte: null,
    jonctionId: noeudId,
    noeudId,
    sentierId: meilleure.arete.sentierId,
    distanceM: meilleure.distanceM,
    pointProjete: meilleure.pointProjete,
  });
}
