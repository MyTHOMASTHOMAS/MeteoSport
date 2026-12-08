/**
 * @pendingAudit Saisie d'un point de départ par un lieu et d'un temps sur
 * place, partagée par la pêche et le comparateur (`ECR-PECHE-01`,
 * `ECR-TRANS-01`).
 *
 * @packageDocumentation
 */
import {
  COMMUNES_REUNION,
  EMPRISE_REUNION,
} from '@meteosport/shared/constants/territory.constants.js';
import { type JSX, useState } from 'react';

import { Button } from './button.js';
import { SelectField, type SelectOption } from './select-field.js';

const LIBELLE_MA_POSITION = 'Ma position';
const DUREES_PROPOSEES = Object.freeze([60, 120, 180, 240, 360, 480]);

/** Point de départ choisi, tel qu'envoyé au serveur. */
export interface LieuDepart {
  readonly latitude: number;
  readonly longitude: number;
  readonly libelle: string | null;
}

/** Commune proposée par défaut. */
export const LIEU_PAR_DEFAUT: LieuDepart = Object.freeze(lieuDeCommune('Saint-Paul'));

function lieuDeCommune(nom: string): LieuDepart {
  const commune = COMMUNES_REUNION.find((c) => c.nom === nom);
  if (!commune) {
    throw new RangeError(`Commune inconnue : ${nom}`);
  }
  return { libelle: commune.nom, latitude: commune.latitude, longitude: commune.longitude };
}

function estDansLIle(latitude: number, longitude: number): boolean {
  return (
    latitude >= EMPRISE_REUNION.sud &&
    latitude <= EMPRISE_REUNION.nord &&
    longitude >= EMPRISE_REUNION.ouest &&
    longitude <= EMPRISE_REUNION.est
  );
}

/** Propriétés du composant {@link PlaceField}. */
export interface PlaceFieldProps {
  readonly value: LieuDepart;
  readonly onChange: (lieu: LieuDepart) => void;
}

/**
 * Liste des communes de La Réunion, complétée par la position actuelle à la
 * demande. Une position hors de l'île est refusée (contrainte 4).
 *
 * @param props Lieu choisi et rappel de changement.
 * @returns Champ de choix du point de départ.
 */
export function PlaceField(props: PlaceFieldProps): JSX.Element {
  const [erreur, setErreur] = useState<string>();
  const libelle = props.value.libelle ?? LIBELLE_MA_POSITION;
  const isHorsListe = !COMMUNES_REUNION.some((c) => c.nom === libelle);
  const options: readonly SelectOption[] = [
    ...(isHorsListe ? [{ value: libelle, label: libelle }] : []),
    ...COMMUNES_REUNION.map((c) => ({ value: c.nom, label: c.nom })),
  ];

  function choisirPosition(): void {
    setErreur(undefined);
    if (!navigator.geolocation) {
      setErreur('Position indisponible sur cet appareil.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (!estDansLIle(coords.latitude, coords.longitude)) {
          setErreur('Votre position est hors de La Réunion.');
          return;
        }
        props.onChange({
          libelle: LIBELLE_MA_POSITION,
          latitude: coords.latitude,
          longitude: coords.longitude,
        });
      },
      () => setErreur('Position indisponible : choisissez une commune.'),
    );
  }

  return (
    <>
      <SelectField
        label="Point de départ"
        name="depart"
        value={libelle}
        options={options}
        error={erreur}
        onChange={(nom) => {
          setErreur(undefined);
          if (nom !== libelle) {
            props.onChange(lieuDeCommune(nom));
          }
        }}
      />
      <Button type="button" variant="secondary" onClick={choisirPosition}>
        Utiliser ma position
      </Button>
    </>
  );
}

function libelleDuree(minutes: number): string {
  const heures = Math.floor(minutes / 60);
  const reste = minutes % 60;
  if (heures === 0) {
    return `${reste} min`;
  }
  return reste === 0 ? `${heures} h` : `${heures} h ${reste}`;
}

/** Propriétés du composant {@link DurationField}. */
export interface DurationFieldProps {
  /** Durée en minutes. */
  readonly value: number;
  readonly onChange: (minutes: number) => void;
}

/**
 * Liste des temps disponibles sur place, trajet en plus.
 *
 * @param props Durée choisie et rappel de changement.
 * @returns Champ de choix de la durée.
 */
export function DurationField(props: DurationFieldProps): JSX.Element {
  const durees = DUREES_PROPOSEES.includes(props.value)
    ? DUREES_PROPOSEES
    : [...DUREES_PROPOSEES, props.value].sort((a, b) => a - b);

  return (
    <SelectField
      label="Temps disponible sur place"
      name="dureeMinutes"
      value={String(props.value)}
      options={durees.map((d) => ({ value: String(d), label: libelleDuree(d) }))}
      onChange={(valeur) => props.onChange(Number(valeur))}
    />
  );
}
