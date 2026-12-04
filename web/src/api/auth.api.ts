/**
 * [WEB-API-001] Appels typés d'authentification et de session (`SPEC-AUTH-01..04`,
 * `ADR-004`, `ADR-006`).
 * Passe exclusivement par le client HTTP unique (`WEB-SVC-003`) avec validation
 * Zod des réponses JSON.
 *
 * @packageDocumentation
 */
import {
  API_AUTH_CONNEXION,
  API_AUTH_DECONNEXION,
  API_AUTH_INSCRIPTION,
  API_AUTH_REINITIALISATION,
  API_AUTH_REINITIALISATION_CONFIRMATION,
  API_SESSION,
} from "@meteosport/shared/constants/api-paths.constants.js";
import {
  schemaEtatSession,
  schemaReponseConnexion,
  schemaSessionOuverte,
} from "@meteosport/shared/schemas/auth.schema.js";
import { schemaCorpsMessage } from "@meteosport/shared/schemas/common.schema.js";
import type {
  ConfirmationReinitialisation,
  DemandeConnexion,
  DemandeInscription,
  DemandeReinitialisation,
  EtatSession,
  ReponseConnexion,
  SessionOuverte,
} from "@meteosport/shared/types/auth.types.js";
import type { CorpsMessage } from "@meteosport/shared/types/common.types.js";

import { requeteJson } from "../services/api-client.service.js";
import type { ResultatHttp } from "../types/http.types.js";

/**
 * Lit l'état courant de la session (`GET /api/session`, toujours `200`).
 *
 * @returns État de session (connecté ou absent).
 */
export function lireSession(): Promise<ResultatHttp<EtatSession>> {
  return requeteJson({
    chemin: API_SESSION,
    methode: "GET",
    schema: schemaEtatSession,
  });
}

/**
 * Inscrit un nouveau compte et ouvre sa session (`POST /api/auth/inscription`).
 *
 * @param corps - Identifiant, mot de passe, confirmation, consentement et acceptation CGU.
 * @returns Session ouverte du compte créé.
 */
export function inscrireCompte(
  corps: DemandeInscription,
): Promise<ResultatHttp<SessionOuverte>> {
  return requeteJson({
    chemin: API_AUTH_INSCRIPTION,
    methode: "POST",
    corps,
    schema: schemaSessionOuverte,
  });
}

/**
 * Connecte un compte existant (`POST /api/auth/connexion`).
 *
 * @param corps - Identifiant et mot de passe.
 * @returns Session ouverte du compte connecté.
 */
export function connecterCompte(
  corps: DemandeConnexion,
): Promise<ResultatHttp<ReponseConnexion>> {
  return requeteJson({
    chemin: API_AUTH_CONNEXION,
    methode: "POST",
    corps,
    schema: schemaReponseConnexion,
  });
}

/**
 * Ferme la session courante (`POST /api/auth/deconnexion`).
 *
 * @returns Message de confirmation serveur.
 */
export function deconnecterCompte(): Promise<ResultatHttp<CorpsMessage>> {
  return requeteJson({
    chemin: API_AUTH_DECONNEXION,
    methode: "POST",
    schema: schemaCorpsMessage,
  });
}

/**
 * Demande l'envoi d'un lien de réinitialisation de mot de passe (`POST /api/auth/reinitialisation`).
 *
 * @param corps - Adresse électronique du compte.
 * @returns Message neutre de confirmation.
 */
export function demanderReinitialisationMotDePasse(
  corps: DemandeReinitialisation,
): Promise<ResultatHttp<CorpsMessage>> {
  return requeteJson({
    chemin: API_AUTH_REINITIALISATION,
    methode: "POST",
    corps,
    schema: schemaCorpsMessage,
  });
}

/**
 * Confirme la réinitialisation du mot de passe via le jeton reçu (`POST /api/auth/reinitialisation/confirmation`).
 *
 * @param corps - Jeton, nouveau mot de passe et confirmation.
 * @returns Message de confirmation serveur.
 */
export function confirmerReinitialisationMotDePasse(
  corps: ConfirmationReinitialisation,
): Promise<ResultatHttp<CorpsMessage>> {
  return requeteJson({
    chemin: API_AUTH_REINITIALISATION_CONFIRMATION,
    methode: "POST",
    corps,
    schema: schemaCorpsMessage,
  });
}
