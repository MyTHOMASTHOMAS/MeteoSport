/**
 * @pendingAudit Formules astronomiques isolées de `solunar.engine.ts` pour
 * tenir SPEC-ARCH-07 ; référence Jean Meeus, *Astronomical Algorithms*
 * (`SPEC-METEO-01` AC-6, `CASE-METEO-37`, `ADR-005`).
 *
 * Calculs purs (jour julien, Soleil, Lune) : aucun module Node I/O, aucune
 * horloge implicite — seuls des `Date` fournis en argument.
 *
 * @packageDocumentation
 */
import {
  TERMES_LATITUDE_LUNE,
  TERMES_LONGITUDE_LUNE,
} from "./solunar-moon-terms.constants.js";

/** Point géographique pour les calculs locaux. */
export interface PointLatLon {
  /** Latitude WGS 84 en degrés. */
  readonly latitude: number;
  /** Longitude WGS 84 en degrés. */
  readonly longitude: number;
}

/**
 * Convertit des degrés en radians.
 *
 * @param degres - Angle en degrés.
 * @returns L'angle en radians.
 */
export function enRadians(degres: number): number {
  return (degres * Math.PI) / 180;
}

/**
 * Convertit des radians en degrés.
 *
 * @param radians - Angle en radians.
 * @returns L'angle en degrés.
 */
export function enDegres(radians: number): number {
  return (radians * 180) / Math.PI;
}

/**
 * Ramène un angle en degrés dans `[0 ; 360[`.
 *
 * @param degres - Angle quelconque.
 * @returns L'angle normalisé.
 */
export function normaliserDegres(degres: number): number {
  const x = degres % 360;
  return x < 0 ? x + 360 : x;
}

/**
 * Jour julien (UTC) d'un instant, indépendant du fuseau processus.
 *
 * @param instant - Instant absolu.
 * @returns Le jour julien (fractionnaire).
 */
export function jourJulien(instant: Date): number {
  return instant.getTime() / 86_400_000 + 2_440_587.5;
}

/**
 * Siècles juliens depuis J2000.0.
 *
 * @param jd - Jour julien.
 * @returns T en siècles.
 */
export function sieclesJ2000(jd: number): number {
  return (jd - 2_451_545.0) / 36_525;
}

/**
 * Longitude écliptique géocentrique apparente du Soleil (Meeus ch. 25).
 *
 * @param jd - Jour julien.
 * @returns Longitude en degrés `[0 ; 360[`.
 */
export function longitudeSoleil(jd: number): number {
  const siecles = sieclesJ2000(jd);
  const longitudeMoyenne = normaliserDegres(
    280.46646 + 36_000.76983 * siecles + 0.0003032 * siecles * siecles,
  );
  const anomalieMoyenne = normaliserDegres(
    357.52911 + 35_999.05029 * siecles - 0.0001537 * siecles * siecles,
  );
  const anomalieMoyenneRad = enRadians(anomalieMoyenne);
  const equationCentre =
    (1.914602 - 0.004817 * siecles - 0.000014 * siecles * siecles) *
      Math.sin(anomalieMoyenneRad) +
    (0.019993 - 0.000101 * siecles) * Math.sin(2 * anomalieMoyenneRad) +
    0.000289 * Math.sin(3 * anomalieMoyenneRad);
  return normaliserDegres(longitudeMoyenne + equationCentre);
}

/**
 * Obliquité moyenne de l'écliptique (Meeus).
 *
 * @param jd - Jour julien.
 * @returns Obliquité en degrés.
 */
export function obliquiteMoyenne(jd: number): number {
  const siecles = sieclesJ2000(jd);
  return (
    23.439291 -
    0.0130042 * siecles -
    0.00000016 * siecles * siecles +
    0.000000504 * siecles * siecles * siecles
  );
}

/**
 * Longitude écliptique et latitude de la Lune (Meeus ch. 47, précision).
 *
 * @param jd - Jour julien.
 * @returns `{ longitude, latitude, distanceTerreRayons }`.
 */
export function positionLuneEcliptique(jd: number): {
  readonly longitude: number;
  readonly latitude: number;
  readonly distanceTerreRayons: number;
} {
  const siecles = sieclesJ2000(jd);
  const longitudeMoyenneLune = normaliserDegres(
    218.3164477 +
      481_267.88123421 * siecles -
      0.0015786 * siecles * siecles +
      (siecles * siecles * siecles) / 538_841 -
      (siecles * siecles * siecles * siecles) / 65_194_000,
  );
  const elongationMoyenne = normaliserDegres(
    297.8501921 +
      445_267.1114034 * siecles -
      0.0018819 * siecles * siecles +
      (siecles * siecles * siecles) / 545_868 -
      (siecles * siecles * siecles * siecles) / 113_065_000,
  );
  const anomalieMoyenne = normaliserDegres(
    357.5291092 +
      35_999.0502909 * siecles -
      0.0001536 * siecles * siecles +
      (siecles * siecles * siecles) / 24_490_000,
  );
  const anomalieMoyenneLune = normaliserDegres(
    134.9633964 +
      477_198.8675055 * siecles +
      0.0087414 * siecles * siecles +
      (siecles * siecles * siecles) / 69_699 -
      (siecles * siecles * siecles * siecles) / 14_712_000,
  );
  const argumentLatitude = normaliserDegres(
    93.272095 +
      483_202.0175233 * siecles -
      0.0036539 * siecles * siecles -
      (siecles * siecles * siecles) / 3_526_000 +
      (siecles * siecles * siecles * siecles) / 863_310_000,
  );
  const excentricite = 1 - 0.002516 * siecles - 0.0000074 * siecles * siecles;
  let sigmaL = 0;
  for (const [d, m, mp, f, amp] of TERMES_LONGITUDE_LUNE) {
    const arg = enRadians(
      d * elongationMoyenne +
        m * anomalieMoyenne +
        mp * anomalieMoyenneLune +
        f * argumentLatitude,
    );
    const facteur = m !== 0 ? excentricite : 1;
    sigmaL += amp * facteur * Math.sin(arg);
  }
  let sigmaB = 0;
  for (const [d, m, mp, f, amp] of TERMES_LATITUDE_LUNE) {
    const arg = enRadians(
      d * elongationMoyenne +
        m * anomalieMoyenne +
        mp * anomalieMoyenneLune +
        f * argumentLatitude,
    );
    const facteur = m !== 0 ? excentricite : 1;
    sigmaB += amp * facteur * Math.sin(arg);
  }
  return Object.freeze({
    longitude: normaliserDegres(longitudeMoyenneLune + sigmaL / 1_000_000),
    latitude: sigmaB / 1_000_000,
    distanceTerreRayons: 385_000.56 / 6_378.14,
  });
}

