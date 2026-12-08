/**
 * [WEB-API-003] Appels typés du domaine trail (`SPEC-TRAIL-01..08`, `ADR-007`).
 * Les réponses d'itinéraire portent les résultats de calcul et les alertes en cours.
 *
 * @packageDocumentation
 */
import {
  API_SENTIER,
  API_TRAIL_AJUSTEMENT,
  API_TRAIL_RECHERCHE,
  API_TRAIL_REPERES,
  API_TRAIL_SUGGESTION,
  API_TRAIL_TRAJET_CONSEILLE,
  PARAM_ID,
} from '@meteosport/shared/constants/api-paths.constants.js';
import {
  schemaItineraire,
  schemaReponseItineraire,
} from '@meteosport/shared/schemas/itinerary.schema.js';
import {
  schemaPageSentier,
  schemaReperesTrail,
} from '@meteosport/shared/schemas/referential.schema.js';
import type { ReponseItineraire } from '@meteosport/shared/types/itinerary.types.js';
import type { PageSentier, ReperesTrail } from '@meteosport/shared/types/referential.types.js';
import { z } from 'zod';

import { requeteJson } from '../services/api-client.service.js';
import type { ResultatHttp } from '../types/http.types.js';

/** Schéma typé de réponse d'itinéraire (accepte enveloppé `{ itineraire }` ou direct `Itineraire`). */
const schemaItineraireType = z.union([
  schemaReponseItineraire,
  schemaItineraire.transform((itineraire) => ({ itineraire })),
]) as z.ZodType<ReponseItineraire>;

/**
 * Recherche un itinéraire entre un départ et une arrivée (`POST /api/trail/recherche`).
 *
 * @param corps - Critères de recherche trail saisis.
 * @returns Réponse d'itinéraire avec résultats de calcul et alertes.
 */
export function rechercherItineraire(corps: unknown): Promise<ResultatHttp<ReponseItineraire>> {
  return requeteJson({
    chemin: API_TRAIL_RECHERCHE,
    methode: 'POST',
    corps,
    schema: schemaItineraireType,
  });
}

/**
 * Suggère une trace par distance cible ou par niveau (`POST /api/trail/suggestion`).
 *
 * @param corps - Critères de suggestion trail.
 * @returns Réponse d'itinéraire suggéré.
 */
export function suggererItineraire(corps: unknown): Promise<ResultatHttp<ReponseItineraire>> {
  return requeteJson({
    chemin: API_TRAIL_SUGGESTION,
    methode: 'POST',
    corps,
    schema: schemaItineraireType,
  });
}

/**
 * Ajuste un itinéraire en remplaçant un sentier choisi (`POST /api/trail/ajustement`).
 *
 * @param corps - Critères et sentier à remplacer ou contourner.
 * @returns Réponse d'itinéraire recalculé.
 */
export function ajusterItineraire(corps: unknown): Promise<ResultatHttp<ReponseItineraire>> {
  return requeteJson({
    chemin: API_TRAIL_AJUSTEMENT,
    methode: 'POST',
    corps,
    schema: schemaItineraireType,
  });
}

/**
 * Demande le trajet conseillé sur le panel pilote (`POST /api/trail/trajet-conseille`).
 *
 * @param corps - Critères ou filtres du trajet conseillé.
 * @returns Réponse d'itinéraire conseillé avec explication.
 */
export function obtenirTrajetConseille(corps: unknown): Promise<ResultatHttp<ReponseItineraire>> {
  return requeteJson({
    chemin: API_TRAIL_TRAJET_CONSEILLE,
    methode: 'POST',
    corps,
    schema: schemaItineraireType,
  });
}

/**
 * Charge la fiche détaillée d'un sentier (`GET /api/sentiers/:id`).
 *
 * @param sentierId - Identifiant du sentier.
 * @returns Cotation, état, points d'eau et alertes en cours.
 */
export function lirePageSentier(sentierId: string): Promise<ResultatHttp<PageSentier>> {
  const chemin = API_SENTIER.replace(`:${PARAM_ID}`, encodeURIComponent(sentierId));
  return requeteJson({
    chemin,
    methode: 'GET',
    schema: schemaPageSentier as z.ZodType<PageSentier>,
  });
}

/**
 * Lit les points de départ connus et les parcours pilotes (`GET /api/trail/reperes`).
 *
 * @returns Repères de saisie trail.
 */
export function lireReperesTrail(): Promise<ResultatHttp<ReperesTrail>> {
  return requeteJson({ chemin: API_TRAIL_REPERES, methode: 'GET', schema: schemaReperesTrail });
}
