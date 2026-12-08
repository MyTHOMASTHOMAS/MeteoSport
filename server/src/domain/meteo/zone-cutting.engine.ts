/**
 * [SRV-DOM-010] Découpage d'une arête en tronçons par zone et rattachement
 * d'un point (spot, saisie) à au plus une zone (`SPEC-METEO-02` AC-1, AC-4,
 * cas limites 1 et 5 ; `ADR-002`, `ADR-007` point 12).
 *
 * Coupures : intersections d'emprises puis limites d'altitude par
 * interpolation. Sans zone, la météo reste indisponible (jamais de zone
 * voisine empruntée).
 *
 * @packageDocumentation
 */
import type {
  Point3D,
  PointAvecAltitude,
  ResultatDecoupageArete,
  TronconParZone,
  ZoneMeteo,
} from "./zone-segment.types.js";
import {
  coupuresAltitudeSurSegment,
  coupuresZoneSurSegment,
  cumulerDenivelesPoints,
  interpolerSegment3d,
  longueurRelative3d,
  normaliserParametresSegment,
} from "./zone-cutting-geometry.helper.js";
import { identifiantZoneDuPoint } from "./zone-membership.helper.js";

/** Entrée du découpage d'arête : sommets 3D et découpage météo. */
export interface EntreeDecoupageArete {
  /** Sommets ordonnés du parcours (≥ 2). */
  readonly points: readonly Point3D[];
  /** Zones du découpage paramétré. */
  readonly zones: readonly ZoneMeteo[];
}

/**
 * Zone météo d'un point (tracé, spot ou saisie), ou `null` si hors découpage.
 *
 * @param point - Point avec altitude.
 * @param zones - Zones du découpage.
 * @returns L'identifiant de zone, ou `null`.
 */
export function trouverZoneDuPoint(
  point: Readonly<PointAvecAltitude>,
  zones: readonly ZoneMeteo[],
): string | null {
  return identifiantZoneDuPoint(point, zones);
}

/**
 * Construit la polyligne de coupures le long d'une arête.
 *
 * @param points - Sommets du parcours.
 * @param zones - Découpage.
 * @returns Sommets ordonnés (originaux + interpolés aux transitions).
 * @throws {RangeError} Si moins de deux sommets.
 */
function construirePolyligneCoupures(
  points: readonly Point3D[],
  zones: readonly ZoneMeteo[],
): Point3D[] {
  if (points.length < 2) {
    throw new RangeError("Une arête compte au moins deux sommets");
  }
  const resultat: Point3D[] = [];
  const premier = points[0];
  if (premier !== undefined) {
    resultat.push(premier);
  }
  for (let i = 1; i < points.length; i += 1) {
    const debut = points[i - 1];
    const fin = points[i];
    if (debut === undefined || fin === undefined) {
      continue;
    }
    const ts = normaliserParametresSegment([
      ...coupuresAltitudeSurSegment(debut, fin, zones),
      ...coupuresZoneSurSegment(debut, fin, zones),
    ]);
    for (const t of ts) {
      if (t === 0) {
        continue;
      }
      resultat.push(t === 1 ? fin : interpolerSegment3d(debut, fin, t));
    }
  }
  return resultat;
}

/**
 * Assemble un tronçon figé à partir de ses sommets et de la longueur totale.
 *
 * @param sommets - Sommets du tronçon (≥ 2).
 * @param zoneId - Zone du tronçon (ou `null`).
 * @param longueurTotale - Longueur 3D de l'arête (pour les parts).
 * @returns Le tronçon figé.
 */
