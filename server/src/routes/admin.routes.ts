/**
 * [SRV-RTE-008] Définitions des routes `/api/admin/…` (`SPEC-ADMIN-01..03`,
 * `SPEC-ARCH-05`, `REQ-021..023`, `REQ-106`, `R-08`, `R-11`, `R-16`, `ADR-003`,
 * `ADR-004`). Toutes ces routes exigent le niveau `administrateur`.
 *
 * @packageDocumentation
 */
import {
  API_ADMIN_ACTIVITES,
  API_ADMIN_ALERTE,
  API_ADMIN_ALERTES,
  API_ADMIN_PARAMETRES,
  API_ADMIN_SENTIER_FORCAGE,
} from '@meteosport/shared/constants/api-paths.constants.js';
import { NIVEAU_ACCES_ADMINISTRATEUR } from '@meteosport/shared/constants/role.constants.js';
import {
  schemaDemandeForcage,
  schemaDemandeModificationParametre,
} from '@meteosport/shared/schemas/admin.schema.js';

import type { ControleurAdminAlerte } from '../controllers/admin-alert.controller.js';
import type { ControleurAdminParametres } from '../controllers/admin-parameter.controller.js';
import type { ControleurAdminSentier } from '../controllers/admin-trail.controller.js';
import { creerMiddlewareValidation } from '../middlewares/request-validation.middleware.js';
import type { DefinitionRoute } from '../types/http.types.js';

/** Dépendances injectées pour construire les routes `/api/admin/…`. */
export interface DependancesRoutesAdmin {
  /** Contrôleur de forçage de l'état des sentiers. */
  readonly controleurAdminSentier: ControleurAdminSentier;
  /** Contrôleur de gestion des alertes génériques. */
  readonly controleurAdminAlerte: ControleurAdminAlerte;
  /** Contrôleur des paramètres métier (conditionnel, point ouvert A-01). */
  readonly controleurAdminParametres?: ControleurAdminParametres;
}

/**
 * Construit les définitions de routes `/api/admin/…` pour le registre unique
 * (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleurs d'administration injectés.
 * @returns Liste figée des définitions de routes d'administration.
 */
export function creerRoutesAdmin(dependances: DependancesRoutesAdmin): readonly DefinitionRoute[] {
  const { controleurAdminSentier, controleurAdminAlerte, controleurAdminParametres } = dependances;

  const routes: DefinitionRoute[] = [
    Object.freeze({
      methode: 'GET',
      chemin: API_ADMIN_ACTIVITES,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: "Liste les sentiers (état, forçage) et les spots pour l'administration.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminSentier.listerActivites]),
    }),
    Object.freeze({
      methode: 'GET',
      chemin: API_ADMIN_SENTIER_FORCAGE,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: "Historique des forçages d'un sentier.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminSentier.lireHistoriqueForcages]),
    }),
    Object.freeze({
      methode: 'PUT',
      chemin: API_ADMIN_SENTIER_FORCAGE,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description:
        "Pose ou corrige le forçage de l'état d'un sentier (durée fixée ou sans limite).",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({ corps: schemaDemandeForcage }),
        controleurAdminSentier.forcerEtatSentier,
      ]),
    }),
    Object.freeze({
      methode: 'DELETE',
      chemin: API_ADMIN_SENTIER_FORCAGE,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: "Lève le forçage en cours de l'état d'un sentier.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminSentier.retirerForcageSentier]),
    }),
    Object.freeze({
      methode: 'GET',
      chemin: API_ADMIN_ALERTES,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: "Liste toutes les alertes génériques d'administration.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminAlerte.listerAlertes]),
    }),
    Object.freeze({
      methode: 'POST',
      chemin: API_ADMIN_ALERTES,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: 'Crée une alerte rattachée à un ou plusieurs sentiers ou spots de pêche.',
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminAlerte.creerAlerte]),
    }),
    Object.freeze({
      methode: 'PUT',
      chemin: API_ADMIN_ALERTE,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: "Modifie les rattachements, la durée ou le contenu d'une alerte.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminAlerte.modifierAlerte]),
    }),
    Object.freeze({
      methode: 'DELETE',
      chemin: API_ADMIN_ALERTE,
      niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
      description: 'Retire explicitement une alerte générique.',
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurAdminAlerte.retirerAlerte]),
    }),
  ];

  if (controleurAdminParametres !== undefined) {
    routes.push(
      Object.freeze({
        methode: 'GET',
        chemin: API_ADMIN_PARAMETRES,
        niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
        description: 'Liste le catalogue des paramètres métier et leur historique.',
        hasDonneesPersonnelles: false,
        gestionnaires: Object.freeze([controleurAdminParametres.listerParametres]),
      }),
      Object.freeze({
        methode: 'PUT',
        chemin: API_ADMIN_PARAMETRES,
        niveauAcces: NIVEAU_ACCES_ADMINISTRATEUR,
        description: 'Modifie un paramètre métier avec motif obligatoire journalisé.',
        hasDonneesPersonnelles: false,
        gestionnaires: Object.freeze([
          creerMiddlewareValidation({
            corps: schemaDemandeModificationParametre,
          }),
          controleurAdminParametres.modifierParametre,
        ]),
      }),
    );
  }

  return Object.freeze(routes);
}
