/**
 * Assistant interne du service de forçage d'état des sentiers (`SRV-SVC-018`) :
 * validation des entrées, vérification d'existence du sentier, sélection du
 * forçage actif et projection vers la vue d'administration.
 *
 * @pendingAudit Sous-module extrait de `trail-forcing.service.ts` pour
 * respecter le plafond de 300 lignes physiques (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import { schemaDemandeForcage } from "@meteosport/shared/schemas/admin.schema.js";
import { schemaUuid } from "@meteosport/shared/schemas/common.schema.js";
import type {
  DemandeForcage,
  Forcage,
} from "@meteosport/shared/types/admin.types.js";

import { forcageEnVigueur } from "../../domain/admin/index.js";
import type { ForcageStocke } from "../../types/admin-repository.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import {
  ErreurIntrouvable,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";

/**
 * Valide un UUID et lève `ErreurRequeteInvalide` en cas d'échec.
 *
 * @param valeur - Chaîne candidate.
 * @param message - Message neutre d'erreur.
 * @returns L'UUID validé.
 * @throws {ErreurRequeteInvalide} Si l'UUID est invalide (`400`).
 */
export function validerUuidForcage(valeur: string, message: string): string {
  const analyse = schemaUuid.safeParse(valeur);
  if (!analyse.success) {
    throw new ErreurRequeteInvalide(message);
  }
  return analyse.data;
}

/**
 * Valide le corps brut d'une demande de forçage via `schemaDemandeForcage`.
 *
 * @param demande - Données brutes reçues.
 * @returns Les données validées.
 * @throws {ErreurRequeteInvalide} Si la validation échoue (`400`).
 */
export function validerDemandeForcage(demande: unknown): DemandeForcage {
  const analyse = schemaDemandeForcage.safeParse(demande);
  if (!analyse.success) {
    const motif = analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
    throw new ErreurRequeteInvalide(motif);
  }
  return analyse.data;
}

/**
 * Vérifie que le sentier existe dans le référentiel interne.
 *
 * @param depotReferentiel - Dépôt des référentiels.
 * @param sentierId - Identifiant du sentier.
 * @returns Promesse résolue si le sentier existe.
 * @throws {ErreurIntrouvable} Si le sentier n'existe pas (`404`).
 */
export async function verifierSentierExiste(
  depotReferentiel: Pick<DepotReferentiel, "lireSentier">,
  sentierId: string,
): Promise<void> {
  const sentier = await depotReferentiel.lireSentier(sentierId);
  if (sentier === null) {
    throw new ErreurIntrouvable("Le sentier demandé est introuvable.");
  }
}

/**
 * Convertit un forçage stocké vers la vue d'administration (`SHD-SCH-013`).
 *
 * @param forcage - Enregistrement stocké.
 * @returns Forçage sérialisé.
 */
export function versForcageAdmin(forcage: ForcageStocke): Forcage {
  return Object.freeze({
    id: forcage.id,
    sentierId: forcage.sentierId,
    etat: forcage.etatForce,
    poseLe: forcage.poseLe.toISOString(),
    expireLe: forcage.expireLe === null ? null : forcage.expireLe.toISOString(),
    retireLe: forcage.retireLe === null ? null : forcage.retireLe.toISOString(),
    motif: forcage.motif,
    auteurId: forcage.auteurId,
  });
}

/**
 * Retourne le forçage le plus récent encore en vigueur parmi des candidats
 * triés par `poseLe` croissant.
 *
 * @param forcages - Candidats non levés.
 * @param instant - Instant courant.
 * @returns Le forçage en vigueur ou `null`.
 */
export function selectionnerForcageActif(
  forcages: readonly ForcageStocke[],
  instant: Date,
): ForcageStocke | null {
  for (let i = forcages.length - 1; i >= 0; i -= 1) {
    const candidat = forcages[i];
    if (candidat === undefined) {
      continue;
    }
    const actif = forcageEnVigueur({ forcage: candidat, instant });
    if (actif !== null) {
      return actif;
    }
  }
  return null;
}
