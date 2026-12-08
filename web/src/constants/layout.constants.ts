/**
 * [WEB-CST-003] Constantes de mise en page mobile-first, points de rupture,
 * zones tactiles et dimensions cartographiques (`SPEC-ARCH-06` AC-1, `REQ-101`, `ADR-006`).
 *
 * @packageDocumentation
 */

/** Points de rupture `min-width` en pixels pour la mise en page adaptative. */
export const SEUILS_RUPTURE = Object.freeze({
  mobile: 320,
  tablette: 768,
  bureau: 1024,
});

/** Taille minimale recommandée d'une zone tactile interactive, en pixels (`REQ-101`). */
export const TAILLE_CIBLE_TACTILE_MIN_PX = 44 as const;

/** Hauteur fixe de la carte sur mobile, en pixels. */
export const HAUTEUR_CARTE_MOBILE_PX = 320 as const;

/** Hauteur fixe de la carte sur écran large, en pixels. */
export const HAUTEUR_CARTE_BUREAU_PX = 460 as const;

/** Largeur maximale du conteneur principal de l'application, en pixels. */
export const LARGEUR_MAX_CONTENEUR_PX = 1080 as const;

/** Niveau de zoom initial de la carte centrée sur La Réunion. */
export const ZOOM_CARTE_REUNION_DEFAUT = 10 as const;

/** Coordonnées centrales par défaut de l'île de La Réunion (WGS 84). */
export const CENTRE_CARTE_REUNION = Object.freeze({
  lat: -21.1151,
  lon: 55.5364,
});
