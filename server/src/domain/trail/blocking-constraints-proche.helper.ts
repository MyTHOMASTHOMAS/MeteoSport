/**
 * Recherche du parcours proche réalisable lorsqu'aucun itinéraire valide
 * ne relie le départ et l'arrivée (`SPEC-TRAIL-03`, `ADR-007`).
 *
 * @pendingAudit Sous-module interne extrait pour maintenir
 *   `blocking-constraints.engine.ts` sous le plafond de 300 lignes
 *   (`SPEC-ARCH-07`, `SPEC-ARCH-10`).
 * @packageDocumentation
 */
import { TYPE_PARCOURS_PROCHE } from "@meteosport/shared/constants/trail.constants.js";
import { distanceGeodesique } from "@meteosport/shared/utils/geo-distance.utils.js";

import type {
  GrapheSentiers,
  NoeudGraphe,
  TrajetChoisi,
  TraverseeArete,
} from "./trail-graph.types.js";
import {
  construireTrajetDepuisTraversees,
  respecteDifficulte,
} from "./trail-path.helper.js";

/** Plafond de sécurité pour l'énumération des parcours proches. */
const PLAFOND_EXPLORATION_PROCHE = 1000;

/** Candidat pour le parcours proche. */
interface CandidatProche {
  readonly traversees: readonly TraverseeArete[];
  readonly finNoeudId: string;
  readonly costDPlusM: number;
  readonly distanceArriveeM: number;
  readonly distanceAllerM: number;
  readonly cleChemin: string;
}

/**
 * Compare deux candidats de parcours proche selon `SPEC-TRAIL-03`.
 *
 * @param a - Premier candidat.
 * @param b - Second candidat.
 * @returns Négatif si `a` est meilleur que `b`.
 */
function comparerCandidatsProches(
  a: Readonly<CandidatProche>,
  b: Readonly<CandidatProche>,
): number {
  if (a.costDPlusM !== b.costDPlusM) {
    return b.costDPlusM - a.costDPlusM;
  }
  if (a.distanceArriveeM !== b.distanceArriveeM) {
    return a.distanceArriveeM - b.distanceArriveeM;
  }
  if (a.distanceAllerM !== b.distanceAllerM) {
    return a.distanceAllerM - b.distanceAllerM;
  }
  return a.cleChemin.localeCompare(b.cleChemin);
}

/**
 * Recherche le meilleur parcours proche depuis `departId` sous les contraintes
 * actives de dénivelé et de difficulté.
 *
 * @param params - Paramètres d'exploration.
 * @returns Parcours proche, ou `null` si aucun n'est réalisable.
 */
export function rechercherParcoursProche(params: {
  readonly graphe: GrapheSentiers;
  readonly departId: string;
  readonly arriveeId: string;
  readonly allerRetour: boolean;
  readonly deniveleAccepteM: number | null;
  readonly difficulteMaximale: string | null;
  readonly echelleCotation?: readonly string[];
  readonly idsPanelPilote?: readonly string[];
}): TrajetChoisi | null {
  const noeudArrivee: NoeudGraphe | undefined = params.graphe.noeuds.get(
    params.arriveeId,
  );
  const plafondDPlus = params.deniveleAccepteM ?? Number.POSITIVE_INFINITY;
  let meilleur: CandidatProche | null = null;
  let explores = 0;

  /** @complexityExemption Exploration DFS bornée du graphe de sentiers avec élagage et tri déterministe */
  function explorer(etat: {
    readonly noeudId: string;
    readonly traversees: readonly TraverseeArete[];
    readonly visites: ReadonlySet<string>;
    readonly costDPlusM: number;
    readonly distanceAllerM: number;
    readonly cleChemin: string;
  }): void {
    if (explores >= PLAFOND_EXPLORATION_PROCHE) {
      return;
    }
    if (etat.traversees.length > 0) {
      explores += 1;
      const noeudFin = params.graphe.noeuds.get(etat.noeudId);
      const distArr =
        noeudFin && noeudArrivee
          ? distanceGeodesique(noeudFin, noeudArrivee)
          : Number.POSITIVE_INFINITY;
      const candidat: CandidatProche = {
        traversees: etat.traversees,
        finNoeudId: etat.noeudId,
        costDPlusM: etat.costDPlusM,
        distanceArriveeM: distArr,
        distanceAllerM: etat.distanceAllerM,
        cleChemin: etat.cleChemin,
      };
      if (
        meilleur === null ||
        comparerCandidatsProches(candidat, meilleur) < 0
      ) {
        meilleur = candidat;
      }
    }
    const sortantes = params.graphe.adjacence.get(etat.noeudId) ?? [];
    for (const t of sortantes) {
      if (etat.visites.has(t.versNoeudId)) {
        continue;
      }
      if (
        !respecteDifficulte(
          t.arete.cotation,
          params.difficulteMaximale,
          params.echelleCotation,
        )
      ) {
        continue;
      }
      const deltaDPlus = params.allerRetour
        ? t.denivelePositifM + t.deniveleNegatifM
        : t.denivelePositifM;
      const nouveauDPlus = etat.costDPlusM + deltaDPlus;
      if (nouveauDPlus > plafondDPlus) {
        continue;
      }
      const nouveauxVisites = new Set(etat.visites);
      nouveauxVisites.add(t.versNoeudId);
      const cle =
        etat.cleChemin === "" ? t.arete.id : `${etat.cleChemin}|${t.arete.id}`;
      explorer({
        noeudId: t.versNoeudId,
        traversees: [...etat.traversees, t],
        visites: nouveauxVisites,
        costDPlusM: nouveauDPlus,
        distanceAllerM: etat.distanceAllerM + t.longueurM,
        cleChemin: cle,
      });
    }
  }

  explorer({
    noeudId: params.departId,
    traversees: [],
    visites: new Set([params.departId]),
    costDPlusM: 0,
    distanceAllerM: 0,
    cleChemin: "",
  });

  if (meilleur === null) {
    return null;
  }
  const retenu = meilleur as CandidatProche;
  return construireTrajetDepuisTraversees({
    traversees: retenu.traversees,
    departId: params.departId,
    arriveeId: retenu.finNoeudId,
    allerRetour: params.allerRetour,
    type: TYPE_PARCOURS_PROCHE,
    idsPanelPilote: params.idsPanelPilote,
  });
}
