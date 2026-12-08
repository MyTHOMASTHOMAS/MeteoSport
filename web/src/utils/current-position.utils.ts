/**
 * @pendingAudit Position de l'appareil, acceptée seulement à La Réunion
 * (contrainte 4), partagée par la pêche, le comparateur et le trail.
 *
 * @packageDocumentation
 */
import { EMPRISE_REUNION } from '@meteosport/shared/constants/territory.constants.js';

/** Coordonnées d'un point de départ ou d'arrivée. */
export interface PositionChoisie {
  readonly latitude: number;
  readonly longitude: number;
}

/** Raison pour laquelle aucune position n'est retenue. */
export type EchecPosition = 'sans_appareil' | 'refusee' | 'hors_ile';

/**
 * Indique si un point est dans l'emprise de La Réunion.
 *
 * @param position Point à contrôler.
 * @returns `true` si le point est dans l'île.
 */
export function estDansLIle(position: Readonly<PositionChoisie>): boolean {
  return (
    position.latitude >= EMPRISE_REUNION.sud &&
    position.latitude <= EMPRISE_REUNION.nord &&
    position.longitude >= EMPRISE_REUNION.ouest &&
    position.longitude <= EMPRISE_REUNION.est
  );
}

/**
 * Demande la position de l'appareil.
 *
 * @param surPosition Rappel avec la position, si elle est dans l'île.
 * @param surEchec Rappel avec la raison du refus.
 * @returns Rien : le résultat arrive par l'un des deux rappels.
 */
export function demanderPosition(
  surPosition: (position: PositionChoisie) => void,
  surEchec: (echec: EchecPosition) => void,
): void {
  if (!navigator.geolocation) {
    surEchec('sans_appareil');
    return;
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      const position = { latitude: coords.latitude, longitude: coords.longitude };
      if (!estDansLIle(position)) {
        surEchec('hors_ile');
        return;
      }
      surPosition(position);
    },
    () => surEchec('refusee'),
  );
}
