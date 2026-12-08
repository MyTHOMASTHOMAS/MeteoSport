/**
 * @pendingAudit Dates d'administration en heure de La Réunion (`ECR-ADM-02`,
 * `ECR-ADM-04`) : affichage lisible et champs `datetime-local`.
 *
 * @packageDocumentation
 */
import { heureReunion, jourReunion } from '@meteosport/shared/utils/datetime.utils.js';

/**
 * Formate un instant pour la lecture.
 *
 * @param iso - Instant ISO 8601.
 * @returns « JJ/MM HHhMM » à l'heure de La Réunion.
 */
export function formaterInstant(iso: string): string {
  const instant = new Date(iso);
  const [, mois, jour] = jourReunion(instant).split('-');
  return `${jour}/${mois} ${heureReunion(instant).replace(':', 'h')}`;
}

/**
 * Convertit un instant en valeur de champ `datetime-local`.
 *
 * @param iso - Instant ISO 8601.
 * @returns « AAAA-MM-JJTHH:MM » à l'heure de La Réunion.
 */
export function versSaisieLocale(iso: string): string {
  const instant = new Date(iso);
  return `${jourReunion(instant)}T${heureReunion(instant)}`;
}

/**
 * Interprète la valeur d'un champ `datetime-local` à l'heure de La Réunion.
 *
 * @param saisie - « AAAA-MM-JJTHH:MM ».
 * @returns Instant ISO 8601 avec le décalage `+04:00`.
 */
export function depuisSaisieLocale(saisie: string): string {
  return `${saisie}:00+04:00`;
}
