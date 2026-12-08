/**
 * [WEB-API-002] Appels typés de l'espace personnel `/api/moi/*`
 * (`SPEC-AUTH-05..11`, `ADR-004`, `ADR-006`).
 *
 * @packageDocumentation
 */
import {
  API_MOI_CLASSEMENT,
  API_MOI_CONSENTEMENT,
  API_MOI_EXPORT,
  API_MOI_MOT_DE_PASSE,
  API_MOI_PROFIL,
  API_MOI_SUPPRESSION,
} from "@meteosport/shared/constants/api-paths.constants.js";
import { schemaCorpsMessage } from "@meteosport/shared/schemas/common.schema.js";
import {
  schemaClassementSports,
  schemaConsentement,
  schemaProfil,
} from "@meteosport/shared/schemas/profile.schema.js";
import type {
  ConfirmationSuppression,
  DemandeChangementMotDePasse,
} from "@meteosport/shared/types/auth.types.js";
import type { CorpsMessage } from "@meteosport/shared/types/common.types.js";
import type {
  ClassementSports,
  Consentement,
  DemandeClassement,
  DemandeConsentement,
  Profil,
  ValeursForme,
} from "@meteosport/shared/types/profile.types.js";
import { z } from "zod";

import {
  requeteJson,
  telechargerFichier,
} from "../services/api-client.service.js";
import type { ResultatFichierHttp, ResultatHttp } from "../types/http.types.js";

/** Nom de fichier par défaut pour l'export JSON du compte. */
const NOM_FICHIER_EXPORT_COMPTE = "meteosport-export-compte.json";

/** Schéma de réponse de mise à jour du classement des sports. */
const schemaReponseClassement = z.object({
  classementSports: schemaClassementSports,
});

/**
 * Lit le profil facultatif du compte connecté (`GET /api/moi/profil`).
 *
 * @returns Profil complet avec classement et état de consentement.
 */
export function lireProfil(): Promise<ResultatHttp<Profil>> {
  return requeteJson({
    chemin: API_MOI_PROFIL,
    methode: "GET",
    schema: schemaProfil,
  });
}

/**
 * Met à jour les valeurs de forme physique du profil (`PUT /api/moi/profil`).
 *
 * @param corps - Âge, poids, taille et VMA (champs omis ou `null`).
 * @returns Profil mis à jour.
 */
export function modifierProfil(
  corps: Partial<ValeursForme>,
): Promise<ResultatHttp<Profil>> {
  return requeteJson({
    chemin: API_MOI_PROFIL,
    methode: "PUT",
    corps,
    schema: schemaProfil,
  });
}

/**
 * Met à jour le classement ordonné des sports favoris (`PUT /api/moi/classement`).
 *
 * @param corps - Liste ordonnée des sports.
 * @returns Classement enregistré.
 */
export function modifierClassementSports(
  corps: DemandeClassement,
): Promise<ResultatHttp<{ readonly classementSports: ClassementSports }>> {
  return requeteJson({
    chemin: API_MOI_CLASSEMENT,
    methode: "PUT",
    corps,
    schema: schemaReponseClassement,
  });
}

/**
 * Lit l'état et l'historique du consentement (`GET /api/moi/consentement`).
 *
 * @returns État courant et historique du consentement.
 */
export function lireConsentement(): Promise<ResultatHttp<Consentement>> {
  return requeteJson({
    chemin: API_MOI_CONSENTEMENT,
    methode: "GET",
    schema: schemaConsentement,
  });
}

/**
 * Enregistre ou accorde le consentement (`PUT /api/moi/consentement`).
 *
 * @param corps - Choix explicite du consentement.
 * @returns Consentement mis à jour.
 */
export function modifierConsentement(
  corps: DemandeConsentement,
): Promise<ResultatHttp<Consentement>> {
  return requeteJson({
    chemin: API_MOI_CONSENTEMENT,
    methode: "PUT",
    corps,
    schema: schemaConsentement,
  });
}

/**
 * Retire le consentement en cours (`DELETE /api/moi/consentement`).
 *
 * @returns Consentement après retrait.
 */
export function retirerConsentement(): Promise<ResultatHttp<Consentement>> {
  return requeteJson({
    chemin: API_MOI_CONSENTEMENT,
    methode: "DELETE",
    schema: schemaConsentement,
  });
}

/**
 * Exporte les données personnelles du compte sous forme de fichier JSON (`GET /api/moi/export`).
 *
 * @returns Fichier `Blob` prêt au téléchargement navigateur.
 */
export function exporterDonneesCompte(): Promise<ResultatFichierHttp> {
  return telechargerFichier({
    chemin: API_MOI_EXPORT,
    methode: "GET",
    nomFichierDefaut: NOM_FICHIER_EXPORT_COMPTE,
  });
}

/**
 * Supprime définitivement le compte après confirmation du mot de passe (`POST /api/moi/suppression`).
 *
 * @param corps - Mot de passe de confirmation.
 * @returns Message de confirmation serveur.
 */
export function supprimerCompte(
  corps: ConfirmationSuppression,
): Promise<ResultatHttp<CorpsMessage>> {
  return requeteJson({
    chemin: API_MOI_SUPPRESSION,
    methode: "POST",
    corps,
    schema: schemaCorpsMessage,
  });
}

/**
 * Change le mot de passe du compte connecté (`PUT /api/moi/mot-de-passe`).
 *
 * @param corps - Mot de passe actuel, nouveau mot de passe et confirmation.
 * @returns Message de confirmation serveur.
 */
export function changerMotDePasse(
  corps: DemandeChangementMotDePasse,
): Promise<ResultatHttp<CorpsMessage>> {
  return requeteJson({
    chemin: API_MOI_MOT_DE_PASSE,
    methode: "PUT",
    corps,
    schema: schemaCorpsMessage,
  });
}
