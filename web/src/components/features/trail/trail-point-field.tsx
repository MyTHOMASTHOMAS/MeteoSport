/**
 * @pendingAudit Saisie d'un départ ou d'une arrivée trail : nom de lieu,
 * position actuelle ou point sur la carte (`ECR-TRAIL-02`, `SPEC-TRAIL-01`).
 *
 * @packageDocumentation
 */
import { type JSX, useState } from 'react';

import {
  demanderPosition,
  type EchecPosition,
  type PositionChoisie,
} from '../../../utils/current-position.utils.js';
import { Button } from '../../ui/button.js';
import { TextField } from '../../ui/text-field.js';
import { MapPointPicker } from './map-point-picker.js';
import type { SaisiePoint } from './trail-search-form.helper.js';
import styles from './trail-features.module.css';

const MESSAGES_ECHEC: Readonly<Record<EchecPosition, string>> = Object.freeze({
  sans_appareil: 'Position indisponible sur cet appareil.',
  refusee: 'Position indisponible : saisissez un lieu ou choisissez-le sur la carte.',
  hors_ile: 'Votre position est hors de La Réunion.',
});

/** Propriétés de {@link TrailPointField}. */
export interface TrailPointFieldProps {
  readonly label: 'Départ' | 'Arrivée';
  readonly name: string;
  readonly list: string;
  readonly value: SaisiePoint;
  readonly error?: string;
  readonly onChange: (point: SaisiePoint) => void;
}

/**
 * Champ de lieu avec les deux saisies par coordonnées ; retaper un nom
 * abandonne les coordonnées.
 *
 * @param props Libellé, valeur et rappel de changement.
 * @returns Champ, boutons et carte éventuelle.
 */
export function TrailPointField(props: TrailPointFieldProps): JSX.Element {
  const [erreurPosition, setErreurPosition] = useState<string>();
  const [isCarteOuverte, setCarteOuverte] = useState(false);
  const cible = props.label === 'Départ' ? 'le départ' : "l'arrivée";

  function retenir(nom: string, position: PositionChoisie | null): void {
    setErreurPosition(undefined);
    props.onChange({ nom, position });
  }

  return (
    <div>
      <TextField
        label={props.label}
        name={props.name}
        list={props.list}
        autoComplete="off"
        value={props.value.nom}
        onChange={(nom) => retenir(nom, null)}
        isRequired
        error={props.error ?? erreurPosition}
      />
      <div className={styles.pointActions}>
        <Button
          type="button"
          variant="secondary"
          ariaLabel={`Ma position, pour ${cible}`}
          onClick={() =>
            demanderPosition(
              (position) => retenir('Ma position', position),
              (echec) => setErreurPosition(MESSAGES_ECHEC[echec]),
            )
          }
        >
          Ma position
        </Button>
        <Button
          type="button"
          variant="secondary"
          ariaLabel={`Sur la carte, pour ${cible}`}
          onClick={() => setCarteOuverte(true)}
        >
          Sur la carte
        </Button>
      </div>
      {isCarteOuverte ? (
        <MapPointPicker
          titre={`${props.label} sur la carte`}
          onClose={() => setCarteOuverte(false)}
          onChoisir={(position) => {
            retenir('Point sur la carte', position);
            setCarteOuverte(false);
          }}
        />
      ) : null}
    </div>
  );
}
