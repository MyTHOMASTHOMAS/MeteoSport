/**
 * [SHD-UTL-003] Distance géodésique entre deux points WGS 84
 * (`SPEC-PECHE-02`, `SPEC-CALC-05`, `ADR-007`).
 *
 * Calcul sur l'ellipsoïde WGS 84 par la formule inverse de Vincenty (précision
 * millimétrique, cohérente avec `ST_Distance` sur `geography` côté PostGIS).
 * En cas de non-convergence (points quasi antipodaux, hors usage réunionnais),
 * repli sur la formule de haversine au rayon moyen.
 *
 * @packageDocumentation
 */

/** Point géographique en degrés décimaux WGS 84. */
export interface PointGeographique {
  /** Latitude en degrés, de -90 à 90. */
  readonly lat: number;
  /** Longitude en degrés, de -180 à 180. */
  readonly lon: number;
}

/** Demi-grand axe de l'ellipsoïde WGS 84, en mètres. */
const DEMI_GRAND_AXE_M = 6_378_137;

/** Aplatissement de l'ellipsoïde WGS 84. */
const APLATISSEMENT = 1 / 298.257_223_563;

/** Demi-petit axe de l'ellipsoïde WGS 84, en mètres. */
const DEMI_PETIT_AXE_M = DEMI_GRAND_AXE_M * (1 - APLATISSEMENT);

/** Rayon terrestre moyen (IUGG), en mètres, pour le repli haversine. */
const RAYON_MOYEN_M = 6_371_008.8;

/** Seuil de convergence de l'itération de Vincenty, en radians. */
const SEUIL_CONVERGENCE = 1e-12;

/** Nombre maximal d'itérations de Vincenty. */
const ITERATIONS_MAX = 200;

/** Grandeurs intermédiaires d'une itération de Vincenty. */
interface EtatVincenty {
  readonly sinSigma: number;
  readonly cosSigma: number;
  readonly sigma: number;
  readonly cos2Alpha: number;
  readonly cos2SigmaM: number;
  readonly lambda: number;
}

/** Constantes d'une paire de points pour l'itération de Vincenty. */
interface PaireReduite {
  readonly sinU1: number;
  readonly cosU1: number;
  readonly sinU2: number;
  readonly cosU2: number;
  readonly l: number;
}

/**
 * Convertit des degrés en radians.
 *
 * @param degres - Angle en degrés.
 * @returns L'angle en radians.
 */
function radians(degres: number): number {
  return (degres * Math.PI) / 180;
}

/**
 * Vérifie qu'un point porte une latitude et une longitude valides.
 *
 * @param point - Point reçu (contrôlé à l'exécution).
 * @param nom - Nom de l'argument, repris dans le message d'erreur.
 * @returns Le point inchangé.
 * @throws {RangeError} Si le point est absent ou ses coordonnées hors bornes.
 */
function pointValide(
  point: Readonly<PointGeographique>,
  nom: string,
): PointGeographique {
  if (typeof point !== "object" || point === null) {
    throw new RangeError(`${nom} : point { lat, lon } attendu`);
  }
  const { lat, lon } = point;
  const latOk = typeof lat === "number" && Math.abs(lat) <= 90;
  const lonOk = typeof lon === "number" && Math.abs(lon) <= 180;
  if (!latOk || !lonOk) {
    throw new RangeError(`${nom} : coordonnées WGS 84 invalides`);
  }
  return point;
}

/**
 * Distance par la formule de haversine sur la sphère de rayon moyen.
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns La distance en mètres.
 */
