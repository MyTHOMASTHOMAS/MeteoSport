/**
 * [SRV-DOM-044] Suggestion de trace par distance ou par niveau par
 * énumération plafonnée des chemins simples (`SPEC-TRAIL-04`, `ADR-007`,
 * `REQ-010`). La durée en mode niveau est calculée via `calc/`.
 *
 * @packageDocumentation
 */
import {
  CONTRAINTE_DISTANCE,
  CONTRAINTE_NIVEAU,
  MODE_RECHERCHE_DISTANCE,
  type ContrainteBloquante,
} from "@meteosport/shared/constants/trail.constants.js";

import { determinerContraintesSuggestion } from "./route-suggestion-constraints.helper.js";
import {
  choisirMeilleurCandidat,
  explorerCheminsSuggestion,
  formaterTraceSuggeree,
} from "./route-suggestion-explorer.helper.js";
import type {
  EntreeSuggestionTrace,
  ResultatSuggestion,
} from "./trail-graph.types.js";
import { estSortieAllerRetour } from "./trail-path.helper.js";

/**
 * Résout la plage cible `[min, max]` selon le mode de recherche.
 *
 * @param entree - Demande de suggestion.
 * @returns Bornes de la plage cible et code de contrainte associé.
 */
function normaliserNiveauSuggestion(valeur: string | null | undefined): string {
  return (valeur ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

function resoudrePlageCible(entree: Readonly<EntreeSuggestionTrace>): {
  readonly min: number;
  readonly max: number;
  readonly contraintePlage: ContrainteBloquante;
} {
  if (entree.mode === MODE_RECHERCHE_DISTANCE) {
    return {
      min: entree.distanceMinM ?? 0,
      max: entree.distanceMaxM ?? Number.POSITIVE_INFINITY,
      contraintePlage: CONTRAINTE_DISTANCE,
    };
  }
  const cible = normaliserNiveauSuggestion(entree.niveauSouhaite);
  const plage = entree.parametres?.plagesDureeParNiveau?.find(
    (p) => normaliserNiveauSuggestion(p.niveau) === cible,
  );
  return {
    min: plage?.dureeMinMinutes ?? 0,
    max: plage?.dureeMaxMinutes ?? Number.POSITIVE_INFINITY,
    contraintePlage: CONTRAINTE_NIVEAU,
  };
}

/**
 * Suggère une trace sur sentiers du référentiel par distance ou par niveau
 * (`SPEC-TRAIL-04`, `ADR-007`).
 *
 * @param entree - Graphe, point de départ, mode et critères.
 * @returns Résultat contenant la trace dans la plage ou la trace proche + contraintes.
 */
export function suggererTrace(
  entree: Readonly<EntreeSuggestionTrace>,
): ResultatSuggestion {
  const allerRetour = estSortieAllerRetour(
    entree.typeSortie,
    entree.allerRetour,
  );
  const { min, max, contraintePlage } = resoudrePlageCible(entree);
  const dansLaPlage = explorerCheminsSuggestion({
    entree,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    borneMaxM: max,
  }).filter((c) => c.metric >= min && c.metric <= max);

  const meilleurValide = choisirMeilleurCandidat(dansLaPlage, min, max);
  if (meilleurValide !== null) {
    return Object.freeze({
      dansLaPlage: true,
      suggestionValide: true,
      trace: formaterTraceSuggeree(meilleurValide, true),
      traceProche: null,
      aucuneTraceProche: false,
      contraintes: Object.freeze([]),
    });
  }

  const candidatsRepli = explorerCheminsSuggestion({
    entree,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    borneMaxM: Number.POSITIVE_INFINITY,
  });
  const meilleurProche = choisirMeilleurCandidat(candidatsRepli, min, max);
  const traceProche =
    meilleurProche !== null
      ? formaterTraceSuggeree(meilleurProche, false)
      : null;

  const contraintes = determinerContraintesSuggestion({
    entree,
    contraintePlage,
    aTraceProche: traceProche !== null,
    existeDansPlage: (f) => {
      const bMax = f.sansBorneMax === true ? Number.POSITIVE_INFINITY : max;
      const c = explorerCheminsSuggestion({
        entree,
        allerRetour,
        deniveleAccepteM: f.deniveleAccepteM,
        difficulteMaximale: f.difficulteMaximale,
        borneMaxM: bMax,
      });
      return f.sansBorneMax === true
        ? c.length > 0
        : c.some((x) => x.metric >= min && x.metric <= max);
    },
  });

  return Object.freeze({
    dansLaPlage: false,
    suggestionValide: false,
    trace: null,
    traceProche,
    aucuneTraceProche: traceProche === null,
    contraintes,
  });
}
