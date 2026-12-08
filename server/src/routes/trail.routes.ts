/**
 * [SRV-RTE-003] Définitions des routes trail et page sentier
 * (`SPEC-TRAIL-01..08`, `R-16`, `ADR-007`, `ADR-008`). Exige le niveau
 * `utilisateur` et valide les corps de requête via `shared/schemas/`.
 *
 * @packageDocumentation
 */
import type { ZodType } from 'zod';
import {
  API_SENTIER,
  API_TRAIL_AJUSTEMENT,
  API_TRAIL_RECHERCHE,
  API_TRAIL_REPERES,
  API_TRAIL_SUGGESTION,
  API_TRAIL_TRAJET_CONSEILLE,
} from '@meteosport/shared/constants/api-paths.constants.js';
import { NIVEAU_ACCES_UTILISATEUR } from '@meteosport/shared/constants/role.constants.js';
import {
  schemaCriteresRecherche,
  schemaDemandeAjustement,
  schemaDemandeSuggestion,
  schemaDemandeTrajetConseille,
} from '@meteosport/shared/schemas/trail-search.schema.js';

import type { ControleurPageSentier } from '../controllers/trail-page.controller.js';
import type { ControleurRechercheTrail } from '../controllers/trail-search.controller.js';
import { creerMiddlewareValidation } from '../middlewares/request-validation.middleware.js';
import type { DefinitionRoute } from '../types/http.types.js';

/** Dépendances injectées pour construire les routes trail. */
export interface DependancesRoutesTrail {
  /** Contrôleur de recherche, suggestion, ajustement et trajet conseillé. */
  readonly controleurRechercheTrail: ControleurRechercheTrail;
  /** Contrôleur de lecture de la page d'un sentier. */
  readonly controleurPageSentier: ControleurPageSentier;
}

/**
 * Construit les définitions de routes trail pour le registre unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleurs trail injectés.
 * @returns Liste figée des définitions de routes trail.
 */
export function creerRoutesTrail(dependances: DependancesRoutesTrail): readonly DefinitionRoute[] {
  const { controleurRechercheTrail, controleurPageSentier } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: 'POST',
      chemin: API_TRAIL_RECHERCHE,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Recherche d'itinéraire trail départ → arrivée.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({
          corps: schemaCriteresRecherche as ZodType<unknown>,
        }),
        controleurRechercheTrail.rechercher,
      ]),
    }),
    Object.freeze({
      methode: 'POST',
      chemin: API_TRAIL_SUGGESTION,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: 'Suggestion de trace trail par distance ou niveau.',
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({
          corps: schemaDemandeSuggestion as ZodType<unknown>,
        }),
        controleurRechercheTrail.suggerer,
      ]),
    }),
    Object.freeze({
      methode: 'POST',
      chemin: API_TRAIL_AJUSTEMENT,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: 'Ajustement du trajet trail choisi.',
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({
          corps: schemaDemandeAjustement as ZodType<unknown>,
        }),
        controleurRechercheTrail.ajuster,
      ]),
    }),
    Object.freeze({
      methode: 'POST',
      chemin: API_TRAIL_TRAJET_CONSEILLE,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Recommandation d'un trajet conseillé sur le panel pilote.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        creerMiddlewareValidation({
          corps: schemaDemandeTrajetConseille as ZodType<unknown>,
        }),
        controleurRechercheTrail.recommanderTrajetConseille,
      ]),
    }),
    Object.freeze({
      methode: 'GET',
      chemin: API_SENTIER,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: "Page détaillée d'un sentier.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurPageSentier.lirePageSentier]),
    }),
    Object.freeze({
      methode: 'GET',
      chemin: API_TRAIL_REPERES,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description: 'Points de départ connus et parcours pilotes.',
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([controleurPageSentier.lireReperes]),
    }),
  ]);
}
