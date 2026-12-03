/**
 * @pendingAudit Extraction du parcours d'arête et des coupures depuis
 * `zone-cutting.engine.ts` pour tenir SPEC-ARCH-07 (plafond 300 lignes).
 *
 * Interpolation le long d'un segment 3D, recherche des paramètres de
 * coupure (altitude et changement de zone) (`SPEC-METEO-02` cas limite 5).
 *
 * @packageDocumentation
 */
import type { Point3D, ZoneMeteo } from "./zone-segment.types.js";
import {
  identifiantZoneDuPoint,
  seuilsAltitudeZones,
} from "./zone-membership.helper.js";

/**
 * Interpole linéairement un point entre deux extrémités.
 *
 * @param debut - Extrémite de départ.
 * @param fin - Extrémite d'arrivée.
 * @param t - Paramètre dans `[0 ; 1]`.
 * @returns Le point interpolé figé.
 */
export function interpolerSegment3d(
  debut: Readonly<Point3D>,
  fin: Readonly<Point3D>,
  t: number,
): Point3D {
  return Object.freeze({
    longitude: debut.longitude + (fin.longitude - debut.longitude) * t,
    latitude: debut.latitude + (fin.latitude - debut.latitude) * t,
    altitude: debut.altitude + (fin.altitude - debut.altitude) * t,
  });
}

/**
 * Paramètres `t` où l'altitude du segment croise un seuil de zone.
 *
 * @param debut - Extrémite A.
 * @param fin - Extrémite B.
 * @param zones - Découpage (seuils min/max).
 * @returns Les `t` strictement dans `]0 ; 1[`, triés.
 */
export function coupuresAltitudeSurSegment(
  debut: Readonly<Point3D>,
  fin: Readonly<Point3D>,
  zones: readonly ZoneMeteo[],
): readonly number[] {
  const delta = fin.altitude - debut.altitude;
  if (delta === 0) {
    return Object.freeze([]);
  }
  const trouves: number[] = [];
  for (const seuil of seuilsAltitudeZones(zones)) {
    const t = (seuil - debut.altitude) / delta;
    if (t > 0 && t < 1) {
      trouves.push(t);
    }
  }
  trouves.sort((a, b) => a - b);
  return Object.freeze(trouves);
}

/** Segment 3D paramétré pour l'affinage de transition de zone. */
interface SegmentTransitionZone {
  readonly debut: Point3D;
  readonly fin: Point3D;
  readonly tLo: number;
  readonly tHi: number;
}

/**
 * Affine par dichotomie le premier `t` où la zone diffère de `zoneDepart`.
 *
 * @param segment - Extrémités et bornes `t` de l'intervalle à affiner.
 * @param zoneDepart - Identifiant au départ de l'intervalle.
 * @param zones - Découpage.
 * @returns Le `t` de transition.
 */
function affinerTransitionZone(
  segment: Readonly<SegmentTransitionZone>,
  zoneDepart: string | null,
  zones: readonly ZoneMeteo[],
): number {
  let lo = segment.tLo;
  let hi = segment.tHi;
  for (let i = 0; i < 48; i += 1) {
    const mid = (lo + hi) / 2;
    const zoneMid = identifiantZoneDuPoint(
      interpolerSegment3d(segment.debut, segment.fin, mid),
      zones,
    );
    if (zoneMid === zoneDepart) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return hi;
}

/**
 * Paramètres `t` où la zone météo change le long d'un segment.
 *
 * @param debut - Extrémite A.
 * @param fin - Extrémite B.
 * @param zones - Découpage.
 * @returns Les `t` de transition dans `]0 ; 1[`.
 */
export function coupuresZoneSurSegment(
  debut: Readonly<Point3D>,
  fin: Readonly<Point3D>,
  zones: readonly ZoneMeteo[],
): readonly number[] {
  const echantillons = 64;
  const transitions: number[] = [];
  let zoneCourante = identifiantZoneDuPoint(debut, zones);
  for (let i = 1; i <= echantillons; i += 1) {
    const t = i / echantillons;
    const zone = identifiantZoneDuPoint(
      interpolerSegment3d(debut, fin, t),
      zones,
    );
    if (zone === zoneCourante) {
      continue;
    }
    const tPrec = (i - 1) / echantillons;
    transitions.push(
      affinerTransitionZone(
        { debut, fin, tLo: tPrec, tHi: t },
        zoneCourante,
        zones,
      ),
    );
    zoneCourante = zone;
  }
  return Object.freeze(transitions);
}

/**
 * Fusionne et déduplique des paramètres `t` sur un segment, avec 0 et 1.
 *
 * @param coupures - Paramètres intérieurs.
 * @returns Suite croissante incluant les extrémités.
 */
export function normaliserParametresSegment(
  coupures: readonly number[],
): readonly number[] {
  const tries = [0, ...coupures.filter((t) => t > 0 && t < 1), 1].sort(
    (a, b) => a - b,
  );
  const resultat: number[] = [];
  for (const t of tries) {
    const dernier = resultat[resultat.length - 1];
    if (dernier !== undefined && Math.abs(t - dernier) < 1e-12) {
      continue;
    }
    resultat.push(t);
  }
  return Object.freeze(resultat);
}

/**
 * Distance 3D simplifiée (Δlon/Δlat en degrés convertis + Δaltitude).
 * Suffisante pour des parts relatives sur un même tracé local.
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns Une longueur relative positive.
 */
export function longueurRelative3d(
  a: Readonly<Point3D>,
  b: Readonly<Point3D>,
): number {
  const metresParDegLon =
    111_320 * Math.cos(((a.latitude + b.latitude) / 2) * (Math.PI / 180));
  const dx = (b.longitude - a.longitude) * metresParDegLon;
  const dy = (b.latitude - a.latitude) * 110_540;
  const dz = b.altitude - a.altitude;
  return Math.hypot(dx, dy, dz);
}

/**
 * Cumule montée et descente le long d'une polyligne.
 *
 * @param points - Sommets ordonnés (≥ 1).
 * @returns `{ monteeM, descenteM }`.
 */
export function cumulerDenivelesPoints(points: readonly Point3D[]): {
  readonly monteeM: number;
  readonly descenteM: number;
} {
  let monteeM = 0;
  let descenteM = 0;
  for (let i = 1; i < points.length; i += 1) {
    const prec = points[i - 1];
    const cour = points[i];
    if (prec === undefined || cour === undefined) {
      continue;
    }
    const delta = cour.altitude - prec.altitude;
    if (delta > 0) {
      monteeM += delta;
    } else if (delta < 0) {
      descenteM += -delta;
    }
  }
  return Object.freeze({ monteeM, descenteM });
}