function assemblerTroncon(
  sommets: readonly Point3D[],
  zoneId: string | null,
  longueurTotale: number,
): TronconParZone {
  const debut = sommets[0];
  const fin = sommets[sommets.length - 1];
  if (debut === undefined || fin === undefined) {
    throw new RangeError("Tronçon vide");
  }
  let longueur = 0;
  for (let i = 1; i < sommets.length; i += 1) {
    const a = sommets[i - 1];
    const b = sommets[i];
    if (a !== undefined && b !== undefined) {
      longueur += longueurRelative3d(a, b);
    }
  }
  const deniveles = cumulerDenivelesPoints(sommets);
  const part = longueurTotale > 0 ? (longueur / longueurTotale) * 100 : 0;
  return Object.freeze({
    zoneId,
    debut,
    fin,
    points: Object.freeze([...sommets]),
    partLongueurPct: part,
    monteeM: deniveles.monteeM,
    descenteM: deniveles.descenteM,
  });
}

/**
 * Fusionne les micro-segments consécutifs de même zone en tronçons.
 *
 * @param polyligne - Sommets densifiés aux coupures.
 * @param zones - Découpage.
 * @returns Les parties ordonnées.
 */
function fusionnerTroncons(
  polyligne: readonly Point3D[],
  zones: readonly ZoneMeteo[],
): readonly TronconParZone[] {
  let longueurTotale = 0;
  for (let i = 1; i < polyligne.length; i += 1) {
    const a = polyligne[i - 1];
    const b = polyligne[i];
    if (a !== undefined && b !== undefined) {
      longueurTotale += longueurRelative3d(a, b);
    }
  }

  const parties: TronconParZone[] = [];
  let courant: Point3D[] = [];
  let zoneCourante: string | null | undefined;

  const flush = (): void => {
    if (courant.length >= 2 && zoneCourante !== undefined) {
      parties.push(assemblerTroncon(courant, zoneCourante, longueurTotale));
    }
    courant = [];
  };

  for (let i = 1; i < polyligne.length; i += 1) {
    const a = polyligne[i - 1];
    const b = polyligne[i];
    if (a === undefined || b === undefined) {
      continue;
    }
    if (longueurRelative3d(a, b) === 0) {
      continue;
    }
    const milieu = interpolerSegment3d(a, b, 0.5);
    const zoneId = identifiantZoneDuPoint(milieu, zones);
    if (zoneCourante === undefined) {
      zoneCourante = zoneId;
      courant.push(a, b);
      continue;
    }
    if (zoneId === zoneCourante) {
      courant.push(b);
      continue;
    }
    flush();
    zoneCourante = zoneId;
    courant.push(a, b);
  }
  flush();
  return Object.freeze(parties);
}

/**
 * Découpe une arête en tronçons selon les zones traversées.
 *
 * @param entree - Sommets du parcours et zones du découpage.
 * @returns Les parties ordonnées (`parties`), parts et dénivelés inclus.
 * @throws {RangeError} Si l'arête a moins de deux sommets.
 */
export function decouperAreteParZones(
  entree: Readonly<EntreeDecoupageArete>,
): ResultatDecoupageArete {
  const polyligne = construirePolyligneCoupures(entree.points, entree.zones);
  const parties = fusionnerTroncons(polyligne, entree.zones);
  return Object.freeze({ parties });
}

/**
 * Zone principale d'un sentier : celle de sa plus longue partie (la première
 * en cas d'égalité). Une partie négligeable, créée quand le tracé part d'une
 * frontière de zone, ne l'emporte pas.
 *
 * @param parties - Parties du tracé par zone, dans l'ordre du parcours.
 * @returns L'identifiant de zone, ou `undefined` sans partie zonée.
 */
export function zonePrincipale(
  parties: readonly {
    readonly zoneId: string | null;
    readonly partLongueurPct: number;
  }[],
): string | undefined {
  let retenue: (typeof parties)[number] | undefined;
  for (const partie of parties) {
    if (
      partie.zoneId !== null &&
      (retenue === undefined ||
        partie.partLongueurPct > retenue.partLongueurPct)
    ) {
      retenue = partie;
    }
  }
  return retenue?.zoneId ?? undefined;
}
