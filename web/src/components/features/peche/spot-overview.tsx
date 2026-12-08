/**
 * @pendingAudit Position d'un spot sur une mini-carte, distance au départ et
 * conditions du créneau venu de la recommandation (`ECR-PECHE-03`, `ADR-006`).
 * Aucun périmètre réglementé n'est dessiné (CDC §6).
 *
 * @packageDocumentation
 */
import type { SpotRecommande } from '@meteosport/shared/types/fishing.types.js';
import type { PageSpot } from '@meteosport/shared/types/referential.types.js';
import { type JSX, useEffect } from 'react';
import { MapContainer, Marker, TileLayer } from 'react-leaflet';

import {
  initialiserIconesLeaflet,
  obtenirOptionsTuiles,
} from '../../../libs/map/leaflet-setup.lib.js';
import { obtenirConfigWeb } from '../../../services/config.service.js';
import { formaterInstant } from '../../../utils/reunion-datetime.utils.js';
import { Card } from '../../ui/card.js';
import { CriteriaList } from './criteria-list.js';
import styles from './peche-features.module.css';

const ZOOM_SPOT = 13;

/** « 12,3 km de Saint-Paul » ; le départ sans nom reste « votre départ ». */
function texteDistance(distanceKm: number, depart: string | null): string {
  const km = distanceKm.toFixed(1).replace('.', ',');
  return `${km} km de ${depart ?? 'votre départ'}`;
}

/**
 * Carte de la position du spot et distance depuis le point de départ.
 *
 * @param props Position et nom du spot, distance connue ou non.
 * @returns Bloc « Position du spot ».
 */
export function SpotLocation(props: {
  readonly nom: string;
  readonly position: PageSpot['position'];
  readonly distanceKm: number | null;
  readonly depart: string | null;
}): JSX.Element {
  useEffect(() => {
    initialiserIconesLeaflet();
  }, []);
  const tuiles = obtenirOptionsTuiles('ign', obtenirConfigWeb().carte);
  const centre: [number, number] = [props.position.lat, props.position.lon];

  return (
    <Card title="Position du spot">
      <div className={styles.miniCarte}>
        <MapContainer
          center={centre}
          zoom={ZOOM_SPOT}
          scrollWheelZoom={false}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer url={tuiles.url} attribution={tuiles.attribution} maxZoom={tuiles.maxZoom} />
          <Marker position={centre} title={props.nom} />
        </MapContainer>
      </div>
      {props.distanceKm === null ? null : (
        <p className={styles.metaText}>{texteDistance(props.distanceKm, props.depart)}</p>
      )}
    </Card>
  );
}

/**
 * Conditions du créneau demandé, telles que la recommandation les a évaluées.
 *
 * @param props Spot recommandé et bornes du créneau.
 * @returns Bloc « Conditions pour votre créneau ».
 */
export function SlotConditions(props: {
  readonly spot: SpotRecommande;
  readonly debutIso: string;
  readonly finIso: string;
}): JSX.Element {
  const heure = (iso: string): string => formaterInstant(iso).split(' ')[1] ?? '';
  return (
    <Card title="Conditions pour votre créneau">
      <p className={styles.metaText}>{`${heure(props.debutIso)}–${heure(props.finIso)}`}</p>
      <CriteriaList criteres={props.spot.criteres} />
    </Card>
  );
}
