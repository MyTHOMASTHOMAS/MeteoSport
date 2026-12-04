/**
 * @pendingAudit Sous-module extrait de `trail-search.service.ts` (`SRV-SVC-027`)
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes) : libellés des contraintes
 * bloquantes.
 *
 * @packageDocumentation
 */
import {
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_POINTS_NON_RELIES,
  type ContrainteBloquante,
} from "@meteosport/shared/constants/trail.constants.js";
import type { Contrainte } from "@meteosport/shared/types/itinerary.types.js";

/**
 * Construit un objet `Contrainte` lisible pour une contrainte bloquante.
 *
 * @param code - Code de contrainte bloquante.
 * @param deniveleMin - Dénivelé minimal nécessaire éventuel.
 * @returns Contrainte formatée pour la réponse API.
 */
export function libelleContrainteRecherche(
  code: ContrainteBloquante,
  deniveleMin: number | null,
): Contrainte {
  switch (code) {
    case CONTRAINTE_DEPART_HORS_REFERENTIEL:
      return {
        code,
        message: "Le point de départ est hors du référentiel des sentiers.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_ARRIVEE_HORS_REFERENTIEL:
      return {
        code,
        message: "Le point d'arrivée est hors du référentiel des sentiers.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_POINTS_NON_RELIES:
      return {
        code,
        message:
          "Aucun chemin continu du référentiel ne relie ces deux points.",
        valeurNecessaire: null,
      };
    case CONTRAINTE_DENIVELE_ACCEPTE:
      return {
        code,
        message: "Le dénivelé accepté est insuffisant pour relier ces points.",
        valeurNecessaire: deniveleMin,
      };
    case CONTRAINTE_DIFFICULTE_MAXIMALE:
      return {
        code,
        message: "La difficulté maximale demandée ne permet aucun parcours.",
        valeurNecessaire: null,
      };
    case "distance":
      return {
        code,
        message: "Aucune trace ne correspond à la plage de distance demandée.",
        valeurNecessaire: null,
      };
    case "niveau":
      return {
        code,
        message: "Aucune trace ne correspond au niveau souhaité.",
        valeurNecessaire: null,
      };
  }
}
