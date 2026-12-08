/**
 * @pendingAudit État d'affichage d'une alerte d'administration
 * (`SPEC-ADMIN-03` AC-4).
 *
 * @packageDocumentation
 */
import type { AlerteAdmin } from '@meteosport/shared/types/admin.types.js';

/**
 * Indique si une alerte n'est plus en cours : retirée ou échue.
 *
 * @param alerte - Alerte lue par l'administration.
 * @param maintenant - Instant de référence.
 * @returns `true` si l'alerte est terminée.
 */
export function estAlerteTerminee(alerte: AlerteAdmin, maintenant: Date): boolean {
  return (
    alerte.retireLe !== null ||
    (alerte.expireLe !== null && Date.parse(alerte.expireLe) <= maintenant.getTime())
  );
}
