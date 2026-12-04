/**
 * [WEB-TYP-003] Types des fonds et couches cartographiques (`SPEC-ARCH-06`, `ADR-006`).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */

/** Fond de carte disponible (Plan IGN par défaut, OpenStreetMap en secours). */
export type FondCarte = "ign" | "osm";

/** Paire de coordonnées `[latitude, longitude]` attendue par Leaflet. */
export type PositionCarte = readonly [number, number];

/** Rectangle d'emprise cartographique défini par ses coins sud-ouest et nord-est. */
export interface EmpriseCarte {
  /** Coin sud-ouest `[latMin, lonMin]`. */
  readonly sudOuest: PositionCarte;
  /** Coin nord-est `[latMax, lonMax]`. */
  readonly nordEst: PositionCarte;
}

/** Catégorie d'une couche affichée sur la carte. */
export type CoucheCarte = "trace" | "sentiers" | "points_eau" | "spots";

/** Marqueur affiché sur une couche cartographique. */
export interface MarqueurCarte {
  /** Identifiant unique du marqueur. */
  readonly id: string;
  /** Libellé affiché en infobulle ou accessible au lecteur d'écran. */
  readonly libelle: string;
  /** Position géographique `[latitude, longitude]`. */
  readonly position: PositionCarte;
  /** Couche à laquelle appartient le marqueur. */
  readonly type: CoucheCarte;
}
