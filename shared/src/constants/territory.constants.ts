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
export const FUSEAU_REUNION = 'Indian/Reunion' as const;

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

/** Commune proposée comme point de départ. */
export interface CommuneReunion {
  readonly nom: string;
  readonly latitude: number;
  readonly longitude: number;
}

/**
 * Les 24 communes de La Réunion, au centre-ville **approché** (WGS 84) : ces
 * points servent à estimer un trajet, pas à localiser une adresse.
 */
export const COMMUNES_REUNION: readonly CommuneReunion[] = Object.freeze(
  (
    [
      ['Bras-Panon', -21.002, 55.6772],
      ['Cilaos', -21.1342, 55.4711],
      ['Entre-Deux', -21.2492, 55.47],
      ["L'Étang-Salé", -21.265, 55.3667],
      ['La Plaine-des-Palmistes', -21.134, 55.627],
      ['La Possession', -20.9253, 55.3358],
      ['Le Port', -20.9373, 55.2919],
      ['Le Tampon', -21.2781, 55.5178],
      ['Les Avirons', -21.2411, 55.3394],
      ['Les Trois-Bassins', -21.1019, 55.2981],
      ['Petite-Île', -21.3544, 55.5656],
      ['Saint-André', -20.9633, 55.6503],
      ['Saint-Benoît', -21.0339, 55.7128],
      ['Saint-Denis', -20.8789, 55.4481],
      ['Saint-Joseph', -21.3778, 55.6178],
      ['Saint-Leu', -21.1661, 55.2886],
      ['Saint-Louis', -21.2861, 55.4111],
      ['Saint-Paul', -21.0097, 55.2697],
      ['Saint-Philippe', -21.3586, 55.7675],
      ['Saint-Pierre', -21.3393, 55.4781],
      ['Sainte-Marie', -20.897, 55.5493],
      ['Sainte-Rose', -21.1283, 55.7953],
      ['Sainte-Suzanne', -20.9061, 55.6081],
      ['Salazie', -21.0272, 55.5392],
    ] as const
  ).map(([nom, latitude, longitude]) => Object.freeze({ nom, latitude, longitude })),
);
