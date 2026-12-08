/**
 * @pendingAudit Utilitaire transversal extrait de `fishing-geo.service.ts`
 * pour respecter l'ordre topologique `services/` (`SPEC-ARCH-01`,
 * `CASE-ARCH-04`) : formatage ISO `+04:00` de La Réunion utilisable par toutes
 * les couches `services/`.
 *
 * @packageDocumentation
 */
import { versFuseauReunion } from '@meteosport/shared/utils/datetime.utils.js';

/**
 * Formate un instant en ISO 8601 avec décalage `+04:00` (La Réunion).
 *
 * @param date - Date à formater.
 * @returns Chaîne ISO 8601 avec décalage `+04:00`.
 */
export function formaterIsoReunion(date: Readonly<Date>): string {
  const c = versFuseauReunion(date);
  const pad2 = (n: number): string => String(n).padStart(2, '0');
  return `${c.annee}-${pad2(c.mois)}-${pad2(c.jour)}T${pad2(c.heure)}:${pad2(c.minute)}:${pad2(c.seconde)}.000+04:00`;
}
