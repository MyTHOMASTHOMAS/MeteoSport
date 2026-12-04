/**
 * Assistant interne du service d'alertes (`SRV-SVC-019`) : validation des
 * entrées, contrôle d'existence des activités du référentiel, résolution des
 * bornes temporelles et projection vers la vue d'administration.
 *
 * @pendingAudit Sous-module extrait de `alert.service.ts` pour respecter le
 * plafond de 300 lignes physiques (`SPEC-ARCH-07`).
 *
 * @packageDocumentation
 */
import { schemaDemandeAlerte } from "@meteosport/shared/schemas/admin.schema.js";
import { schemaUuid } from "@meteosport/shared/schemas/common.schema.js";
import type {
  AlerteAdmin,
  DemandeAlerte,
} from "@meteosport/shared/types/admin.types.js";

import { estAlerteEnCours } from "../../domain/admin/index.js";
import type { AlerteStockee } from "../../types/admin-repository.types.js";
import type { DepotReferentiel } from "../../types/referential-repository.types.js";
import {
  ErreurIntrouvable,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";

/** Vue d'administration d'une alerte enrichie de son état courant (`RG-10`). */
export interface AlerteAdminAvecEtat extends AlerteAdmin {
  /** Indique si l'alerte est actuellement « en cours » selon `horloge`. */
  readonly enCours: boolean;
}

/**
 * Valide un UUID et lève `ErreurRequeteInvalide` en cas d'échec.
 *
 * @param valeur - Chaîne candidate.
 * @param message - Message neutre d'erreur.
 * @returns L'UUID validé.
 * @throws {ErreurRequeteInvalide} Si l'UUID est invalide (`400`).
 */
export function validerUuidAlerte(valeur: string, message: string): string {
  const analyse = schemaUuid.safeParse(valeur);
  if (!analyse.success) {
    throw new ErreurRequeteInvalide(message);
  }
  return analyse.data;
}

/**
 * Valide le corps brut d'une demande d'alerte via `schemaDemandeAlerte`.
 *
 * @param demande - Données brutes reçues.
 * @returns Les données validées.
 * @throws {ErreurRequeteInvalide} Si la validation échoue (`400`).
 */
export function validerDemandeAlerte(demande: unknown): DemandeAlerte {
  const analyse = schemaDemandeAlerte.safeParse(demande);
  if (!analyse.success) {
    const motif = analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
    throw new ErreurRequeteInvalide(motif);
  }
  return analyse.data;
}

/**
 * Vérifie que chaque activité rattachée existe dans le référentiel interne
 * (sentier ou spot de pêche).
 *
 * @param depotReferentiel - Dépôt des référentiels.
 * @param activiteIds - Identifiants d'activités à vérifier.
 * @returns Promesse résolue si toutes les activités existent.
 * @throws {ErreurIntrouvable} Si une activité est absente du référentiel (`404`).
 */
export async function verifierActivitesExistent(
  depotReferentiel: Pick<DepotReferentiel, "lireSentier" | "lireSpot">,
  activiteIds: readonly string[],
): Promise<void> {
  for (const activiteId of activiteIds) {
    const sentier = await depotReferentiel.lireSentier(activiteId);
    if (sentier !== null) {
      continue;
    }
    const spot = await depotReferentiel.lireSpot(activiteId);
    if (spot === null) {
      throw new ErreurIntrouvable(
        "Une activité rattachée est introuvable dans le référentiel.",
      );
    }
  }
}

/**
 * Résout les bornes `debut` et `expireLe` et vérifie leur cohérence (`alerte_expire_ck`).
 *
 * @param debut - Date de début résolue.
 * @param expireLeIso - Échéance ISO ou `null`.
 * @returns Bornes temporelles validées.
 * @throws {ErreurRequeteInvalide} Si l'échéance précède ou égale le début (`400`).
 */
export function resoudreBornesAlerte(
  debut: Date,
  expireLeIso: string | null,
): { readonly debut: Date; readonly expireLe: Date | null } {
  const expireLe = expireLeIso === null ? null : new Date(expireLeIso);
  if (expireLe !== null && expireLe.getTime() <= debut.getTime()) {
    throw new ErreurRequeteInvalide(
      "L'échéance doit suivre le début de l'alerte.",
    );
  }
  return { debut, expireLe };
}

/**
 * Projette une alerte stockée vers la vue d'administration enrichie de `enCours`.
 *
 * @param alerte - Alerte stockée.
 * @param maintenant - Instant courant.
 * @returns Alerte sérialisée avec état courant.
 */
export function versAlerteAdmin(
  alerte: AlerteStockee,
  maintenant: Date,
): AlerteAdminAvecEtat {
  return Object.freeze({
    id: alerte.id,
    debut: alerte.debut.toISOString(),
    expireLe: alerte.expireLe === null ? null : alerte.expireLe.toISOString(),
    retireLe: alerte.retireLe === null ? null : alerte.retireLe.toISOString(),
    contenu: alerte.contenu,
    // Copie mutable attendue par le type partagé (Zod) ; l'objet reste figé.
    activiteIds: [...alerte.activiteIds],
    enCours: estAlerteEnCours(alerte, maintenant),
  });
}
