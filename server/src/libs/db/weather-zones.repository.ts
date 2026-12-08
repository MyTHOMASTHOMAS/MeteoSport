/**
 * @pendingAudit Sous-module du dépôt météo (`SRV-LIB-013`) : lecture des zones
 * météo persistées en base (`zone_meteo`), utilisée en repli lorsque des zones
 * propres au jeu d'essai sont insérées directement en base.
 *
 * @packageDocumentation
 */
import type { TypeZone } from "@meteosport/shared/constants/weather.constants.js";
import type { MultiPolygone } from "@meteosport/shared/types/common.types.js";

import type { AccesBdd } from "../../types/database.types.js";
import type { ZoneMeteoStockee } from "../../types/weather-repository.types.js";

/** Sous-dépôt de lecture des zones météo en base. */
export interface DepotZonesMeteo {
  /** Lit les zones de la table `zone_meteo`, triées par identifiant. */
  readonly lireZonesMeteo: () => Promise<readonly ZoneMeteoStockee[]>;
}

/**
 * Crée le lecteur de zones météo depuis la table `zone_meteo`.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le lecteur figé.
 */
export function creerWeatherZonesRepository(dependances: {
  readonly accesBdd: AccesBdd;
}): DepotZonesMeteo {
  const { accesBdd } = dependances;

  const lireZonesMeteo = async (): Promise<readonly ZoneMeteoStockee[]> => {
    const r = await accesBdd.query<{
      zone_id: string;
      nom: string;
      type_zone: string;
      emprise: MultiPolygone;
      altitude_min: number | null;
      altitude_max: number | null;
    }>(
      `SELECT zone_id, nom, type_zone,
              ST_AsGeoJSON(emprise)::json AS emprise,
              altitude_min, altitude_max
       FROM zone_meteo
       ORDER BY zone_id ASC`,
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          zoneId: l.zone_id,
          nom: l.nom,
          typeZone: l.type_zone as TypeZone,
          emprise: l.emprise,
          altitudeMin: l.altitude_min,
          altitudeMax: l.altitude_max,
        }),
      ),
    );
  };

  return Object.freeze({ lireZonesMeteo });
}
