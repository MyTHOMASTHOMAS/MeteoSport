/**
 * [SRV-DOM-001] Géométrie de ligne 3D : longueur, dénivelés et interpolation
 * le long d'un tracé WGS 84 (`SPEC-REF-01`, `SPEC-REF-04`, `ADR-007`).
 *
 * Fonctions pures et déterministes : aucune I/O, aucune horloge, aucune
 * mutation des entrées (`SPEC-ARCH-02`, `SPEC-ARCH-08`).
 *
 * @packageDocumentation
 */
import {
  distanceGeodesique,
  type PointGeographique,
} from "@meteosport/shared/utils/geo-distance.utils.js";
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

/** Point 3D nommé (lat/lon/altitude) pour les appels hors GeoJSON. */
export interface PointAltitude {
  /** Latitude WGS 84 en degrés. */
  readonly lat: number;
  /** Longitude WGS 84 en degrés. */
  readonly lon: number;
  /** Altitude en mètres. */
  readonly altitude: number;
}

/** Dénivelés positif et négatif cumulés le long d'un sens de parcours. */
export interface DenivelesTrace {
  /** Cumul des montées, en mètres (≥ 0). */
  readonly denivelePositifM: number;
  /** Cumul des descentes, en mètres (≥ 0). */
  readonly deniveleNegatifM: number;
}

/** Sens de parcours sur un tracé orienté. */
export type SensParcoursTrace = "aller" | "retour";

/**
 * Garde de type : la valeur est une coordonnée GeoJSON `[lon, lat, alt]`
 * (`Array.isArray` ne restreint pas une union contenant un tuple `readonly`).
 *
 * @param valeur - Coordonnée ou point nommé.
 * @returns `true` si c'est un tableau de coordonnées.
 */
export function estCoordonnee3d(
  valeur: unknown,
): valeur is Readonly<Coordonnee3d> {
  return Array.isArray(valeur);
}

/**
 * Convertit une coordonnée GeoJSON `[lon, lat, alt]` en point nommé.
 *
 * @param coordonnee - Triplet GeoJSON 3D.
 * @returns Le point `{ lat, lon, altitude }`.
 * @throws {RangeError} Si la coordonnée est absente ou incomplète.
 */
export function pointDepuisCoordonnee3d(
  coordonnee: Readonly<Coordonnee3d>,
): PointAltitude {
  const lon = coordonnee[0];
  const lat = coordonnee[1];
  const altitude = coordonnee[2];
  if (
    typeof lon !== "number" ||
    typeof lat !== "number" ||
    typeof altitude !== "number"
  ) {
    throw new RangeError("Coordonnée 3D [lon, lat, alt] attendue");
  }
  return { lat, lon, altitude };
}

/**
 * Convertit un point nommé en coordonnée GeoJSON 3D.
 *
 * @param point - Point à altitude.
 * @returns Le triplet `[lon, lat, alt]`.
 */
export function coordonnee3dDepuisPoint(
  point: Readonly<PointAltitude>,
): Coordonnee3d {
  return [point.lon, point.lat, point.altitude];
}

/**
 * Normalise une séquence de sommets (GeoJSON ou points nommés).
 *
 * @param sommets - Tracé reçu.
 * @returns Les points nommés, dans l'ordre.
 * @throws {RangeError} Si un sommet est invalide.
 */
function normaliserSommets(
  sommets: readonly Coordonnee3d[] | readonly PointAltitude[],
): readonly PointAltitude[] {
  if (sommets.length === 0) {
    return Object.freeze([]);
  }
  const premier = sommets[0];
  if (premier === undefined) {
    return Object.freeze([]);
  }
  if (Array.isArray(premier)) {
    return Object.freeze(
      (sommets as readonly Coordonnee3d[]).map((c, i) => {
        try {
          return pointDepuisCoordonnee3d(c);
        } catch {
          throw new RangeError(`sommets[${i}] : coordonnée 3D invalide`);
        }
      }),
    );
  }
  return Object.freeze(
    (sommets as readonly PointAltitude[]).map((p, i) => {
      if (
        typeof p !== "object" ||
        p === null ||
        typeof p.lat !== "number" ||
        typeof p.lon !== "number" ||
        typeof p.altitude !== "number"
      ) {
        throw new RangeError(
          `sommets[${i}] : point { lat, lon, altitude } attendu`,
        );
      }
      return p;
    }),
  );
}

/**
 * Distance 3D entre deux points (géodésique horizontale + Δaltitude).
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns La longueur du segment en mètres.
 */
