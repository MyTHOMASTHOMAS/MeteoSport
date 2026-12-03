/**
 * [SRV-RTE-009] Définition de la route des réglages publics d'affichage
 * (`SPEC-ARCH-06`, `SPEC-METEO-01`, `R-16`, `ADR-005`, `ADR-006`).
 * Exige le niveau `utilisateur`.
 *
 * @packageDocumentation
 */
import { API_REGLAGES_AFFICHAGE } from "@meteosport/shared/constants/api-paths.constants.js";
import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import type { ControleurReglagesPublics } from "../controllers/public-settings.controller.js";
import type { DefinitionRoute } from "../types/http.types.js";

/** Dépendances injectées pour construire la route des réglages publics. */
export interface DependancesRoutesReglages {
  /** Contrôleur des réglages d'affichage non sensibles. */
  readonly controleurReglagesPublics: ControleurReglagesPublics;
}

/**
 * Construit la définition de route des réglages d'affichage pour le registre
 * unique (`SRV-RTE-010`).
 *
 * @param dependances - Contrôleur des réglages publics injecté.
 * @returns Liste figée des définitions de routes de réglages.
 */
export function creerRoutesReglages(
  dependances: DependancesRoutesReglages,
): readonly DefinitionRoute[] {
  const { controleurReglagesPublics } = dependances;

  return Object.freeze([
    Object.freeze({
      methode: "GET",
      chemin: API_REGLAGES_AFFICHAGE,
      niveauAcces: NIVEAU_ACCES_UTILISATEUR,
      description:
        "Fonds de carte configurés et mentions des sources de données.",
      hasDonneesPersonnelles: false,
      gestionnaires: Object.freeze([
        controleurReglagesPublics.lireReglagesAffichage,
      ]),
    }),
  ]);
}
