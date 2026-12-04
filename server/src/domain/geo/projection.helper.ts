/**
 * [SRV-DOM-002] Projection d'un point sur une ligne, distance point–ligne et
 * abscisse curviligne (`SPEC-REF-01`, `SPEC-CALC-05`, `ADR-007`).
 *
 * Les distances horizontales utilisent la géodésique WGS 84 de `shared`.
 * Fonctions pures : zéro I/O, zéro mutation des entrées (`SPEC-ARCH-02`).
 *
 * @packageDocumentation
 */
import {
  distanceGeodesique,
  type PointGeographique,
} from "@meteosport/shared/utils/geo-distance.utils.js";
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

import {
  calculerLongueur3d,
  estCoordonnee3d,
  pointDepuisCoordonnee3d,
  type PointAltitude,
} from "./line-geometry.helper.js";

/** Résultat de la projection d'un point sur une polyligne. */
export interface ProjectionSurLigne {
  /** Point projeté (sur le segment le plus proche). */
  readonly point: PointAltitude;
  /** Distance horizontale du point saisi au point projeté, en mètres. */
  readonly distanceM: number;
  /** Abscisse curviligne 3D depuis le premier sommet, en mètres. */
  readonly abscisseCurviligneM: number;
  /** Index du segment porteur (0 = premier segment). */
  readonly indexSegment: number;
}

/**
 * Normalise un point saisi (GeoJSON, nommé 3D ou 2D avec altitude facultative).
 *
 * @param point - Point à normaliser.
 * @returns Le point à altitude (0 si absente).
 * @throws {RangeError} Si les coordonnées sont invalides.
 */
function normaliserPoint(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique & { readonly altitude?: number | null }>,
): PointAltitude {
  if (estCoordonnee3d(point)) {
    return pointDepuisCoordonnee3d(point);
  }
  const lat = point.lat;
  const lon = point.lon;
  if (typeof lat !== "number" || typeof lon !== "number") {
    throw new RangeError("Point { lat, lon } attendu");
  }
  const altitude =
    "altitude" in point && typeof point.altitude === "number"
      ? point.altitude
      : 0;
  return { lat, lon, altitude };
}

/**
 * Normalise les sommets d'une ligne.
 *
 * @param ligne - Sommets GeoJSON ou nommés.
 * @returns Les points nommés.
 * @throws {RangeError} Si la ligne a moins de deux sommets valides.
 */
function normaliserLigne(
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
): readonly PointAltitude[] {
  if (ligne.length < 2) {
    throw new RangeError("Une ligne compte au moins deux sommets");
  }
  const premier = ligne[0];
  if (premier === undefined) {
    throw new RangeError("Une ligne compte au moins deux sommets");
  }
  if (Array.isArray(premier)) {
    return Object.freeze(
      (ligne as readonly Coordonnee3d[]).map((c) => pointDepuisCoordonnee3d(c)),
    );
  }
  return Object.freeze([...(ligne as readonly PointAltitude[])]);
}

/**
 * Projette un point sur le segment AB dans le plan lat/lon local.
 *
 * @param point - Point à projeter.
 * @param a - Extrémite A du segment.
 * @param b - Extrémite B du segment.
 * @returns Le point projeté borné à [A, B] et le paramètre t ∈ [0, 1].
 */
function projeterSurSegment(
  point: Readonly<PointAltitude>,
  a: Readonly<PointAltitude>,
  b: Readonly<PointAltitude>,
): { readonly point: PointAltitude; readonly t: number } {
  const dx = b.lon - a.lon;
  const dy = b.lat - a.lat;
  const longueurCarree = dx * dx + dy * dy;
  if (longueurCarree === 0) {
    return { point: { ...a }, t: 0 };
  }
  const tBrut =
    ((point.lon - a.lon) * dx + (point.lat - a.lat) * dy) / longueurCarree;
  const t = Math.min(1, Math.max(0, tBrut));
  return {
    point: {
      lat: a.lat + dy * t,
      lon: a.lon + dx * t,
      altitude: a.altitude + (b.altitude - a.altitude) * t,
    },
    t,
  };
}

/**
 * Projette un point sur la polyligne la plus proche (distance horizontale).
 *
 * @param point - Point saisi.
 * @param ligne - Polyligne 3D.
 * @returns La projection (point, distance, abscisse, index de segment).
 * @throws {RangeError} Si le point ou la ligne est invalide.
 */
export function projeterPointSurLigne(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique & { readonly altitude?: number | null }>,
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
): ProjectionSurLigne {
  const p = normaliserPoint(point);
  const sommets = normaliserLigne(ligne);
  let meilleure: ProjectionSurLigne | undefined;
  let abscisseAvant = 0;

  for (let i = 1; i < sommets.length; i += 1) {
    const a = sommets[i - 1];
    const b = sommets[i];
    if (a === undefined || b === undefined) {
      continue;
    }
    const { point: projete, t } = projeterSurSegment(p, a, b);
    const distanceM = distanceGeodesique(
      { lat: p.lat, lon: p.lon },
      { lat: projete.lat, lon: projete.lon },
    );
    const longueurSegment = calculerLongueur3d([a, b]);
    const candidate: ProjectionSurLigne = Object.freeze({
      point: Object.freeze({ ...projete }),
      distanceM,
      abscisseCurviligneM: abscisseAvant + longueurSegment * t,
      indexSegment: i - 1,
    });
    if (meilleure === undefined || distanceM < meilleure.distanceM) {
      meilleure = candidate;
    }
    abscisseAvant += longueurSegment;
  }

  if (meilleure === undefined) {
    const repli = sommets[0] ?? {
      lat: p.lat,
      lon: p.lon,
      altitude: p.altitude,
    };
    return Object.freeze({
      point: Object.freeze({ ...repli }),
      distanceM: 0,
      abscisseCurviligneM: 0,
      indexSegment: 0,
    });
  }
  return meilleure;
}

/**
 * Calcule la distance horizontale d'un point à une polyligne.
 *
 * @param point - Point saisi.
 * @param ligne - Polyligne 3D.
 * @returns La distance en mètres.
 * @throws {RangeError} Si le point ou la ligne est invalide.
 */
export function distancePointLigne(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique & { readonly altitude?: number | null }>,
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
): number {
  return projeterPointSurLigne(point, ligne).distanceM;
}

/**
 * Calcule l'abscisse curviligne 3D de la projection d'un point sur une ligne.
 *
 * @param point - Point saisi.
 * @param ligne - Polyligne 3D.
 * @returns L'abscisse en mètres depuis le premier sommet.
 * @throws {RangeError} Si le point ou la ligne est invalide.
 */
export function abscisseCurviligneSurLigne(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique & { readonly altitude?: number | null }>,
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
): number {
  return projeterPointSurLigne(point, ligne).abscisseCurviligneM;
}
