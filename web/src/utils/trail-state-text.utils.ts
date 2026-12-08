/**
 * @pendingAudit Textes de l'état effectif d'un sentier et de son origine
 * (`ECR-ADM-02`, `ECR-ADM-03`, `R-08`, `REQ-104`). L'auteur d'un forçage est
 * désigné par son rôle, jamais par son adresse.
 *
 * @packageDocumentation
 */
import type { ActivitesAdmin, Forcage } from '@meteosport/shared/types/admin.types.js';

import { formaterInstant } from './reunion-datetime.utils.js';

type Sentier = ActivitesAdmin['sentiers'][number];

/**
 * Nom lisible d'un état signalé.
 *
 * @param etat - `ouvert` ou `ferme`.
 * @returns « Ouvert » ou « Fermé ».
 */
export function libelleEtat(etat: Forcage['etat']): string {
  return etat === 'ouvert' ? 'Ouvert' : 'Fermé';
}

/**
 * Échéance d'un forçage.
 *
 * @param expireLe - Instant de fin, ou `null`.
 * @returns « jusqu'au JJ/MM HHhMM » ou « sans limite ».
 */
export function libelleDuree(expireLe: string | null): string {
  return expireLe === null ? 'sans limite' : `jusqu'au ${formaterInstant(expireLe)}`;
}

/**
 * État effectif d'un sentier et provenance de l'information.
 *
 * @param sentier - Sentier avec son état reçu et son forçage en vigueur.
 * @returns Libellé de l'état et phrase d'origine.
 */
export function decrireEtat(sentier: Sentier): {
  readonly libelle: string;
  readonly origine: string;
} {
  const { forcage, etatRecu } = sentier;
  if (forcage !== null) {
    return {
      libelle: libelleEtat(forcage.etat),
      origine: `Forcé ${libelleDuree(forcage.expireLe)} par Administrateur · « ${forcage.motif} »`,
    };
  }
  if (etatRecu !== null) {
    return {
      libelle: libelleEtat(etatRecu.etat),
      origine: `Source ${etatRecu.source} · ${formaterInstant(etatRecu.majLe)}`,
    };
  }
  return { libelle: 'État inconnu', origine: 'Aucun état reçu d’une source' };
}
