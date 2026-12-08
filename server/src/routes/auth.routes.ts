/**
 * [SRV-RTE-001] Définitions des routes d'état de session et d'authentification
 * (`SPEC-AUTH-01..04`, `SPEC-AUTH-08`, `REQ-106`, `R-16`, `ADR-004`, `ADR-011`).
 * Toutes ces routes sont de niveau `public`, sauf la déconnexion (`utilisateur`).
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
  NIVEAU_ACCES_PUBLIC,
  NIVEAU_ACCES_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  creerSchemaConfirmationReinitialisation,
  creerSchemaInscription,
  schemaConnexion,
  schemaDemandeReinitialisation,
} from "@meteosport/shared/schemas/auth.schema.js";
import type { ReglesMotDePasse } from "@meteosport/shared/types/auth.types.js";

import type { ControleurAuth } from "../controllers/auth.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire les routes d'authentification. */
export interface DependancesRoutesAuth {
  /** Contrôleur d'état de session et d'authentification. */
  readonly controleurAuth: ControleurAuth;
  /** Règles de robustesse du mot de passe issues du paramétrage. */
  readonly reglesMotDePasse?: ReglesMotDePasse;
}

/**
 * Construit les définitions de routes d'authentification et de session pour le
 * registre unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur auth et règles de mot de passe éventuelles.
 * @returns Liste figée des définitions de routes.
 */
export function creerRoutesAuth(
  dependances: DependancesRoutesAuth,
): readonly DefinitionRoute[] {
  const { controleurAuth, reglesMotDePasse } = dependances;

  const gestionnairesInscription =
    reglesMotDePasse !== undefined
      ? [
          creerMiddlewareValidation({
            corps: creerSchemaInscription(reglesMotDePasse),
          }),
          controleurAuth.inscrire,
        ]
      : [controleurAuth.inscrire];

  const gestionnairesConfirmationReinit =
    reglesMotDePasse !== undefined
      ? [
          creerMiddlewareValidation({
            corps: creerSchemaConfirmationReinitialisation(reglesMotDePasse),
          }),
          controleurAuth.confirmerReinitialisation,
        ]
      : [controleurAuth.confirmerReinitialisation];

  return Object.freeze([
    Object.freeze({
      methode: "GET",
      chemin: API_SESSION,
      niveauAcces: NIVEAU_ACCES_PUBLIC,
      description: "État de la session courante et rôles (200 même anonyme).",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([controleurAuth.lireSession]),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_AUTH_INSCRIPTION,
      niveauAcces: NIVEAU_ACCES_PUBLIC,
      description: "Inscription d'un nouveau compte et ouverture de session.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze(gestionnairesInscription),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_AUTH_CONNEXION,
      niveauAcces: NIVEAU_ACCES_PUBLIC,
      description: "Connexion par identifiant et mot de passe.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaConnexion }),
        controleurAuth.connecter,
      ]),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_AUTH_DECONNEXION,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Déconnexion, destruction de session et Clear-Site-Data.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAuth.deconnecter]),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_AUTH_REINITIALISATION,
      niveauAcces: NIVEAU_ACCES_PUBLIC,
      description:
        "Demande de lien de réinitialisation (réponse identique sans fuite).",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeReinitialisation }),
        controleurAuth.demanderReinitialisation,
      ]),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_AUTH_REINITIALISATION_CONFIRMATION,
      niveauAcces: NIVEAU_ACCES_PUBLIC,
      description:
        "Confirmation de réinitialisation du mot de passe par jeton.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze(gestionnairesConfirmationReinit),
    }),
  ]);
}
