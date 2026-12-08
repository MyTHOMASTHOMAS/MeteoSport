/**
 * [SRV-RTE-002] Définitions des routes `/api/moi/…` (`SPEC-AUTH-05..11`,
 * `REQ-105`, `REQ-106`, `R-16`, `ADR-004`, `ADR-011` point 19). Toutes ces
 * routes exigent le niveau `utilisateur` et ne portent aucun identifiant de
 * compte en paramètre.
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
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import {
  creerSchemaChangementMotDePasse,
  schemaConfirmationSuppression,
} from "@meteosport/shared/schemas/auth.schema.js";
import {
  creerSchemaMiseAJourProfil,
  schemaDemandeClassement,
  schemaDemandeConsentement,
} from "@meteosport/shared/schemas/profile.schema.js";
import type { ReglesMotDePasse } from "@meteosport/shared/types/auth.types.js";
import type { PlagesPlausibles } from "@meteosport/shared/types/profile.types.js";

import type { ControleurCompteMoi } from "../controllers/me-account.controller.js";
import type { ControleurProfilMoi } from "../controllers/me-profile.controller.js";
import { creerMiddlewareValidation } from "../middlewares/request-validation.middleware.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire les routes `/api/moi/…`. */
export interface DependancesRoutesMoi {
  /** Contrôleur du profil, du classement et du consentement. */
  readonly controleurProfilMoi: ControleurProfilMoi;
  /** Contrôleur d'export, de suppression et de changement de mot de passe. */
  readonly controleurCompteMoi: ControleurCompteMoi;
  /** Plages plausibles paramétrées pour valider le profil facultatif. */
  readonly plagesPlausibles?: PlagesPlausibles;
  /** Règles de robustesse du mot de passe issues du paramétrage. */
  readonly reglesMotDePasse?: ReglesMotDePasse;
}

/**
 * Construit les définitions de routes `/api/moi/…` pour le registre unique
 * (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleurs personnels et paramètres de validation éventuels.
 * @returns Liste figée des définitions de routes.
 */
export function creerRoutesMoi(
  dependances: DependancesRoutesMoi,
): readonly DefinitionRoute[] {
  const {
    controleurProfilMoi,
    controleurCompteMoi,
    plagesPlausibles,
    reglesMotDePasse,
  } = dependances;

  const gestionnairesModifProfil =
    plagesPlausibles !== undefined
      ? [
          creerMiddlewareValidation({
            corps: creerSchemaMiseAJourProfil(plagesPlausibles),
          }),
          controleurProfilMoi.modifierProfil,
        ]
      : [controleurProfilMoi.modifierProfil];

  const gestionnairesChangementMdp =
    reglesMotDePasse !== undefined
      ? [
          creerMiddlewareValidation({
            corps: creerSchemaChangementMotDePasse(reglesMotDePasse),
          }),
          controleurCompteMoi.changerMotDePasse,
        ]
      : [controleurCompteMoi.changerMotDePasse];

  return Object.freeze([
    Object.freeze({
      methode: "GET",
      chemin: API_MOI_PROFIL,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Lecture du profil facultatif et des défauts appliqués.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([controleurProfilMoi.lireProfil]),
    }),
    Object.freeze({
      methode: "PUT",
      chemin: API_MOI_PROFIL,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Mise à jour des données de forme physique du compte.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze(gestionnairesModifProfil),
    }),
    Object.freeze({
      methode: "PUT",
      chemin: API_MOI_CLASSEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Modification du classement des sports favoris.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeClassement }),
        controleurProfilMoi.modifierClassement,
      ]),
    }),
    Object.freeze({
      methode: "GET",
      chemin: API_MOI_CONSENTEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Lecture de l'état et de l'historique du consentement.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([controleurProfilMoi.lireConsentement]),
    }),
    Object.freeze({
      methode: "PUT",
      chemin: API_MOI_CONSENTEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Octroi explicite du consentement aux données de forme.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeConsentement }),
        controleurProfilMoi.accorderConsentement,
      ]),
    }),
    Object.freeze({
      methode: "DELETE",
      chemin: API_MOI_CONSENTEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description:
        "Retrait du consentement et effacement des données de forme.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([controleurProfilMoi.retirerConsentement]),
    }),
    Object.freeze({
      methode: "GET",
      chemin: API_MOI_EXPORT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Export JSON téléchargeable des données personnelles.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([controleurCompteMoi.exporterCompte]),
    }),
    Object.freeze({
      methode: "POST",
      chemin: API_MOI_SUPPRESSION,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Suppression définitive du compte après confirmation.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaConfirmationSuppression }),
        controleurCompteMoi.supprimerCompte,
      ]),
    }),
    Object.freeze({
      methode: "PUT",
      chemin: API_MOI_MOT_DE_PASSE,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Changement du mot de passe en session.",
      hasDonneesPersonnelles: true,
      gestionnaires: Object.freeze(gestionnairesChangementMdp),
    }),
  ]);
}
