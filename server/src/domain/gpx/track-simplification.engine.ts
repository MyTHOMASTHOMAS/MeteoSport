/**
 * [SRV-DOM-027] Simplification de trace GPX par Douglas-Peucker par morceaux,
 * projection WGS 84 vers UTM 40 Sud, conservation des points clés et mesure des
 * écarts (`SPEC-GPX-03`, `ADR-010`).
 *
 * @fileExemption Algorithme Douglas-Peucker par morceaux, projection UTM 40S et recherche dichotomique regroupés dans le module unique SRV-DOM-027 sans création de fichier hors inventaire.
 * @packageDocumentation
 */
import { TYPE_SORTIE_ALLER_RETOUR } from "@meteosport/shared/constants/trail.constants.js";

/** Point d'entrée ou de sortie d'une simplification de trace. */
export interface PointTraceSimplifiable {
  readonly id?: string;
  readonly lat?: number;
  readonly latitude?: number;
  readonly lon?: number;
  readonly longitude?: number;
  readonly lng?: number;
  readonly ele?: number | null;
  readonly altitude?: number | null;
  readonly alt?: number | null;
  readonly est?: number;
  readonly nord?: number;
}

/** Paramètres de simplification issus de la configuration (`ADR-003`). */
export interface ParametresSimplificationGpx {
  readonly plafondPoints?: number;
  readonly toleranceEcartM?: number;
  readonly toleranceDistancePct?: number;
}

/** Contexte d'entrée du moteur `simplifierTrace`. */
export interface ContexteSimplificationGpx {
  readonly typeSortie?: string;
  readonly parametres?: Readonly<ParametresSimplificationGpx>;
  readonly points?: readonly PointTraceSimplifiable[];
  readonly pointsProtegesIds?: readonly string[];
  readonly jonctionsIds?: readonly string[];
  readonly departId?: string;
  readonly arriveeId?: string;
  readonly pointsEau?: readonly PointTraceSimplifiable[];
}

/** Résultat détaillé de la simplification d'une trace GPX. */
export interface ResultatSimplificationGpx {
  readonly points: readonly PointTraceSimplifiable[];
  readonly trace: readonly PointTraceSimplifiable[];
  readonly pointsEau: readonly PointTraceSimplifiable[];
  readonly longueurOrigineM: number;
  readonly longueurSimplifieeM: number;
  readonly ecartMaximalEffectifM: number;
  readonly ecartMaximalM: number;
  readonly ecartDistancePct: number;
  readonly depassementEcart: boolean;
  readonly depassementDistance: boolean;
  readonly indicateursDepassement: {
    readonly ecart: boolean;
    readonly distance: boolean;
  };
}

interface PointUtm {
  readonly est: number;
  readonly nord: number;
}

const WGS84_A = 6_378_137;
const WGS84_E2 = 0.006_694_379_990_14;
const UTM_K0 = 0.9996;
const UTM_40_LON0_RAD = (57 * Math.PI) / 180;
const ITERATIONS_DICHOTOMIE = 40;
const TOLERANCE_ECART_DEFAUT_M = 10;
const TOLERANCE_DISTANCE_DEFAUT_PCT = 2;

/**
 * Projette un point WGS 84 vers UTM zone 40 Sud (EPSG:32740).
 *
 * @param latDeg - Latitude en degrés décimaux.
 * @param lonDeg - Longitude en degrés décimaux.
 * @returns Coordonnées planes `(est, nord)` en mètres.
 */
export function projeterWgs84VersUtm40Sud(
  latDeg: number,
  lonDeg: number,
): PointUtm {
  const lat = (latDeg * Math.PI) / 180;
  const lon = (lonDeg * Math.PI) / 180;
  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const tanLat = Math.tan(lat);
  const ep2 = WGS84_E2 / (1 - WGS84_E2);
  const n = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinLat * sinLat);
  const t = tanLat * tanLat;
  const c = ep2 * cosLat * cosLat;
  const a = cosLat * (lon - UTM_40_LON0_RAD);
  const m =
    WGS84_A *
    ((1 - WGS84_E2 / 4 - (3 * WGS84_E2 ** 2) / 64) * lat -
      ((3 * WGS84_E2) / 8 + (3 * WGS84_E2 ** 2) / 32) * Math.sin(2 * lat) +
      ((15 * WGS84_E2 ** 2) / 256) * Math.sin(4 * lat));
  const est =
    500_000 +
    UTM_K0 *
      n *
      (a +
        ((1 - t + c) * a ** 3) / 6 +
        ((5 - 18 * t + t * t + 72 * c - 58 * ep2) * a ** 5) / 120);
  const nord =
    10_000_000 +
    UTM_K0 *
      (m +
        n *
          tanLat *
          ((a * a) / 2 +
            ((5 - t + 9 * c + 4 * c * c) * a ** 4) / 24 +
            ((61 - 58 * t + t * t + 600 * c - 330 * ep2) * a ** 6) / 720));
  return { est, nord };
}

