/**
 * [SRV-DOM-003] Appartenance d'un point à une emprise, intersection d'emprises
 * et découpe d'une ligne par une emprise (`SPEC-METEO-02`, `ADR-007`).
 *
 * Une frontière 2D partagée sans aire intérieure commune n'est pas un
 * chevauchement (`SPEC-METEO-02` AC-3). La frontière est incluse dans
 * l'appartenance d'un point.
 *
 * @packageDocumentation
 */
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";
import type { PointGeographique } from "@meteosport/shared/utils/geo-distance.utils.js";

import {
  calculerLongueur3d,
  interpolerPointSurTrace,
  estCoordonnee3d,
  pointDepuisCoordonnee3d,
  type PointAltitude,
} from "./line-geometry.helper.js";
import {
  pointDansAnneau,
  pointDansAnneauStrict,
  pointDansPolygoneAnneaux,
  polygonesDe,
  segmentsEmprise,
  segmentsSeCroisent,
  xyDe,
  type Emprise2d,
} from "./polygon-geometry.helper.js";

export type { Emprise2d, PolygoneEmprise } from "./polygon-geometry.helper.js";

/** Segment d'une ligne classé par rapport à une emprise. */
export interface SegmentDecoupeEmprise {
  /** `true` si le segment est à l'intérieur (frontière incluse). */
  readonly dansEmprise: boolean;
  /** Sommets du morceau, dans l'ordre du tracé. */
  readonly sommets: readonly PointAltitude[];
}

/**
 * Normalise un point 2D depuis les formes acceptées.
 *
 * @param point - Point saisi.
 * @returns `{ lon, lat }`.
 */
function point2d(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique>,
): { readonly lon: number; readonly lat: number } {
  if (estCoordonnee3d(point)) {
    const p = pointDepuisCoordonnee3d(point);
    return { lon: p.lon, lat: p.lat };
  }
  return { lon: point.lon, lat: point.lat };
}

/**
 * Indique si un point appartient à une emprise (frontière incluse).
 *
 * @param point - Point saisi.
 * @param emprise - Emprise Polygon ou MultiPolygon.
 * @returns `true` si le point est couvert par l'emprise.
 * @throws {RangeError} Si le point est invalide.
 */
export function pointDansEmprise(
  point:
    | Readonly<Coordonnee3d>
    | Readonly<PointAltitude>
    | Readonly<PointGeographique>,
  emprise: Readonly<Emprise2d>,
): boolean {
  const p = point2d(point);
  for (const polygone of polygonesDe(emprise)) {
    if (pointDansPolygoneAnneaux(p, polygone)) {
      return true;
    }
  }
  return false;
}

/**
 * Indique si un point est strictement intérieur à une emprise (trous exclus).
 *
 * @param point - Point testé.
 * @param emprise - Emprise cible.
 * @returns `true` si le point est dans l'intérieur.
 */
function pointStrictementDansEmprise(
  point: Readonly<{ lon: number; lat: number }>,
  emprise: Readonly<Emprise2d>,
): boolean {
  for (const polygone of polygonesDe(emprise)) {
    const exterieur = polygone[0];
    if (exterieur === undefined || !pointDansAnneauStrict(point, exterieur)) {
      continue;
    }
    let isDansTrou = false;
    for (let i = 1; i < polygone.length; i += 1) {
      const trou = polygone[i];
      if (trou !== undefined && pointDansAnneau(point, trou)) {
        isDansTrou = true;
        break;
      }
    }
    if (!isDansTrou) {
      return true;
    }
  }
  return false;
}

/**
 * Sommets (hors fermeture) et milieux d'arêtes d'une emprise.
 *
 * @param source - Emprise source.
 * @returns Les points candidats à tester dans une autre emprise.
 */
function candidatsIntersection(source: Readonly<Emprise2d>): readonly {
  readonly lon: number;
  readonly lat: number;
}[] {
  const points: { readonly lon: number; readonly lat: number }[] = [];
  for (const polygone of polygonesDe(source)) {
    const exterieur = polygone[0];
    if (exterieur === undefined) {
      continue;
    }
    for (const position of exterieur.slice(0, -1)) {
      const xy = xyDe(position);
      points.push({ lon: xy[0], lat: xy[1] });
    }
  }
  for (const [a, b] of segmentsEmprise(source)) {
    points.push({ lon: (a[0] + b[0]) / 2, lat: (a[1] + b[1]) / 2 });
  }
  return points;
}

