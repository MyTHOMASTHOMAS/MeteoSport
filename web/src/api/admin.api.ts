/**
 * [WEB-API-008] Appels typés d'administration `/api/admin/*` (`SPEC-ADMIN-01..03`,
 * `SPEC-ARCH-05`, `ADR-003`, `ADR-004`).
 *
 * @packageDocumentation
 */
import {
  API_ADMIN_ACTIVITES,
  API_ADMIN_ALERTE,
  API_ADMIN_ALERTES,
  API_ADMIN_PARAMETRES,
  API_ADMIN_SENTIER_FORCAGE,
  PARAM_ID,
} from '@meteosport/shared/constants/api-paths.constants.js';
import {
  schemaActivitesAdmin,
  schemaAlerteAdmin,
  schemaForcage,
  schemaListeAlertesAdmin,
  schemaListeForcages,
  schemaListeParametres,
  schemaParametre,
} from '@meteosport/shared/schemas/admin.schema.js';
import type {
  ActivitesAdmin,
  AlerteAdmin,
  DemandeAlerte,
  DemandeForcage,
  DemandeModificationParametre,
  Forcage,
  ListeAlertesAdmin,
  ListeForcages,
  ListeParametres,
  Parametre,
} from '@meteosport/shared/types/admin.types.js';
import { z } from 'zod';

import { requeteJson } from '../services/api-client.service.js';
import type { ResultatHttp } from '../types/http.types.js';

/** Schéma de réponse lors du retrait d'un forçage sentier. */
const schemaReponseRetraitForcage = z.object({
  sentierId: z.string(),
  retire: z.boolean(),
  nombreLeves: z.number().int().nonnegative(),
});

/** Schéma de réponse lors du retrait d'une alerte. */
const schemaReponseRetraitAlerte = z.object({
  retire: z.boolean(),
  id: z.string(),
});

/** Résultat d'une levée de forçage sur un sentier. */
export type ReponseRetraitForcage = z.infer<typeof schemaReponseRetraitForcage>;

/** Résultat d'une suppression d'alerte. */
export type ReponseRetraitAlerte = z.infer<typeof schemaReponseRetraitAlerte>;

/**
 * Pose ou met à jour le forçage de l'état d'un sentier (`PUT /api/admin/sentiers/:id/forcage`).
 *
 * @param sentierId - Identifiant du sentier.
 * @param corps - État forcé et motif.
 * @returns Forçage enregistré.
 */
export function forcerEtatSentier(
  sentierId: string,
  corps: DemandeForcage,
): Promise<ResultatHttp<Forcage>> {
  const chemin = API_ADMIN_SENTIER_FORCAGE.replace(`:${PARAM_ID}`, encodeURIComponent(sentierId));
  return requeteJson({
    chemin,
    methode: 'PUT',
    corps,
    schema: schemaForcage,
  });
}

/**
 * Retire le forçage en vigueur sur un sentier (`DELETE /api/admin/sentiers/:id/forcage`).
 *
 * @param sentierId - Identifiant du sentier.
 * @returns Confirmation du retrait.
 */
export function retirerForcageSentier(
  sentierId: string,
): Promise<ResultatHttp<ReponseRetraitForcage>> {
  const chemin = API_ADMIN_SENTIER_FORCAGE.replace(`:${PARAM_ID}`, encodeURIComponent(sentierId));
  return requeteJson({
    chemin,
    methode: 'DELETE',
    schema: schemaReponseRetraitForcage,
  });
}

/**
 * Liste les alertes gérées par l'administration (`GET /api/admin/alertes`).
 *
 * @returns Liste des alertes actives et expirées.
 */
export function listerAlertesAdmin(): Promise<ResultatHttp<ListeAlertesAdmin>> {
  return requeteJson({
    chemin: API_ADMIN_ALERTES,
    methode: 'GET',
    schema: schemaListeAlertesAdmin,
  });
}

/**
 * Crée une nouvelle alerte (`POST /api/admin/alertes`).
 *
 * @param corps - Contenu, portée et dates de l'alerte.
 * @returns Alerte créée.
 */
export function creerAlerteAdmin(corps: DemandeAlerte): Promise<ResultatHttp<AlerteAdmin>> {
  return requeteJson({
    chemin: API_ADMIN_ALERTES,
    methode: 'POST',
    corps,
    schema: schemaAlerteAdmin,
  });
}

/**
 * Modifie une alerte existante (`PUT /api/admin/alertes/:id`).
 *
 * @param alerteId - Identifiant de l'alerte.
 * @param corps - Nouvelles valeurs de l'alerte.
 * @returns Alerte mise à jour.
 */
export function modifierAlerteAdmin(
  alerteId: string,
  corps: DemandeAlerte,
): Promise<ResultatHttp<AlerteAdmin>> {
  const chemin = API_ADMIN_ALERTE.replace(`:${PARAM_ID}`, encodeURIComponent(alerteId));
  return requeteJson({
    chemin,
    methode: 'PUT',
    corps,
    schema: schemaAlerteAdmin,
  });
}

/**
 * Retire une alerte existante (`DELETE /api/admin/alertes/:id`).
 *
 * @param alerteId - Identifiant de l'alerte.
 * @returns Confirmation du retrait.
 */
export function retirerAlerteAdmin(alerteId: string): Promise<ResultatHttp<ReponseRetraitAlerte>> {
  const chemin = API_ADMIN_ALERTE.replace(`:${PARAM_ID}`, encodeURIComponent(alerteId));
  return requeteJson({
    chemin,
    methode: 'DELETE',
    schema: schemaReponseRetraitAlerte,
  });
}

/**
 * Liste les paramètres configurables (`GET /api/admin/parametres`).
 *
 * @returns Catalogue des paramètres.
 */
export function listerParametresAdmin(): Promise<ResultatHttp<ListeParametres>> {
  return requeteJson({
    chemin: API_ADMIN_PARAMETRES,
    methode: 'GET',
    schema: schemaListeParametres,
  });
}

/**
 * Modifie la valeur d'un paramètre (`PUT /api/admin/parametres`).
 *
 * @param corps - Clé et nouvelle valeur du paramètre.
 * @returns Paramètre mis à jour.
 */
export function modifierParametreAdmin(
  corps: DemandeModificationParametre,
): Promise<ResultatHttp<Parametre>> {
  return requeteJson({
    chemin: API_ADMIN_PARAMETRES,
    methode: 'PUT',
    corps,
    schema: schemaParametre,
  });
}

/**
 * Liste les sentiers (état, forçage) et les spots (`GET /api/admin/activites`).
 *
 * @returns Activités du référentiel.
 */
export function listerActivitesAdmin(): Promise<ResultatHttp<ActivitesAdmin>> {
  return requeteJson({ chemin: API_ADMIN_ACTIVITES, methode: 'GET', schema: schemaActivitesAdmin });
}

/**
 * Lit l'historique des forçages d'un sentier (`GET /api/admin/sentiers/:id/forcage`).
 *
 * @param sentierId - Identifiant du sentier.
 * @returns Forçages du plus récent au plus ancien.
 */
export function lireHistoriqueForcages(sentierId: string): Promise<ResultatHttp<ListeForcages>> {
  const chemin = API_ADMIN_SENTIER_FORCAGE.replace(`:${PARAM_ID}`, encodeURIComponent(sentierId));
  return requeteJson({ chemin, methode: 'GET', schema: schemaListeForcages });
}