function longueurSegment3d(
  a: Readonly<PointAltitude>,
  b: Readonly<PointAltitude>,
): number {
  const horizontal = distanceGeodesique(
    { lat: a.lat, lon: a.lon } satisfies PointGeographique,
    { lat: b.lat, lon: b.lon } satisfies PointGeographique,
  );
  const deltaAlt = b.altitude - a.altitude;
  return Math.hypot(horizontal, deltaAlt);
}

/**
 * Calcule la longueur 3D d'une ligne (somme des segments spatiaux).
 *
 * @param sommets - Sommets ordonnés du tracé (≥ 2 pour une longueur > 0).
 * @returns La longueur en mètres (0 si moins de deux sommets).
 * @throws {RangeError} Si un sommet est invalide.
 */
export function calculerLongueur3d(
  sommets: readonly Coordonnee3d[] | readonly PointAltitude[],
): number {
  const points = normaliserSommets(sommets);
  let total = 0;
  for (let i = 1; i < points.length; i += 1) {
    const precedent = points[i - 1];
    const courant = points[i];
    if (precedent === undefined || courant === undefined) {
      continue;
    }
    total += longueurSegment3d(precedent, courant);
  }
  return total;
}

/**
 * Cumule les dénivelés positif et négatif le long d'une suite de points.
 *
 * @param points - Points ordonnés dans le sens demandé.
 * @returns Les cumuls de montée et de descente (≥ 0).
 */
function cumulerDeniveles(points: readonly PointAltitude[]): DenivelesTrace {
  let denivelePositifM = 0;
  let deniveleNegatifM = 0;
  for (let i = 1; i < points.length; i += 1) {
    const precedent = points[i - 1];
    const courant = points[i];
    if (precedent === undefined || courant === undefined) {
      continue;
    }
    const delta = courant.altitude - precedent.altitude;
    if (delta > 0) {
      denivelePositifM += delta;
    } else if (delta < 0) {
      deniveleNegatifM += -delta;
    }
  }
  return Object.freeze({ denivelePositifM, deniveleNegatifM });
}

/**
 * Calcule les dénivelés positif et négatif d'un tracé dans un sens donné.
 *
 * @param sommets - Sommets du tracé orienté « aller ».
 * @param sens - Sens de parcours (`aller` = ordre reçu, `retour` = inversé).
 * @returns Les dénivelés cumulés en mètres.
 * @throws {RangeError} Si un sommet est invalide.
 */
export function calculerDeniveles(
  sommets: readonly Coordonnee3d[] | readonly PointAltitude[],
  sens: SensParcoursTrace = "aller",
): DenivelesTrace {
  const points = normaliserSommets(sommets);
  if (sens === "retour") {
    return cumulerDeniveles([...points].reverse());
  }
  return cumulerDeniveles(points);
}

/**
 * Interpole linéairement un point (altitude comprise) le long du tracé.
 *
 * L'abscisse est mesurée en longueur 3D depuis le premier sommet. Au-delà
 * des bornes, le sommet d'extrémité correspondant est renvoyé.
 *
 * @param sommets - Sommets ordonnés du tracé (≥ 1).
 * @param abscisseM - Distance curviligne 3D depuis le départ, en mètres.
 * @returns Le point interpolé figé.
 * @throws {RangeError} Si le tracé est vide ou un sommet est invalide.
 */
export function interpolerPointSurTrace(
  sommets: readonly Coordonnee3d[] | readonly PointAltitude[],
  abscisseM: number,
): PointAltitude {
  const points = normaliserSommets(sommets);
  const premier = points[0];
  if (premier === undefined) {
    throw new RangeError("Tracé vide : interpolation impossible");
  }
  if (points.length === 1 || !(abscisseM > 0)) {
    return Object.freeze({ ...premier });
  }
  let restant = abscisseM;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    if (a === undefined || b === undefined) {
      continue;
    }
    const longueur = longueurSegment3d(a, b);
    if (longueur === 0) {
      continue;
    }
    if (restant <= longueur) {
      const t = restant / longueur;
      return Object.freeze({
        lat: a.lat + (b.lat - a.lat) * t,
        lon: a.lon + (b.lon - a.lon) * t,
        altitude: a.altitude + (b.altitude - a.altitude) * t,
      });
    }
    restant -= longueur;
  }
  const dernier = points[points.length - 1];
  return Object.freeze({ ...(dernier ?? premier) });
}