function distanceHaversine(
  a: Readonly<PointGeographique>,
  b: Readonly<PointGeographique>,
): number {
  const dLat = radians(b.lat - a.lat);
  const dLon = radians(b.lon - a.lon);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.lat)) *
      Math.cos(radians(b.lat)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * RAYON_MOYEN_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/**
 * Prépare les latitudes réduites et l'écart de longitude de deux points.
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns Les constantes de la paire.
 */
function reduirePaire(
  a: Readonly<PointGeographique>,
  b: Readonly<PointGeographique>,
): PaireReduite {
  const u1 = Math.atan((1 - APLATISSEMENT) * Math.tan(radians(a.lat)));
  const u2 = Math.atan((1 - APLATISSEMENT) * Math.tan(radians(b.lat)));
  return {
    sinU1: Math.sin(u1),
    cosU1: Math.cos(u1),
    sinU2: Math.sin(u2),
    cosU2: Math.cos(u2),
    l: radians(b.lon - a.lon),
  };
}

/**
 * Effectue une itération de Vincenty à partir d'une valeur de lambda.
 *
 * @param p - Constantes de la paire.
 * @param lambda - Écart de longitude sur la sphère auxiliaire.
 * @returns Les grandeurs de l'itération, dont la nouvelle valeur de lambda.
 */
function iterationVincenty(
  p: Readonly<PaireReduite>,
  lambda: number,
): EtatVincenty {
  const sinL = Math.sin(lambda);
  const cosL = Math.cos(lambda);
  const sinSigma = Math.hypot(
    p.cosU2 * sinL,
    p.cosU1 * p.sinU2 - p.sinU1 * p.cosU2 * cosL,
  );
  const cosSigma = p.sinU1 * p.sinU2 + p.cosU1 * p.cosU2 * cosL;
  const sigma = Math.atan2(sinSigma, cosSigma);
  const sinAlpha = sinSigma === 0 ? 0 : (p.cosU1 * p.cosU2 * sinL) / sinSigma;
  const cos2Alpha = 1 - sinAlpha * sinAlpha;
  const cos2SigmaM =
    cos2Alpha === 0 ? 0 : cosSigma - (2 * p.sinU1 * p.sinU2) / cos2Alpha;
  const c =
    (APLATISSEMENT / 16) *
    cos2Alpha *
    (4 + APLATISSEMENT * (4 - 3 * cos2Alpha));
  const correction =
    sigma +
    c *
      sinSigma *
      (cos2SigmaM + c * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM));
  const nouveauLambda = p.l + (1 - c) * APLATISSEMENT * sinAlpha * correction;
  return {
    sinSigma,
    cosSigma,
    sigma,
    cos2Alpha,
    cos2SigmaM,
    lambda: nouveauLambda,
  };
}

/**
 * Calcule la longueur de la géodésique à partir de l'état convergé.
 *
 * @param e - État final de Vincenty.
 * @returns La distance en mètres.
 */
function longueurGeodesique(e: Readonly<EtatVincenty>): number {
  const a2 = DEMI_GRAND_AXE_M * DEMI_GRAND_AXE_M;
  const b2 = DEMI_PETIT_AXE_M * DEMI_PETIT_AXE_M;
  const uCarre = (e.cos2Alpha * (a2 - b2)) / b2;
  const coefA =
    1 +
    (uCarre / 16384) * (4096 + uCarre * (-768 + uCarre * (320 - 175 * uCarre)));
  const coefB =
    (uCarre / 1024) * (256 + uCarre * (-128 + uCarre * (74 - 47 * uCarre)));
  const c2 = e.cos2SigmaM * e.cos2SigmaM;
  const terme =
    e.cosSigma * (-1 + 2 * c2) -
    (coefB / 6) *
      e.cos2SigmaM *
      (-3 + 4 * e.sinSigma * e.sinSigma) *
      (-3 + 4 * c2);
  const deltaSigma = coefB * e.sinSigma * (e.cos2SigmaM + (coefB / 4) * terme);
  return DEMI_PETIT_AXE_M * coefA * (e.sigma - deltaSigma);
}

/**
 * Calcule la distance géodésique entre deux points WGS 84.
 *
 * @param a - Premier point (`lat`, `lon` en degrés).
 * @param b - Second point (`lat`, `lon` en degrés).
 * @returns La distance en mètres (0 pour deux points confondus).
 * @throws {RangeError} Si l'un des points est absent ou hors bornes WGS 84.
 */
export function distanceGeodesique(
  a: Readonly<PointGeographique>,
  b: Readonly<PointGeographique>,
): number {
  const pa = pointValide(a, "a");
  const pb = pointValide(b, "b");
  const paire = reduirePaire(pa, pb);
  let etat = iterationVincenty(paire, paire.l);
  for (let i = 0; i < ITERATIONS_MAX; i += 1) {
    if (etat.sinSigma === 0) {
      return 0;
    }
    const suivant = iterationVincenty(paire, etat.lambda);
    const converge = Math.abs(suivant.lambda - etat.lambda) < SEUIL_CONVERGENCE;
    etat = suivant;
    if (converge) {
      return longueurGeodesique(etat);
    }
  }
  return distanceHaversine(pa, pb);
}

/**
 * Calcule la longueur d'une polyligne (somme des distances entre points successifs).
 *
 * @param points - Points ordonnés de la polyligne.
 * @returns La longueur en mètres (0 pour moins de deux points).
 * @throws {RangeError} Si un point est absent ou hors bornes WGS 84.
 */
export function longueurPolyligne(
  points: readonly PointGeographique[],
): number {
  const valides = points.map((point, i) =>
    pointValide(point, `points[${i}]`),
  );
  let total = 0;
  for (let i = 1; i < valides.length; i += 1) {
    const precedent = valides[i - 1];
    const courant = valides[i];
    if (precedent === undefined || courant === undefined) {
      continue;
    }
    total += distanceGeodesique(precedent, courant);
  }
  return total;
}
