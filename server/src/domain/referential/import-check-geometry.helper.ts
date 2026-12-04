/**
 * Contrôles géométriques d'import : altitudes, emprise La Réunion,
 * distance point d'eau / jonction au tracé, métriques de longueur et
 * dénivelés (`SPEC-REF-04`, `ADR-007`).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import { EMPRISE_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

import {
  calculerDeniveles,
  calculerLongueur3d,
  distancePointLigne,
  type PointAltitude,
} from "../geo/index.js";

import {
  MOTIF_HORS_REUNION,
  type MetriquesTrace,
  type SpotImportBrut,
} from "./import-check.types.js";

/** Position normalisée lat/lon/altitude. */
export interface PositionNormalisee {
  /** Latitude WGS 84. */
  readonly lat: number;
  /** Longitude WGS 84. */
  readonly lon: number;
  /** Altitude en mètres, `null` si absente. */
  readonly altitude: number | null;
}

/**
 * Lit une coordonnée numérique sous l'une des deux clés possibles.
 *
 * @param position - Position candidate.
 * @param clePrincipale - Clé courte (`lat` / `lon`).
 * @param cleLongue - Clé longue (`latitude` / `longitude`).
 * @returns La valeur, ou `undefined`.
 */
function lireCoordonnee(
  position: NonNullable<SpotImportBrut["position"]>,
  clePrincipale: "lat" | "lon",
  cleLongue: "latitude" | "longitude",
): number | undefined {
  const principale = position[clePrincipale];
  if (typeof principale === "number") {
    return principale;
  }
  const longue = position[cleLongue];
  if (typeof longue === "number") {
    return longue;
  }
  return undefined;
}

/**
 * Normalise une position saisie sous formes lat/lon ou latitude/longitude.
 *
 * @param position - Position candidate.
 * @returns La position normalisée, ou `null` si incomplete.
 */
export function normaliserPosition(
  position: SpotImportBrut["position"] | undefined,
): PositionNormalisee | null {
  if (position === undefined || position === null) {
    return null;
  }
  const lat = lireCoordonnee(position, "lat", "latitude");
  const lon = lireCoordonnee(position, "lon", "longitude");
  if (typeof lat !== "number" || typeof lon !== "number") {
    return null;
  }
  const altitude =
    typeof position.altitude === "number" ? position.altitude : null;
  return Object.freeze({ lat, lon, altitude });
}

/**
 * Indique si une position est dans l'emprise rectangulaire de La Réunion.
 *
 * @param position - Position normalisée.
 * @returns `true` si dans l'emprise (bords inclus).
 */
export function estDansEmpriseReunion(
  position: Readonly<PositionNormalisee>,
): boolean {
  return (
    position.lon >= EMPRISE_REUNION.ouest &&
    position.lon <= EMPRISE_REUNION.est &&
    position.lat >= EMPRISE_REUNION.sud &&
    position.lat <= EMPRISE_REUNION.nord
  );
}

/**
 * Motif « hors La Réunion » si la position sort de l'emprise.
 *
 * @param position - Position normalisée.
 * @returns Le motif, ou `null` si conforme.
 */
export function motifHorsEmprise(
  position: Readonly<PositionNormalisee>,
): string | null {
  if (estDansEmpriseReunion(position)) {
    return null;
  }
  return MOTIF_HORS_REUNION;
}

/**
 * Lit l'altitude d'un sommet GeoJSON ou nommé.
 *
 * @param sommet - Sommet du tracé.
 * @returns L'altitude, ou `undefined` si absente / non numérique.
 */
export function lireAltitudeSommet(
  sommet: unknown,
): number | undefined {
  // Attendu : Coordonnee3d ou PointAltitude, mais la donnée importée n'est pas fiable.
  if (Array.isArray(sommet)) {
    const alt: unknown = (sommet as readonly unknown[])[2];
    return typeof alt === "number" && Number.isFinite(alt) ? alt : undefined;
  }
  if (sommet !== null && typeof sommet === "object") {
    const enr = sommet as { readonly altitude?: unknown; readonly z?: unknown };
    if (typeof enr.altitude === "number" && Number.isFinite(enr.altitude)) {
      return enr.altitude;
    }
    if (typeof enr.z === "number" && Number.isFinite(enr.z)) {
      return enr.z;
    }
  }
  return undefined;
}

/**
 * Vérifie qu'un tracé porte une altitude numérique sur chaque sommet.
 *
 * @param trace - Tracé candidat.
 * @returns Motif d'absence d'altitude, ou `null` si conforme.
 */
export function motifAltitudeManquante(
  trace: readonly Coordonnee3d[] | readonly PointAltitude[] | undefined,
): string | null {
  if (trace === undefined || trace.length < 2) {
    return "tracé manquant ou incomplet";
  }
  for (let i = 0; i < trace.length; i += 1) {
    const sommet = trace[i];
    if (lireAltitudeSommet(sommet) === undefined) {
      return "altitude manquante sur une partie du tracé";
    }
  }
  return null;
}

/**
 * Vérifie que tous les sommets d'un tracé sont dans l'emprise.
 *
 * @param trace - Tracé 3D.
 * @returns Motif hors emprise, ou `null`.
 */
export function motifTraceHorsEmprise(
  trace: readonly Coordonnee3d[] | readonly PointAltitude[],
): string | null {
  for (const sommet of trace) {
    if (Array.isArray(sommet)) {
      const lon = sommet[0];
      const lat = sommet[1];
      if (typeof lon !== "number" || typeof lat !== "number") {
        return MOTIF_HORS_REUNION;
      }
      const motif = motifHorsEmprise({ lat, lon, altitude: null });
      if (motif !== null) {
        return motif;
      }
      continue;
    }
    const motif = motifHorsEmprise({
      lat: sommet.lat,
      lon: sommet.lon,
      altitude: sommet.altitude,
    });
    if (motif !== null) {
      return motif;
    }
  }
  return null;
}

/**
 * Calcule longueur et dénivelés d'un tracé (jamais lus dans le fichier).
 *
 * @param trace - Tracé à altitude complète.
 * @returns Les métriques.
 * @throws {RangeError} Si un sommet est invalide.
 */
export function calculerMetriquesTrace(
  trace: readonly Coordonnee3d[] | readonly PointAltitude[],
): MetriquesTrace {
  const longueurMetres = calculerLongueur3d(trace);
  const deniveles = calculerDeniveles(trace, "aller");
  return Object.freeze({
    longueurMetres,
    denivelePositifM: deniveles.denivelePositifM,
    deniveleNegatifM: deniveles.deniveleNegatifM,
  });
}

/**
 * Distance horizontale d'un point à un tracé.
 *
 * @param position - Point.
 * @param trace - Tracé porteur.
 * @returns Distance en mètres, ou `null` si le tracé est inutilisable.
 */
export function distanceAuTrace(
  position: Readonly<PositionNormalisee>,
  trace: readonly Coordonnee3d[] | readonly PointAltitude[],
): number | null {
  if (trace.length < 2) {
    return null;
  }
  try {
    return distancePointLigne(
      {
        lat: position.lat,
        lon: position.lon,
        altitude: position.altitude ?? 0,
      },
      trace,
    );
  } catch {
    return null;
  }
}
