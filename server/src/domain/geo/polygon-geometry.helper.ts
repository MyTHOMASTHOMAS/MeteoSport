/**
 * @pendingAudit Découpe de `polygon.helper.ts` (primitives 2D) pour tenir
 * le plafond SPEC-ARCH-07 tout en gardant le DAG `geo/` plat.
 *
 * Primitives géométriques 2D partagées : point dans anneau, segments,
 * extraction des polygones d'une emprise.
 *
 * @packageDocumentation
 */
import type { MultiPolygone } from "@meteosport/shared/types/common.types.js";

/** Polygone GeoJSON (anneaux : extérieur puis trous). */
export interface PolygoneEmprise {
  readonly type: "Polygon";
  readonly coordinates: MultiPolygone["coordinates"][number];
}

/** Emprise acceptée : MultiPolygon ou Polygon. */
export type Emprise2d = MultiPolygone | PolygoneEmprise;

/** Position 2D `[lon, lat]`. */
export type Position2d = readonly [number, number];

/**
 * Extrait `[lon, lat]` d'une position GeoJSON 2D ou 3D.
 *
 * @param position - Position reçue.
 * @returns La paire longitude / latitude.
 * @throws {RangeError} Si la position est incomplète.
 */
export function xyDe(position: readonly number[]): Position2d {
  const lon = position[0];
  const lat = position[1];
  if (typeof lon !== "number" || typeof lat !== "number") {
    throw new RangeError("Position [lon, lat] attendue");
  }
  return [lon, lat];
}

/**
 * Indique si le point est sur le segment AB (colinéarité bornée).
 *
 * @param p - Point testé.
 * @param a - Extrémite A.
 * @param b - Extrémite B.
 * @returns `true` si P est sur AB.
 */
export function estSurSegment(
  p: Readonly<{ lon: number; lat: number }>,
  a: Position2d,
  b: Position2d,
): boolean {
  const cross = (p.lat - a[1]) * (b[0] - a[0]) - (p.lon - a[0]) * (b[1] - a[1]);
  if (Math.abs(cross) > 1e-12) {
    return false;
  }
  const dot = (p.lon - a[0]) * (b[0] - a[0]) + (p.lat - a[1]) * (b[1] - a[1]);
  if (dot < 0) {
    return false;
  }
  const lenSq = (b[0] - a[0]) * (b[0] - a[0]) + (b[1] - a[1]) * (b[1] - a[1]);
  return dot <= lenSq;
}

/**
 * Indique si le point est sur une arête de l'anneau.
 *
 * @param point - Point testé.
 * @param anneau - Anneau fermé.
 * @returns `true` si le point est sur la frontière.
 */
