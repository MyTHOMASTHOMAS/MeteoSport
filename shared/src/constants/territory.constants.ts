/**
 * [SHD-CST-007] Fuseau horaire et emprise rectangulaire de La Réunion
 * (`SPEC-REF-04`, `R-18`, contrainte 4, `ADR-007`).
 *
 * L'emprise n'est qu'un rectangle englobant (WGS 84, degrés décimaux) servant à
 * rejeter une saisie absurde ; le contrôle fin de position relève de l'import
 * des référentiels.
 *
 * @packageDocumentation
 */

/** Identifiant IANA du fuseau horaire de La Réunion (UTC+4, sans heure d'été). */
export const FUSEAU_REUNION = "Indian/Reunion" as const;

/** Rectangle englobant en longitude / latitude WGS 84. */
export interface EmpriseGeographique {
  /** Longitude minimale (bord ouest), en degrés. */
  readonly ouest: number;
  /** Latitude minimale (bord sud), en degrés. */
  readonly sud: number;
  /** Longitude maximale (bord est), en degrés. */
  readonly est: number;
  /** Latitude maximale (bord nord), en degrés. */
  readonly nord: number;
}

/** Emprise rectangulaire de l'île de La Réunion, avec une marge côtière. */
export const EMPRISE_REUNION: EmpriseGeographique = Object.freeze({
  ouest: 55.2,
  sud: -21.4,
  est: 55.85,
  nord: -20.85,
});

/** Système de référence des coordonnées échangées et stockées (MPD : SRID 4326). */
export const SRID_WGS84 = 4326 as const;
