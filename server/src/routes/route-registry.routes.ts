/**
 * [SRV-RTE-010] Registre unique des routes de l'API (`SPEC-ARCH-04`,
 * `SPEC-AUTH-08`, `REQ-105`, `REQ-106`, `ADR-004`, `ADR-011` point 18) :
 * expose le catalogue statique `registreRoutes`, concatène les définitions
 * des routeurs par domaine et les monte sur le routeur injecté (sans importer
 * `express`) avec contrôle d'accès, `no-store` et validation.
 *
 * @packageDocumentation
 */
import {
  API_ADMIN_ALERTE,
  API_ADMIN_ALERTES,
  API_ADMIN_PARAMETRES,
  API_ADMIN_SENTIER_FORCAGE,
  API_AUTH_CONNEXION,
  API_AUTH_DECONNEXION,
  API_AUTH_INSCRIPTION,
  API_AUTH_REINITIALISATION,
  API_AUTH_REINITIALISATION_CONFIRMATION,
  API_COMPARATEUR,
  API_GPX_TELECHARGEMENT,
  API_GPX_VALIDATION,
  API_METEO_ZONE_PREVISIONS,
  API_MOI_CLASSEMENT,
  API_MOI_CONSENTEMENT,
  API_MOI_EXPORT,
  API_MOI_MOT_DE_PASSE,
  API_MOI_PROFIL,
  API_MOI_SUPPRESSION,
  API_PECHE_RECOMMANDATION,
  API_REGLAGES_AFFICHAGE,
  API_SANTE,
  API_SENTIER,
  API_SESSION,
  API_SPOT,
  API_TRAIL_AJUSTEMENT,
  API_TRAIL_RECHERCHE,
  API_TRAIL_SUGGESTION,
  API_TRAIL_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/api-paths.constants.js";
import {
  NIVEAU_ACCES_ADMINISTRATEUR,
  NIVEAU_ACCES_PUBLIC,
  NIVEAU_ACCES_UTILISATEUR,
  type NiveauAcces,
} from "@meteosport/shared/constants/role.constants.js";

import { creerMiddlewareControleAcces } from "../middlewares/access-control.middleware.js";
import { creerMiddlewareNoStore } from "../middlewares/no-store.middleware.js";
import type { DefinitionRoute, MethodeHttp } from "../types/http.types.js";
import {
  creerRoutesAdmin,
  type DependancesRoutesAdmin,
} from "./admin.routes.js";
import { creerRoutesAuth, type DependancesRoutesAuth } from "./auth.routes.js";
import {
  creerRoutesComparateur,
  type DependancesRoutesComparateur,
} from "./comparator.routes.js";
import {
  creerRoutesPeche,
  type DependancesRoutesPeche,
} from "./fishing.routes.js";
import { creerRoutesGpx, type DependancesRoutesGpx } from "./gpx.routes.js";
import { creerRoutesMoi, type DependancesRoutesMoi } from "./me.routes.js";
import {
  creerRoutesReglages,
  type DependancesRoutesReglages,
} from "./settings.routes.js";
import {
  creerRoutesTrail,
  type DependancesRoutesTrail,
} from "./trail.routes.js";
import {
  creerRoutesMeteo,
  type DependancesRoutesMeteo,
} from "./weather.routes.js";

type GestionnaireRoute = DefinitionRoute["gestionnaires"][number];

/** Interface structurelle d'un routeur HTTP compatible Express, sans import d'`express`. */
export interface RouteurEnregistreur {
  /** Enregistre une route GET. */
  readonly get: (
    chemin: string,
    ...gestionnaires: readonly GestionnaireRoute[]
  ) => unknown;
  /** Enregistre une route POST. */
  readonly post: (
    chemin: string,
    ...gestionnaires: readonly GestionnaireRoute[]
  ) => unknown;
  /** Enregistre une route PUT. */
  readonly put: (
    chemin: string,
    ...gestionnaires: readonly GestionnaireRoute[]
  ) => unknown;
  /** Enregistre une route DELETE. */
  readonly delete: (
    chemin: string,
    ...gestionnaires: readonly GestionnaireRoute[]
  ) => unknown;
}

/** Dépendances agrégées pour instancier toutes les définitions de routes. */
export interface DependancesRegistreRoutes
  extends
    DependancesRoutesAuth,
    DependancesRoutesMoi,
    DependancesRoutesTrail,
    DependancesRoutesMeteo,
    DependancesRoutesPeche,
    DependancesRoutesComparateur,
    DependancesRoutesGpx,
    DependancesRoutesAdmin,
    DependancesRoutesReglages {}

const GESTIONNAIRES_VIDES: readonly GestionnaireRoute[] = Object.freeze([]);

function decl(
  methode: MethodeHttp,
  chemin: string,
  niveauAcces: NiveauAcces,
  hasDonneesPersonnelles: boolean,
): DefinitionRoute {
  return Object.freeze({
    methode,
    chemin,
    niveauAcces,
    description: `${methode} ${chemin}`,
    hasDonneesPersonnelles,
    gestionnaires: GESTIONNAIRES_VIDES,
  });
}

/**
 * Catalogue statique figé de l'ensemble des routes exposées par l'API.
 * Sert de référence unique aux audits de droits d'accès (`ADR-011` point 18).
 */
export const registreRoutes: readonly DefinitionRoute[] = Object.freeze([
  decl("GET", API_SANTE, NIVEAU_ACCES_PUBLIC, false),
  decl("GET", API_SESSION, NIVEAU_ACCES_PUBLIC, true),
  decl("POST", API_AUTH_INSCRIPTION, NIVEAU_ACCES_PUBLIC, true),
  decl("POST", API_AUTH_CONNEXION, NIVEAU_ACCES_PUBLIC, true),
  decl("POST", API_AUTH_DECONNEXION, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_AUTH_REINITIALISATION, NIVEAU_ACCES_PUBLIC, false),
  decl(
    "POST",
    API_AUTH_REINITIALISATION_CONFIRMATION,
    NIVEAU_ACCES_PUBLIC,
    false,
  ),
  decl("GET", API_MOI_PROFIL, NIVEAU_ACCES_UTILISATEUR, true),
  decl("PUT", API_MOI_PROFIL, NIVEAU_ACCES_UTILISATEUR, true),
  decl("PUT", API_MOI_CLASSEMENT, NIVEAU_ACCES_UTILISATEUR, true),
  decl("GET", API_MOI_CONSENTEMENT, NIVEAU_ACCES_UTILISATEUR, true),
  decl("PUT", API_MOI_CONSENTEMENT, NIVEAU_ACCES_UTILISATEUR, true),
  decl("DELETE", API_MOI_CONSENTEMENT, NIVEAU_ACCES_UTILISATEUR, true),
  decl("GET", API_MOI_EXPORT, NIVEAU_ACCES_UTILISATEUR, true),
  decl("POST", API_MOI_SUPPRESSION, NIVEAU_ACCES_UTILISATEUR, true),
  decl("PUT", API_MOI_MOT_DE_PASSE, NIVEAU_ACCES_UTILISATEUR, true),
  decl("POST", API_TRAIL_RECHERCHE, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_TRAIL_SUGGESTION, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_TRAIL_AJUSTEMENT, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_TRAIL_TRAJET_CONSEILLE, NIVEAU_ACCES_UTILISATEUR, false),
  decl("GET", API_SENTIER, NIVEAU_ACCES_UTILISATEUR, false),
  decl("GET", API_METEO_ZONE_PREVISIONS, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_PECHE_RECOMMANDATION, NIVEAU_ACCES_UTILISATEUR, false),
  decl("GET", API_SPOT, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_COMPARATEUR, NIVEAU_ACCES_UTILISATEUR, false),
  decl("POST", API_GPX_VALIDATION, NIVEAU_ACCES_UTILISATEUR, false),
  decl("GET", API_GPX_TELECHARGEMENT, NIVEAU_ACCES_UTILISATEUR, false),
  decl("PUT", API_ADMIN_SENTIER_FORCAGE, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("DELETE", API_ADMIN_SENTIER_FORCAGE, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("GET", API_ADMIN_ALERTES, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("POST", API_ADMIN_ALERTES, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("PUT", API_ADMIN_ALERTE, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("DELETE", API_ADMIN_ALERTE, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("GET", API_ADMIN_PARAMETRES, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("PUT", API_ADMIN_PARAMETRES, NIVEAU_ACCES_ADMINISTRATEUR, false),
  decl("GET", API_REGLAGES_AFFICHAGE, NIVEAU_ACCES_UTILISATEUR, false),
]);

const repondreSante: GestionnaireRoute = (_req, res) => {
  res.status(200).json({ statut: "ok" });
};

/**
 * Construit la liste complète des définitions de routes exécutables à partir
 * des contrôleurs injectés.
 *
 * @param dependances - Contrôleurs et règles de validation injectés.
 * @returns Liste figée de toutes les routes à monter.
 */
export function creerDefinitionsRoutes(
  dependances: DependancesRegistreRoutes,
): readonly DefinitionRoute[] {
  const routeSante: DefinitionRoute = Object.freeze({
    methode: "GET",
    chemin: API_SANTE,
    niveauAcces: NIVEAU_ACCES_PUBLIC,
    description: "Sonde de santé du service.",
    hasDonneesPersonnelles: false,
    gestionnaires: Object.freeze([repondreSante]),
  });

  return Object.freeze([
    routeSante,
    ...creerRoutesAuth(dependances),
    ...creerRoutesMoi(dependances),
    ...creerRoutesTrail(dependances),
    ...creerRoutesMeteo(dependances),
    ...creerRoutesPeche(dependances),
    ...creerRoutesComparateur(dependances),
    ...creerRoutesGpx(dependances),
    ...creerRoutesAdmin(dependances),
    ...creerRoutesReglages(dependances),
  ]);
}

/**
 * Monte chaque définition de route sur le routeur injecté en appliquant
 * le contrôle d'accès par niveau et l'en-tête `Cache-Control: no-store`
 * sur les routes à données personnelles.
 *
 * @param routeur - Routeur Express reçu par injection.
 * @param definitions - Définitions de routes issues du registre.
 * @returns Aucune valeur.
 */
export function monterRegistreRoutes(
  routeur: RouteurEnregistreur,
  definitions: readonly DefinitionRoute[],
): void {
  const middlewareNoStore = creerMiddlewareNoStore();

  for (const definition of definitions) {
    const pile: GestionnaireRoute[] = [
      creerMiddlewareControleAcces(definition.niveauAcces),
    ];
    if (definition.hasDonneesPersonnelles) {
      pile.push(middlewareNoStore);
    }
    pile.push(...definition.gestionnaires);

    switch (definition.methode) {
      case "GET":
        routeur.get(definition.chemin, ...pile);
        break;
      case "POST":
        routeur.post(definition.chemin, ...pile);
        break;
      case "PUT":
        routeur.put(definition.chemin, ...pile);
        break;
      case "DELETE":
        routeur.delete(definition.chemin, ...pile);
        break;
    }
  }
}
