/**
 * @pendingAudit Choix d'un point sur la carte, en plein écran (`ECR-TRAIL-02`,
 * `ADR-006`). Un point hors de La Réunion est refusé (contrainte 4).
 *
 * @packageDocumentation
 */
import { type JSX, useEffect, useState } from 'react';
import { MapContainer, Marker, TileLayer, useMapEvents } from 'react-leaflet';

import { estDansLIle, type PositionChoisie } from '../../../utils/current-position.utils.js';
import {
  initialiserIconesLeaflet,
  obtenirOptionsTuiles,
} from '../../../libs/map/leaflet-setup.lib.js';
import { obtenirConfigWeb } from '../../../services/config.service.js';
import { Button } from '../../ui/button.js';
import { FullScreen } from '../../ui/full-screen.js';
import styles from './trail-features.module.css';

const CENTRE_REUNION: [number, number] = [-21.1151, 55.5364];
const ZOOM_ILE = 9;

function EcouteClic(props: { readonly onClic: (point: PositionChoisie) => void }): null {
  useMapEvents({
    click: ({ latlng }) => props.onClic({ latitude: latlng.lat, longitude: latlng.lng }),
  });
  return null;
}

/** Propriétés de {@link MapPointPicker}. */
export interface MapPointPickerProps {
  readonly titre: string;
  readonly onChoisir: (point: PositionChoisie) => void;
  readonly onClose: () => void;
}

/**
 * Carte de l'île : un appui place le repère, la validation retient le point.
 *
 * @param props Titre, choix et fermeture.
 * @returns Boîte de dialogue plein écran.
 */
export function MapPointPicker(props: MapPointPickerProps): JSX.Element {
  const [point, setPoint] = useState<PositionChoisie | null>(null);
  useEffect(() => {
    initialiserIconesLeaflet();
  }, []);
  const tuiles = obtenirOptionsTuiles('ign', obtenirConfigWeb().carte);
  const isHorsIle = point !== null && !estDansLIle(point);

  return (
    <FullScreen title={props.titre} onClose={props.onClose}>
      <p className={styles.metaText}>Touchez la carte pour placer le point.</p>
      <div className={styles.pickerMap}>
        <MapContainer
          center={CENTRE_REUNION}
          zoom={ZOOM_ILE}
          style={{ height: '100%', width: '100%' }}
        >
          <TileLayer url={tuiles.url} attribution={tuiles.attribution} maxZoom={tuiles.maxZoom} />
          <EcouteClic onClic={setPoint} />
          {point ? <Marker position={[point.latitude, point.longitude]} /> : null}
        </MapContainer>
      </div>
      {isHorsIle ? <p role="alert">Ce point est hors de La Réunion.</p> : null}
      <Button
        type="button"
        variant="primary"
        isDisabled={point === null || isHorsIle}
        onClick={() => {
          if (point) props.onChoisir(point);
        }}
      >
        Utiliser ce point
      </Button>
    </FullScreen>
  );
}