function obtenirUtm(point: Readonly<PointTraceSimplifiable>): PointUtm {
  if (typeof point.est === "number" && typeof point.nord === "number") {
    return { est: point.est, nord: point.nord };
  }
  const lat = point.lat ?? point.latitude ?? 0;
  const lon = point.lon ?? point.longitude ?? point.lng ?? 0;
  return projeterWgs84VersUtm40Sud(lat, lon);
}

function distancePointSegment(p: PointUtm, a: PointUtm, b: PointUtm): number {
  const dx = b.est - a.est;
  const dy = b.nord - a.nord;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.est - a.est, p.nord - a.nord);
  const t = Math.max(
    0,
    Math.min(1, ((p.est - a.est) * dx + (p.nord - a.nord) * dy) / len2),
  );
  return Math.hypot(p.est - (a.est + t * dx), p.nord - (a.nord + t * dy));
}

function douglasPeuckerIndices(
  utms: readonly PointUtm[],
  debut: number,
  fin: number,
  toleranceM: number,
): number[] {
  if (fin - debut <= 1) return debut === fin ? [debut] : [debut, fin];
  const a = utms[debut]!;
  const b = utms[fin]!;
  let maxDist = -1;
  let maxIdx = debut;
  for (let i = debut + 1; i < fin; i += 1) {
    const d = distancePointSegment(utms[i]!, a, b);
    if (d > maxDist) {
      maxDist = d;
      maxIdx = i;
    }
  }
  if (maxDist <= toleranceM) return [debut, fin];
  const gauche = douglasPeuckerIndices(utms, debut, maxIdx, toleranceM);
  const droite = douglasPeuckerIndices(utms, maxIdx, fin, toleranceM);
  return [...gauche.slice(0, -1), ...droite];
}

function indicesProteges(
  contexte: Readonly<ContexteSimplificationGpx>,
  longueur: number,
): number[] {
  const points = contexte.points ?? [];
  const idsProteges = new Set<string>([
    ...(contexte.pointsProtegesIds ?? []),
    ...(contexte.jonctionsIds ?? []),
  ]);
  if (contexte.departId) idsProteges.add(contexte.departId);
  if (contexte.arriveeId) idsProteges.add(contexte.arriveeId);
  const indices = new Set<number>([0, longueur - 1]);
  for (let i = 1; i < longueur - 1; i += 1) {
    const id = points[i]?.id;
    if (id && idsProteges.has(id)) indices.add(i);
  }
  return [...indices].sort((x, y) => x - y);
}

function simplifierParMorceaux(
  utms: readonly PointUtm[],
  proteges: readonly number[],
  toleranceM: number,
): number[] {
  const resultat: number[] = [];
  for (let i = 0; i < proteges.length - 1; i += 1) {
    const morceau = douglasPeuckerIndices(
      utms,
      proteges[i]!,
      proteges[i + 1]!,
      toleranceM,
    );
    resultat.push(...(i === 0 ? morceau : morceau.slice(1)));
  }
  return resultat;
}

function adapterAuPlafond(
  utms: readonly PointUtm[],
  proteges: readonly number[],
  tolNominale: number,
  plafondCible: number,
): number[] {
  const initial = simplifierParMorceaux(utms, proteges, tolNominale);
  if (initial.length <= plafondCible) return initial;
  let haut = tolNominale + 1;
  for (const p of utms) {
    const d = Math.hypot(p.est - utms[0]!.est, p.nord - utms[0]!.nord) * 2;
    if (d > haut) haut = d;
  }
  let bas = tolNominale;
  let meilleur = simplifierParMorceaux(utms, proteges, haut);
  for (let iter = 0; iter < ITERATIONS_DICHOTOMIE; iter += 1) {
    const milieu = (bas + haut) / 2;
    const essai = simplifierParMorceaux(utms, proteges, milieu);
    if (essai.length <= plafondCible) {
      meilleur = essai;
      haut = milieu;
    } else {
      bas = milieu;
    }
  }
  if (meilleur.length <= plafondCible || plafondCible < 2) return meilleur;
  const repli = douglasPeuckerIndices(utms, 0, utms.length - 1, haut);
  return repli.length <= plafondCible ? repli : [0, utms.length - 1];
}

