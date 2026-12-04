/**
 * [WEB-UTL-003] Conversion des géométries GeoJSON en positions de carte Leaflet
 * (altitude ignorée) et calcul d'emprise (`SPEC-TRAIL-02`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type {
  LigneZ,
  MultiPolygone,
  PointZ,
} from "@meteosport/shared/types/common.types.js";

import type { EmpriseCarte, PositionCarte } from "../types/map.types.js";

/**
 * Convertit une coordonnée GeoJSON `[longitude, latitude, ...]` en position Leaflet `[latitude, longitude]`.
 *
 * @param coord - Coordonnée GeoJSON.
 * @returns Paire `[latitude, longitude]` ou `null` si incomplète.
 */
function coordVersPositionCarte(
  coord: readonly number[],
): PositionCarte | null {
  const lon = coord[0];
  const lat = coord[1];
  if (lon === undefined || lat === undefined) {
    return null;
  }
  return Object.freeze([lat, lon] as const);
}

/**
 * Convertit un `PointZ` GeoJSON en position Leaflet `[latitude, longitude]`.
 *
 * @param point - Point GeoJSON à altitude.
 * @returns Position Leaflet correspondante.
 */
export function pointZVersPositionCarte(point: PointZ): PositionCarte {
  const [, lat] = point.coordinates;
  const [lon] = point.coordinates;
  return Object.freeze([lat, lon] as const);
}

/**
 * Convertit une `LigneZ` GeoJSON en liste de positions Leaflet (altitude ignorée).
 *
 * @param ligne - Ligne GeoJSON à altitude.
 * @returns Tableau figé de positions `[latitude, longitude]`.
 */
export function ligneZVersPositionsCarte(
  ligne: LigneZ,
): readonly PositionCarte[] {
  const positions: PositionCarte[] = [];
  for (const coord of ligne.coordinates) {
    const pos = coordVersPositionCarte(coord);
    if (pos !== null) {
      positions.push(pos);
    }
  }
  return Object.freeze(positions);
}

/**
 * Convertit un `MultiPolygone` GeoJSON en anneaux de positions Leaflet.
 *
 * @param multi - Multipolygone GeoJSON.
 * @returns Liste figée de polygones composés d'anneaux de positions Leaflet.
 */
export function multiPolygoneVersPolygonesCarte(
  multi: MultiPolygone,
): readonly (readonly (readonly PositionCarte[])[])[] {
  const polygones = multi.coordinates.map((polygone) =>
    Object.freeze(
      polygone.map((anneau) =>
        Object.freeze(
          anneau
            .map((coord) => coordVersPositionCarte(coord))
            .filter((pos): pos is PositionCarte => pos !== null),
        ),
      ),
    ),
  );
  return Object.freeze(polygones);
}

/**
 * Calcule l'emprise rectangulaire englobant un ensemble de positions de carte.
 *
 * @param positions - Positions `[latitude, longitude]`.
 * @returns Emprise englobante, ou `null` si la liste est vide.
 */
export function calculerEmprisePositions(
  positions: readonly PositionCarte[],
): EmpriseCarte | null {
  const premiere = positions[0];
  if (premiere === undefined) {
    return null;
  }
  let latMin = premiere[0];
  let latMax = premiere[0];
  let lonMin = premiere[1];
  let lonMax = premiere[1];
  for (const [lat, lon] of positions) {
    if (lat < latMin) latMin = lat;
    if (lat > latMax) latMax = lat;
    if (lon < lonMin) lonMin = lon;
    if (lon > lonMax) lonMax = lon;
  }
  return Object.freeze({
    sudOuest: Object.freeze([latMin, lonMin] as const),
    nordEst: Object.freeze([latMax, lonMax] as const),
  });
}
