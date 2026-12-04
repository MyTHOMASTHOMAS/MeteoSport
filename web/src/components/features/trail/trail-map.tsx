/**
 * [WEB-FT-012] Carte interactive `react-leaflet` affichant le tracé, les
 * tronçons et les points d'eau avec fond IGN / OSM paramétré
 * (`SPEC-TRAIL-02`, `ADR-006`).
 *
 * @packageDocumentation
 */
import type { PointZ } from "@meteosport/shared/types/common.types.js";
import type {
  Trajet,
  Troncon,
} from "@meteosport/shared/types/itinerary.types.js";
import { type JSX, useEffect, useState } from "react";
import {
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
} from "react-leaflet";

import {
  initialiserIconesLeaflet,
  obtenirOptionsTuiles,
} from "../../../libs/map/leaflet-setup.lib.js";
import { obtenirConfigWeb } from "../../../services/config.service.js";
import type { FondCarte, PositionCarte } from "../../../types/map.types.js";
import {
  calculerEmprisePositions,
  ligneZVersPositionsCarte,
  pointZVersPositionCarte,
} from "../../../utils/geojson-map.utils.js";
import { Button } from "../../ui/button.js";
import styles from "./trail-features.module.css";

/** Point d'eau affichable sur la carte trail. */
export interface PointEauCarte {
  readonly id: string;
  readonly nom: string;
  readonly position: PointZ;
  readonly fiable?: boolean;
}

/** Propriétés du composant {@link TrailMap}. */
export interface TrailMapProps {
  /** Trajet complet dont les tronçons sont à tracer. */
  readonly trajet?: Trajet | null;
  /** Tronçons explicites à tracer si aucun trajet complet n'est fourni. */
  readonly troncons?: readonly Troncon[];
  /** Points d'eau à afficher en marqueurs sur la carte. */
  readonly pointsEau?: readonly PointEauCarte[];
  /** Fond de carte initial (`"ign"` par défaut). */
  readonly fondInitial?: FondCarte;
  /** Hauteur fixe de la carte en pixels (pour le défilement mobile). */
  readonly hauteurPx?: number;
}

const CENTRE_REUNION: PositionCarte = Object.freeze([
  -21.1151, 55.5364,
] as const);
const ZOOM_DEFAUT = 11;
const HAUTEUR_CARTE_DEFAUT = 320;

function extrairePolylignes(
  troncons: readonly Troncon[],
): readonly (readonly PositionCarte[])[] {
  return troncons
    .map((troncon) =>
      ligneZVersPositionsCarte({
        type: "LineString",
        coordinates: troncon.trace.coordinates.map((coord) => [
          coord[0],
          coord[1],
          coord[2] ?? 0,
        ]),
      }),
    )
    .filter((positions) => positions.length >= 2);
}

function calculerCentreCarte(
  polylignes: readonly (readonly PositionCarte[])[],
  pointsEau: readonly PointEauCarte[],
): PositionCarte {
  const toutes: PositionCarte[] = [];
  for (const ligne of polylignes) {
    for (const pos of ligne) {
      toutes.push(pos);
    }
  }
  for (const point of pointsEau) {
    toutes.push(pointZVersPositionCarte(point.position));
  }
  const emprise = calculerEmprisePositions(toutes);
  if (emprise === null) {
    return CENTRE_REUNION;
  }
  return [
    (emprise.sudOuest[0] + emprise.nordEst[0]) / 2,
    (emprise.sudOuest[1] + emprise.nordEst[1]) / 2,
  ];
}

/**
 * Carte `react-leaflet` d'un itinéraire ou d'un sentier avec fonds IGN / OSM.
 *
 * @param props Propriétés de la carte trail.
 * @returns Élément carte JSX.
 */
export function TrailMap(props: TrailMapProps): JSX.Element {
  const [fond, setFond] = useState<FondCarte>(props.fondInitial ?? "ign");

  useEffect(() => {
    initialiserIconesLeaflet();
  }, []);

  const config = obtenirConfigWeb();
  const optionsTuiles = obtenirOptionsTuiles(fond, config.carte);
  const troncons = props.trajet?.troncons ?? props.troncons ?? [];
  const pointsEau = props.pointsEau ?? [];
  const polylignes = extrairePolylignes(troncons);
  const centre = calculerCentreCarte(polylignes, pointsEau);
  const hauteur = props.hauteurPx ?? HAUTEUR_CARTE_DEFAUT;

  function basculerFond(): void {
    setFond((precedent) => (precedent === "ign" ? "osm" : "ign"));
  }

  return (
    <section aria-label="Carte de l'itinéraire">
      <div className={styles.mapControls}>
        <span className={styles.metaText}>
          Fond : {fond === "ign" ? "Plan IGN v2" : "OpenStreetMap"}
        </span>
        <Button type="button" variant="secondary" onClick={basculerFond}>
          Passer au fond {fond === "ign" ? "OSM" : "IGN"}
        </Button>
      </div>
      <div className={styles.mapWrapper} style={{ height: `${hauteur}px` }}>
        <MapContainer
          center={[centre[0], centre[1]]}
          zoom={ZOOM_DEFAUT}
          style={{ height: "100%", width: "100%" }}
          scrollWheelZoom={false}
        >
          <TileLayer
            key={fond}
            url={optionsTuiles.url}
            attribution={optionsTuiles.attribution}
            maxZoom={optionsTuiles.maxZoom}
          />
          {polylignes.map((positions, index) => (
            <Polyline
              key={`troncon-${index}`}
              positions={positions.map((pos) => [pos[0], pos[1]])}
              pathOptions={{ color: "#0369a1", weight: 4 }}
            />
          ))}
          {pointsEau.map((point) => {
            const pos = pointZVersPositionCarte(point.position);
            return (
              <Marker key={point.id} position={[pos[0], pos[1]]}>
                <Popup>
                  <strong>{point.nom}</strong>
                  {point.fiable === false ? " (fiabilité non garantie)" : ""}
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>
      </div>
    </section>
  );
}