/**
 * Convertit lon/lat écliptiques en hauteur et azimut (depuis le nord).
 *
 * @param lonEcl - Longitude écliptique (degrés).
 * @param latEcl - Latitude écliptique (degrés).
 * @param jd - Jour julien de l'observation.
 * @param point - Lieu d'observation.
 * @returns `{ hauteurDeg, directionDeg }` (direction depuis le nord, horaire).
 */
export function ecliptiqueVersHorizontal(
  lonEcl: number,
  latEcl: number,
  jd: number,
  point: Readonly<PointLatLon>,
): { readonly hauteurDeg: number; readonly directionDeg: number } {
  const eps = enRadians(obliquiteMoyenne(jd));
  const lon = enRadians(lonEcl);
  const lat = enRadians(latEcl);
  const sinDec =
    Math.sin(lat) * Math.cos(eps) +
    Math.cos(lat) * Math.sin(eps) * Math.sin(lon);
  const dec = Math.asin(sinDec);
  const y = Math.sin(lon) * Math.cos(eps) - Math.tan(lat) * Math.sin(eps);
  const x = Math.cos(lon);
  let ra = Math.atan2(y, x);
  if (ra < 0) {
    ra += 2 * Math.PI;
  }
  const siecles = sieclesJ2000(jd);
  const gmst =
    280.46061837 +
    360.98564736629 * (jd - 2_451_545.0) +
    0.000387933 * siecles * siecles -
    (siecles * siecles * siecles) / 38_710_000;
  const lst = enRadians(normaliserDegres(gmst + point.longitude));
  const ha = lst - ra;
  const phi = enRadians(point.latitude);
  const sinAlt =
    Math.sin(phi) * Math.sin(dec) +
    Math.cos(phi) * Math.cos(dec) * Math.cos(ha);
  const altitude = Math.asin(Math.min(1, Math.max(-1, sinAlt)));
  const cosAz =
    (Math.sin(dec) - Math.sin(phi) * Math.sin(altitude)) /
    (Math.cos(phi) * Math.cos(altitude));
  const sinAz = (-Math.cos(dec) * Math.sin(ha)) / Math.cos(altitude);
  let az = Math.atan2(sinAz, Math.min(1, Math.max(-1, cosAz)));
  if (az < 0) {
    az += 2 * Math.PI;
  }
  return Object.freeze({
    hauteurDeg: enDegres(altitude),
    directionDeg: enDegres(az),
  });
}

/**
 * Déclinaison et équation du temps approximatives du Soleil.
 *
 * @param jd - Jour julien.
 * @returns `{ declinaisonRad, eqTempsMin }`.
 */
export function parametresSoleil(jd: number): {
  readonly declinaisonRad: number;
  readonly eqTempsMin: number;
} {
  const siecles = sieclesJ2000(jd);
  const longitudeMoyenne = normaliserDegres(280.46646 + 36_000.76983 * siecles);
  const anomalieMoyenne = normaliserDegres(357.52911 + 35_999.05029 * siecles);
  const anomalieMoyenneRad = enRadians(anomalieMoyenne);
  const equationCentre =
    (1.914602 - 0.004817 * siecles) * Math.sin(anomalieMoyenneRad) +
    0.019993 * Math.sin(2 * anomalieMoyenneRad);
  const sunLon = enRadians(normaliserDegres(longitudeMoyenne + equationCentre));
  const eps = enRadians(obliquiteMoyenne(jd));
  const declinaisonRad = Math.asin(Math.sin(eps) * Math.sin(sunLon));
  const y = Math.tan(eps / 2) ** 2;
  const eqTempsMin =
    4 *
    enDegres(
      y * Math.sin(2 * enRadians(longitudeMoyenne)) -
        2 * 0.0167 * Math.sin(anomalieMoyenneRad) +
        4 *
          0.0167 *
          y *
          Math.sin(anomalieMoyenneRad) *
          Math.cos(2 * enRadians(longitudeMoyenne)) -
        0.5 * y * y * Math.sin(4 * enRadians(longitudeMoyenne)) -
        1.25 * 0.0167 * 0.0167 * Math.sin(2 * anomalieMoyenneRad),
    );
  return Object.freeze({ declinaisonRad, eqTempsMin });
}
