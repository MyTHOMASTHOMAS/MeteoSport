/**
 * [SRV-DOM-043] Identification des contraintes bloquantes (points non reliés,
 * dénivelé accepté, difficulté maximale, point hors référentiel), calcul du
 * dénivelé minimal nécessaire et recherche d'un parcours proche réalisable
 * (`SPEC-TRAIL-03`, `ADR-007`).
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

import { rechercherParcoursProche } from "./blocking-constraints-proche.helper.js";
import {
  construireTrajetChoisi,
  rechercherCheminOptimal,
} from "./constrained-path.engine.js";
import type {
  EntreeTrajetChoisi,
  GrapheSentiers,
  ResultatContraintesBloquantes,
} from "./trail-graph.types.js";
import { estSortieAllerRetour } from "./trail-path.helper.js";

/**
 * Vérifie si un point rattaché ou identifiant est hors référentiel.
 *
 * @param graphe - Graphe des sentiers.
 * @param id - Identifiant de nœud.
 * @param point - Point rattaché optionnel.
 * @returns `true` si hors référentiel.
 */
function estHorsReferentiel(
  graphe: Readonly<GrapheSentiers>,
  id: string,
  point?: { readonly horsReferentiel?: boolean },
): boolean {
  if (point?.horsReferentiel === true) {
    return true;
  }
  return !graphe.noeuds.has(id);
}

/**
 * Isole les contraintes bloquantes lorsque le départ et l'arrivée sont dans le graphe.
 *
 * @param entree - Critères de recherche.
 * @param allerRetour - Indique si la sortie est en aller-retour.
 * @returns Contraintes et dénivelé minimal nécessaire.
 */
function diagnostiquerContraintesConnectees(
  entree: Readonly<EntreeTrajetChoisi>,
  allerRetour: boolean,
): {
  readonly contraintes: readonly ContrainteBloquante[];
  readonly deniveleMinimalNecessaireM: number | null;
} {
  const connexe = rechercherCheminOptimal({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: null,
    difficulteMaximale: null,
    echelleCotation: entree.echelleCotation,
    critere: "distance",
  });
  if (connexe === null) {
    return {
      contraintes: [CONTRAINTE_POINTS_NON_RELIES],
      deniveleMinimalNecessaireM: null,
    };
  }
  const cheminAvecDiff = rechercherCheminOptimal({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    echelleCotation: entree.echelleCotation,
    critere: "denivele",
  });
  if (cheminAvecDiff !== null) {
    return {
      contraintes: [CONTRAINTE_DENIVELE_ACCEPTE],
      deniveleMinimalNecessaireM: cheminAvecDiff.costDPlusM,
    };
  }
  const contraintes: ContrainteBloquante[] = [CONTRAINTE_DIFFICULTE_MAXIMALE];
  const cheminAvecDeniv = rechercherCheminOptimal({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: null,
    echelleCotation: entree.echelleCotation,
    critere: "distance",
  });
  if (cheminAvecDeniv === null) {
    contraintes.push(CONTRAINTE_DENIVELE_ACCEPTE);
  }
  return { contraintes, deniveleMinimalNecessaireM: null };
}

/**
 * Diagnostique les contraintes bloquantes d'une recherche départ → arrivée
 * lorsqu'aucun itinéraire valide n'a pu être construit (`SPEC-TRAIL-03`).
 *
 * @param entree - Graphe, points et critères de recherche.
 * @returns Liste des contraintes bloquantes, dénivelé minimal nécessaire et parcours proche.
 */
export function identifierContraintesBloquantes(
  entree: Readonly<EntreeTrajetChoisi>,
): ResultatContraintesBloquantes {
  const horsDep = estHorsReferentiel(
    entree.graphe,
    entree.departId,
    entree.depart,
  );
  const horsArr = estHorsReferentiel(entree.graphe, entree.arriveeId);
  if (horsDep || horsArr) {
    const contraintes: ContrainteBloquante[] = [];
    if (horsDep) contraintes.push(CONTRAINTE_DEPART_HORS_REFERENTIEL);
    if (horsArr) contraintes.push(CONTRAINTE_ARRIVEE_HORS_REFERENTIEL);
    return Object.freeze({
      contraintes: Object.freeze(contraintes),
      deniveleMinimalNecessaireM: null,
      parcoursProche: null,
      aucunParcoursProche: true,
      trajetChoisi: null,
    });
  }

  const trajetValide = construireTrajetChoisi(entree);
  if (trajetValide !== null) {
    return Object.freeze({
      contraintes: Object.freeze([]),
      deniveleMinimalNecessaireM: null,
      parcoursProche: null,
      aucunParcoursProche: false,
      trajetChoisi: trajetValide,
    });
  }

  const allerRetour = estSortieAllerRetour(
    entree.typeSortie,
    entree.allerRetour,
  );
  const diag = diagnostiquerContraintesConnectees(entree, allerRetour);
  const parcoursProche = rechercherParcoursProche({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    echelleCotation: entree.echelleCotation,
    idsPanelPilote: entree.idsPanelPilote,
  });

  return Object.freeze({
    contraintes: Object.freeze(diag.contraintes),
    deniveleMinimalNecessaireM: diag.deniveleMinimalNecessaireM,
    parcoursProche,
    aucunParcoursProche: parcoursProche === null,
    trajetChoisi: null,
  });
}