function pointDansAnneauFrontiere(
  point: Readonly<{ lon: number; lat: number }>,
  anneau: readonly (readonly number[])[],
): boolean {
  for (let i = 1; i < anneau.length; i += 1) {
    const a = anneau[i - 1];
    const b = anneau[i];
    if (
      a !== undefined &&
      b !== undefined &&
      estSurSegment(point, xyDe(a), xyDe(b))
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Test ray-casting (intérieur strict, frontière exclue).
 *
 * @param point - Point testé.
 * @param anneau - Anneau fermé.
 * @returns `true` si le point est strictement intérieur.
 */
export function pointDansAnneauStrict(
  point: Readonly<{ lon: number; lat: number }>,
  anneau: readonly (readonly number[])[],
): boolean {
  // Frontière exclue : un point posé sur une arête n'est pas intérieur.
  return (
    !pointDansAnneauFrontiere(point, anneau) && rayonCroiseImpair(point, anneau)
  );
}

/**
 * Ray-casting : le rayon issu du point croise l'anneau un nombre impair de fois.
 *
 * @param point - Point testé.
 * @param anneau - Anneau fermé.
 * @returns `true` si le nombre de croisements est impair.
 */
function rayonCroiseImpair(
  point: Readonly<{ lon: number; lat: number }>,
  anneau: readonly (readonly number[])[],
): boolean {
  let isInterior = false;
  for (let i = 0, j = anneau.length - 1; i < anneau.length; j = i, i += 1) {
    const pi = anneau[i];
    const pj = anneau[j];
    if (pi === undefined || pj === undefined) {
      continue;
    }
    const xi = pi[0];
    const yi = pi[1];
    const xj = pj[0];
    const yj = pj[1];
    if (
      typeof xi !== "number" ||
      typeof yi !== "number" ||
      typeof xj !== "number" ||
      typeof yj !== "number"
    ) {
      continue;
    }
    const intersect =
      yi > point.lat !== yj > point.lat &&
      point.lon <
        ((xj - xi) * (point.lat - yi)) / (yj - yi + Number.EPSILON) + xi;
    if (intersect) {
      isInterior = !isInterior;
    }
  }
  return isInterior;
}

/**
 * Indique si le point appartient à l'anneau (intérieur ou frontière).
 *
 * @param point - Point testé.
 * @param anneau - Anneau fermé.
 * @returns `true` si le point est dans l'anneau.
 */
export function pointDansAnneau(
  point: Readonly<{ lon: number; lat: number }>,
  anneau: readonly (readonly number[])[],
): boolean {
  for (let i = 1; i < anneau.length; i += 1) {
    const a = anneau[i - 1];
    const b = anneau[i];
    if (a === undefined || b === undefined) {
      continue;
    }
    if (estSurSegment(point, xyDe(a), xyDe(b))) {
      return true;
    }
  }
  return pointDansAnneauStrict(point, anneau);
}

/**
 * Indique si le point appartient à un polygone (extérieur moins trous).
 *
 * @param point - Point testé.
 * @param polygone - Anneaux du polygone.
 * @returns `true` si le point est dans le polygone.
 */
export function pointDansPolygoneAnneaux(
  point: Readonly<{ lon: number; lat: number }>,
  polygone: readonly (readonly (readonly number[])[])[],
): boolean {
  const exterieur = polygone[0];
  if (exterieur === undefined || !pointDansAnneau(point, exterieur)) {
    return false;
  }
  for (let i = 1; i < polygone.length; i += 1) {
    const trou = polygone[i];
    if (trou !== undefined && pointDansAnneauStrict(point, trou)) {
      return false;
    }
  }
  return true;
}

/**
 * Liste les polygones d'une emprise MultiPolygon ou Polygon.
 *
 * @param emprise - Emprise reçue.
 * @returns Les polygones (chaque entrée = liste d'anneaux).
 */
export function polygonesDe(
  emprise: Readonly<Emprise2d>,
): readonly (readonly (readonly (readonly number[])[])[])[] {
  if (emprise.type === "Polygon") {
    return Object.freeze([emprise.coordinates]);
  }
  return emprise.coordinates;
}

/**
 * Orientation relative de trois points (signe du produit vectoriel).
 *
 * @param a - Premier point.
 * @param b - Deuxième point.
 * @param c - Troisième point.
 * @returns Négatif / zéro / positif.
 */
export function orientation(
  a: Position2d,
  b: Position2d,
  c: Position2d,
): number {
  return (b[1] - a[1]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[1] - b[1]);
}

/**
 * Indique si les segments AB et CD se croisent proprement.
 *
 * @param a - A.
 * @param b - B.
 * @param c - C.
 * @param d - D.
 * @returns `true` en cas de croisement intérieur.
 */
export function segmentsSeCroisent(
  a: Position2d,
  b: Position2d,
  c: Position2d,
  d: Position2d,
): boolean {
  const o1 = orientation(a, b, c);
  const o2 = orientation(a, b, d);
  const o3 = orientation(c, d, a);
  const o4 = orientation(c, d, b);
  return o1 * o2 < 0 && o3 * o4 < 0;
}

/**
 * Segments consécutifs d'un anneau.
 *
 * @param anneau - Anneau de positions.
 * @returns Les segments `[A, B]`.
 */
function segmentsAnneau(
  anneau: readonly (readonly number[])[],
): readonly (readonly [Position2d, Position2d])[] {
  return anneau
    .slice(1)
    .map((b, i) => Object.freeze([xyDe(anneau[i]!), xyDe(b)] as const));
}

/**
 * Collecte tous les segments d'une emprise.
 *
 * @param emprise - Emprise.
 * @returns Les segments `[A, B]`.
 */
export function segmentsEmprise(
  emprise: Readonly<Emprise2d>,
): readonly (readonly [Position2d, Position2d])[] {
  return Object.freeze(
    polygonesDe(emprise).flatMap((polygone) =>
      polygone.flatMap(segmentsAnneau),
    ),
  );
}
