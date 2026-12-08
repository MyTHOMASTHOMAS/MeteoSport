/**
 * @pendingAudit Extraction des règles d'appartenance point→zone depuis
 * `zone-cutting.engine.ts` pour tenir SPEC-ARCH-07 (plafond 300 lignes).
 *
 * Appartenance d'un point à une zone (emprise + altitude) et choix
 * déterministe parmi plusieurs candidates (`SPEC-METEO-02` AC-1).
 *
 * @packageDocumentation
 */
import { comparerChaines } from "../../utils/stable-order.utils.js";
import { pointDansEmprise } from "../geo/index.js";

import type { PointAvecAltitude, ZoneMeteo } from "./zone-segment.types.js";

/**
 * Indique si une altitude appartient à la plage semi-ouverte `[min ; max[`.
 *
 * @param altitude - Altitude en mètres.
 * @param altitudeMin - Borne basse incluse, ou `null`.
 * @param altitudeMax - Borne haute exclue, ou `null`.
 * @returns `true` si l'altitude est couverte.
 */
export function altitudeDansPlageZone(
  altitude: number,
  altitudeMin: number | null,
  altitudeMax: number | null,
): boolean {
  if (altitudeMin !== null && altitude < altitudeMin) {
    return false;
  }
  if (altitudeMax !== null && altitude >= altitudeMax) {
    return false;
  }
  return true;
}

/**
 * Indique si un point (position + altitude) appartient à une zone.
 *
 * @param point - Point à tester.
 * @param zone - Zone candidate.
 * @returns `true` si emprise (frontière incluse) et altitude conviennent.
 */
export function pointAppartientAZone(
  point: Readonly<PointAvecAltitude>,
  zone: Readonly<ZoneMeteo>,
): boolean {
  if (
    !pointDansEmprise(
      { lon: point.longitude, lat: point.latitude },
      zone.emprise,
    )
  ) {
    return false;
  }
  return altitudeDansPlageZone(
    point.altitude,
    zone.altitudeMin,
    zone.altitudeMax,
  );
}

/**
 * Liste les zones couvrant un point, triées par identifiant.
 *
 * @param point - Point à tester.
 * @param zones - Découpage.
 * @returns Les zones candidates, ordre lexicographique des identifiants.
 */
export function zonesCandidatsDuPoint(
  point: Readonly<PointAvecAltitude>,
  zones: readonly ZoneMeteo[],
): readonly ZoneMeteo[] {
  const candidats = zones.filter((zone) => pointAppartientAZone(point, zone));
  const copie = [...candidats];
  copie.sort((a, b) => comparerChaines(a.identifiant, b.identifiant));
  return Object.freeze(copie);
}

/**
 * Identifiant de zone d'un point, ou `null` si hors découpage.
 *
 * En cas de frontière 2D partagée, le premier identifiant
 * lexicographique l'emporte (`SPEC-METEO-02`, décision du 30/11/2026).
 *
 * @param point - Point (tracé, spot, saisie).
 * @param zones - Zones du découpage.
 * @returns L'identifiant unique, ou `null`.
 */
export function identifiantZoneDuPoint(
  point: Readonly<PointAvecAltitude>,
  zones: readonly ZoneMeteo[],
): string | null {
  const candidats = zonesCandidatsDuPoint(point, zones);
  const premier = candidats[0];
  return premier === undefined ? null : premier.identifiant;
}

/**
 * Collecte les seuils d'altitude distincts des zones (bornes min/max).
 *
 * @param zones - Zones du découpage.
 * @returns Les seuils triés, sans doublon.
 */
export function seuilsAltitudeZones(
  zones: readonly ZoneMeteo[],
): readonly number[] {
  const seuils = new Set<number>();
  for (const zone of zones) {
    if (zone.altitudeMin !== null) {
      seuils.add(zone.altitudeMin);
    }
    if (zone.altitudeMax !== null) {
      seuils.add(zone.altitudeMax);
    }
  }
  return Object.freeze([...seuils].sort((a, b) => a - b));
}
