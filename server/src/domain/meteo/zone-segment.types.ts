/**
 * [SRV-DOM-008] Types d'une zone météo (emprise, plage d'altitude) et d'un
 * tronçon de sentier rattaché à une zone ou à aucune (`SPEC-METEO-02`,
 * `REQ-108`, `ADR-002`, `ADR-007`).
 *
 * Plage d'altitude semi-ouverte `[altitudeMin ; altitudeMax[` : la limite
 * basse est incluse, la limite haute est exclue (secteur supérieur).
 * `null` signifie absence de borne.
 *
 * @packageDocumentation
 */
import type { TypeZone } from '@meteosport/shared/constants/weather.constants.js';

import type { Emprise2d } from '../geo/index.js';

/**
 * Zone météo du découpage paramétré (emprise 2D + plage d'altitude).
 */
export interface ZoneMeteo {
  /** Identifiant stable de la zone (`VARCHAR(50)` MPD). */
  readonly identifiant: string;
  /** Nom affiché. */
  readonly nom: string;
  /** Type : commune, secteur d'altitude ou station. */
  readonly type: TypeZone;
  /** Emprise Polygon ou MultiPolygon (frontière incluse). */
  readonly emprise: Emprise2d;
  /** Altitude minimale incluse en mètres, ou `null` si sans borne. */
  readonly altitudeMin: number | null;
  /** Altitude maximale exclue en mètres, ou `null` si sans borne. */
  readonly altitudeMax: number | null;
}

/**
 * Point géographique avec altitude (tracé, spot, saisie).
 */
export interface PointAvecAltitude {
  /** Longitude WGS 84 en degrés. */
  readonly longitude: number;
  /** Latitude WGS 84 en degrés. */
  readonly latitude: number;
  /** Altitude en mètres. */
  readonly altitude: number;
}

/**
 * Alias 3D explicite pour le découpage d'arête (`CASE-METEO-39`).
 */
export type Point3D = PointAvecAltitude;

/**
 * Tronçon d'une arête rattaché à une zone météo (ou à aucune).
 */
export interface TronconParZone {
  /** Identifiant de zone, ou `null` si hors découpage. */
  readonly zoneId: string | null;
  /** Premier sommet du tronçon (dans le sens du parcours). */
  readonly debut: Point3D;
  /** Dernier sommet du tronçon. */
  readonly fin: Point3D;
  /** Sommets du tronçon, extrémités comprises, ordre du parcours. */
  readonly points: readonly Point3D[];
  /** Part de la longueur 3D de l'arête, en pour cent. */
  readonly partLongueurPct: number;
  /** Cumul des montées sur le tronçon, en mètres (≥ 0). */
  readonly monteeM: number;
  /** Cumul des descentes sur le tronçon, en mètres (≥ 0). */
  readonly descenteM: number;
}

/**
 * Résultat du découpage d'une arête par zones.
 */
export interface ResultatDecoupageArete {
  /** Parties ordonnées le long du parcours. */
  readonly parties: readonly TronconParZone[];
}

/**
 * Paire de zones qui se chevauchent (emprise intérieure et altitudes).
 */
export interface PaireZonesChevauchement {
  /** Premier identifiant (ordre lexicographique des deux). */
  readonly zoneIdA: string;
  /** Second identifiant (ordre lexicographique des deux). */
  readonly zoneIdB: string;
}