/**
 * Indique si un sommet ou un milieu d'arête de `source` est intérieur à `cible`.
 *
 * Le milieu d'arête couvre le chevauchement partiel de rectangles alignés
 * (mêmes latitudes, décalage en longitude) sans croisement propre ni sommet
 * strictement intérieur (`CASE-METEO-09` situations 1–2, paires A–B / C–D).
 *
 * @param source - Emprise source.
 * @param cible - Emprise cible.
 * @returns `true` si un point intérieur est trouvé.
 */
function pointInterieurDepuis(
  source: Readonly<Emprise2d>,
  cible: Readonly<Emprise2d>,
): boolean {
  for (const p of candidatsIntersection(source)) {
    if (pointStrictementDansEmprise(p, cible)) {
      return true;
    }
  }
  return false;
}

/**
 * Indique si tous les sommets de `source` appartiennent à `cible` (frontière incluse).
 *
 * @param source - Emprise dont on teste les sommets.
 * @param cible - Emprise couvrante.
 * @returns `true` si chaque sommet de `source` est dans `cible`.
 */
function sommetsCouvertsPar(
  source: Readonly<Emprise2d>,
  cible: Readonly<Emprise2d>,
): boolean {
  for (const polygone of polygonesDe(source)) {
    const exterieur = polygone[0];
    if (exterieur === undefined) {
      continue;
    }
    for (const position of exterieur.slice(0, -1)) {
      const xy = xyDe(position);
      if (!pointDansEmprise({ lon: xy[0], lat: xy[1] }, cible)) {
        return false;
      }
    }
  }
  return true;
}

/**
 * Indique si deux emprises se chevauchent (aire intérieure commune > 0).
 *
 * @param a - Première emprise.
 * @param b - Seconde emprise.
 * @returns `true` s'il existe une intersection d'intérieurs.
 */
export function emprisesSeChevauchent(
  a: Readonly<Emprise2d>,
  b: Readonly<Emprise2d>,
): boolean {
  if (pointInterieurDepuis(a, b) || pointInterieurDepuis(b, a)) {
    return true;
  }
  const segA = segmentsEmprise(a);
  const segB = segmentsEmprise(b);
  for (const [p, q] of segA) {
    for (const [r, s] of segB) {
      if (segmentsSeCroisent(p, q, r, s)) {
        return true;
      }
    }
  }
  // Emprises confondues : sommets sur la frontière seule, intérieurs identiques.
  return sommetsCouvertsPar(a, b) && sommetsCouvertsPar(b, a);
}

/**
 * Normalise les sommets d'une ligne 3D.
 *
 * @param ligne - Sommets reçus.
 * @returns Les points nommés.
 */
function normaliserLigne(
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
): PointAltitude[] {
  if (Array.isArray(ligne[0])) {
    return (ligne as readonly Coordonnee3d[]).map((c) =>
      pointDepuisCoordonnee3d(c),
    );
  }
  return [...(ligne as readonly PointAltitude[])];
}

/**
 * Découpe une ligne 3D selon l'appartenance à une emprise.
 *
 * @param ligne - Sommets du tracé (≥ 2).
 * @param emprise - Emprise de découpe.
 * @returns Les morceaux ordonnés, chacun étiqueté dedans / dehors.
 * @throws {RangeError} Si la ligne a moins de deux sommets.
 */
export function decouperLigneParEmprise(
  ligne: readonly Coordonnee3d[] | readonly PointAltitude[],
  emprise: Readonly<Emprise2d>,
): readonly SegmentDecoupeEmprise[] {
  if (ligne.length < 2) {
    throw new RangeError("Une ligne compte au moins deux sommets");
  }
  const points = normaliserLigne(ligne);
  const echantillons: PointAltitude[] = [];
  const longueur = calculerLongueur3d(points);
  const pasM = Math.max(5, longueur / 200);
  for (let d = 0; d <= longueur + 1e-9; d += pasM) {
    echantillons.push(interpolerPointSurTrace(points, Math.min(d, longueur)));
  }
  const dernier = points[points.length - 1];
  if (dernier !== undefined) {
    echantillons.push(dernier);
  }

  const morceaux: SegmentDecoupeEmprise[] = [];
  let courant: PointAltitude[] = [];
  let etat: boolean | undefined;

  const flush = (): void => {
    if (courant.length >= 2 && etat !== undefined) {
      morceaux.push(
        Object.freeze({
          dansEmprise: etat,
          sommets: Object.freeze([...courant]),
        }),
      );
    }
    courant = [];
  };

  for (const sommet of echantillons) {
    const dedans = pointDansEmprise(sommet, emprise);
    if (etat === undefined) {
      etat = dedans;
      courant.push(sommet);
      continue;
    }
    if (dedans === etat) {
      courant.push(sommet);
      continue;
    }
    courant.push(sommet);
    flush();
    etat = dedans;
    courant.push(sommet);
  }
  flush();
  return Object.freeze(morceaux);
}