function longueurPolyligne(utms: readonly PointUtm[]): number {
  let total = 0;
  for (let i = 1; i < utms.length; i += 1) {
    total += Math.hypot(
      utms[i]!.est - utms[i - 1]!.est,
      utms[i]!.nord - utms[i - 1]!.nord,
    );
  }
  return total;
}

function calculerEcartMaximal(
  origine: readonly PointUtm[],
  simplifiee: readonly PointUtm[],
): number {
  if (simplifiee.length < 2) return 0;
  let maxEcart = 0;
  for (const p of origine) {
    let minDist = Number.POSITIVE_INFINITY;
    for (let i = 1; i < simplifiee.length; i += 1) {
      const d = distancePointSegment(p, simplifiee[i - 1]!, simplifiee[i]!);
      if (d < minDist) minDist = d;
    }
    if (minDist > maxEcart) maxEcart = minDist;
  }
  return maxEcart;
}

/**
 * Simplifie une trace GPX par Douglas-Peucker par morceaux en respectant le
 * plafond de points et en préservant les points clés (`SPEC-GPX-03`, `ADR-010`).
 *
 * @param contexte - Contexte contenant les points, paramètres et points d'eau.
 * @returns Trace simplifiée et métriques d'écart.
 */
export function simplifierTrace(
  contexte: Readonly<ContexteSimplificationGpx>,
): ResultatSimplificationGpx {
  const pointsEntree = contexte.points ?? [];
  const pointsEau = [...(contexte.pointsEau ?? [])];
  const tolEcartM =
    contexte.parametres?.toleranceEcartM ?? TOLERANCE_ECART_DEFAUT_M;
  const tolDistancePct =
    contexte.parametres?.toleranceDistancePct ?? TOLERANCE_DISTANCE_DEFAUT_PCT;
  const estAllerRetour = contexte.typeSortie === TYPE_SORTIE_ALLER_RETOUR;

  if (pointsEntree.length <= 2) {
    const pointsFinaux =
      estAllerRetour && pointsEntree.length === 2
        ? [pointsEntree[0]!, pointsEntree[1]!, pointsEntree[0]!]
        : [...pointsEntree];
    const len = longueurPolyligne(pointsFinaux.map(obtenirUtm));
    return {
      points: pointsFinaux,
      trace: pointsFinaux,
      pointsEau,
      longueurOrigineM: len,
      longueurSimplifieeM: len,
      ecartMaximalEffectifM: 0,
      ecartMaximalM: 0,
      ecartDistancePct: 0,
      depassementEcart: false,
      depassementDistance: false,
      indicateursDepassement: { ecart: false, distance: false },
    };
  }

  const plafondTotal =
    contexte.parametres?.plafondPoints ?? Number.POSITIVE_INFINITY;
  const nbTotalOrigine = estAllerRetour
    ? pointsEntree.length * 2 - 1
    : pointsEntree.length;
  const utmsOrigine = pointsEntree.map(obtenirUtm);
  const plafondAller = estAllerRetour
    ? Math.max(2, Math.floor((plafondTotal + 1) / 2))
    : Math.max(2, plafondTotal);
  const indicesAller =
    nbTotalOrigine <= plafondTotal
      ? pointsEntree.map((_, i) => i)
      : adapterAuPlafond(
          utmsOrigine,
          indicesProteges(contexte, pointsEntree.length),
          tolEcartM,
          plafondAller,
        );

  const pointsAller = indicesAller.map((idx) => pointsEntree[idx]!);
  const utmsAller = indicesAller.map((idx) => utmsOrigine[idx]!);
  const pointsFinaux = estAllerRetour
    ? [...pointsAller, ...pointsAller.slice(0, -1).reverse()]
    : pointsAller;

  const facteur = estAllerRetour ? 2 : 1;
  const longueurOrigineM = longueurPolyligne(utmsOrigine) * facteur;
  const longueurSimplifieeM = longueurPolyligne(utmsAller) * facteur;
  const ecartMaximalEffectifM = calculerEcartMaximal(utmsOrigine, utmsAller);
  const ecartDistancePct =
    longueurOrigineM > 0
      ? (Math.abs(longueurOrigineM - longueurSimplifieeM) / longueurOrigineM) *
        100
      : 0;
  const depassementEcart = ecartMaximalEffectifM > tolEcartM;
  const depassementDistance = ecartDistancePct > tolDistancePct;

  return {
    points: pointsFinaux,
    trace: pointsFinaux,
    pointsEau,
    longueurOrigineM,
    longueurSimplifieeM,
    ecartMaximalEffectifM,
    ecartMaximalM: ecartMaximalEffectifM,
    ecartDistancePct,
    depassementEcart,
    depassementDistance,
    indicateursDepassement: {
      ecart: depassementEcart,
      distance: depassementDistance,
    },
  };
}
