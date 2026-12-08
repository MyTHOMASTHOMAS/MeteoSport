/**
 * Exploration bornée et sélection du meilleur candidat pour la suggestion
 * de trace (`SPEC-TRAIL-04`, `ADR-007`).
 *
 * @pendingAudit Sous-module interne extrait pour maintenir `route-suggestion.engine.ts`
 *   sous le plafond de 300 lignes (`SPEC-ARCH-07`, `SPEC-ARCH-10`).
 * @packageDocumentation
 */
import {
  MODE_RECHERCHE_DISTANCE,
  TYPE_PARCOURS_PROCHE,
  TYPE_TRAJET_CHOISI,
  type ModeRecherche,
} from "@meteosport/shared/constants/trail.constants.js";

import { calculerTempsParcours, type ContexteCalcul } from "../calc/index.js";

import type {
  EntreeSuggestionTrace,
  ParametresSuggestion,
  TraceSuggeree,
  TrajetChoisi,
  TraverseeArete,
} from "./trail-graph.types.js";
import {
  construireTrajetDepuisTraversees,
  respecteDifficulte,
} from "./trail-path.helper.js";

/** Plafond par défaut du nombre de chemins explorés (`ADR-007`). */
const PLAFOND_EXPLORATION_DEFAUT = 100;

/** Candidat évalué lors de l'énumération. */
export interface CandidatSuggestion {
  readonly trajet: TrajetChoisi;
  readonly metric: number;
  readonly dureeEstimeeMinutes: number | null;
  readonly cleChemin: string;
}

/**
 * Calcule la métrique (distance en mètres ou durée en minutes) d'un trajet.
 *
 * @param trajet - Trajet candidat.
 * @param mode - Mode de recherche (`distance` ou `niveau`).
 * @param profil - Profil utilisateur optionnel (VMA).
 * @param parametres - Paramètres de calcul injectés.
 * @returns Métrique et durée estimée éventuelle.
 */
function evaluerMetriqueTrajet(
  trajet: Readonly<TrajetChoisi>,
  mode: ModeRecherche,
  profil?: { readonly vma?: number | null },
  parametres?: Readonly<ParametresSuggestion>,
): { readonly metric: number; readonly dureeEstimeeMinutes: number | null } {
  if (mode === MODE_RECHERCHE_DISTANCE) {
    return { metric: trajet.longueurM, dureeEstimeeMinutes: null };
  }
  const contexte: ContexteCalcul = {
    trajet: {
      troncons: trajet.passages.map((p) => ({
        identifiant: p.sentierId,
        longueurKm: p.longueurM / 1000,
        denivelePositifM: p.denivelePositifM,
        deniveleNegatifM: p.deniveleNegatifM,
        altitudes: p.geometrie.map((pt) => pt.alt),
        sens: p.sens,
      })),
    },
    profil: profil !== undefined ? { vma: profil.vma ?? null } : undefined,
    parametres: {
      paliersVma: parametres?.paliersVma,
      pourcentageAllureRandonnee: parametres?.pourcentageAllureRandonnee,
      pourcentageAllureTrail: parametres?.pourcentageAllureTrail,
      vmaDefaut: parametres?.vmaDefaut,
    },
  };
  const temps = calculerTempsParcours(contexte);
  const duree = temps.tempsTotalMinutes ?? 0;
  return { metric: duree, dureeEstimeeMinutes: duree };
}

/**
 * Énumère les chemins simples depuis `departId` sous contraintes actives.
 *
 * @param params - Critères d'exploration et borne supérieure d'élagage.
 * @returns Liste des candidats trouvés.
 */
export function explorerCheminsSuggestion(params: {
  readonly entree: Readonly<EntreeSuggestionTrace>;
  readonly allerRetour: boolean;
  readonly deniveleAccepteM: number | null;
  readonly difficulteMaximale: string | null;
  readonly borneMaxM: number;
}): readonly CandidatSuggestion[] {
  const { entree } = params;
  if (!entree.graphe.noeuds.has(entree.departId)) {
    return [];
  }
  const plafondDPlus = params.deniveleAccepteM ?? Number.POSITIVE_INFINITY;
  const maxExplores =
    entree.nombreMaximalCheminsExplores ?? PLAFOND_EXPLORATION_DEFAUT;
  const candidats: CandidatSuggestion[] = [];
  let explores = 0;

  function dfs(etat: {
    readonly noeudId: string;
    readonly traversees: readonly TraverseeArete[];
    readonly visites: ReadonlySet<string>;
    readonly costDPlusM: number;
    readonly cleChemin: string;
  }): void {
    if (explores >= maxExplores) {
      return;
    }
    if (etat.traversees.length > 0) {
      explores += 1;
      const trajet = construireTrajetDepuisTraversees({
        traversees: etat.traversees,
        departId: entree.departId,
        arriveeId: etat.noeudId,
        allerRetour: params.allerRetour,
      });
      const evalM = evaluerMetriqueTrajet(
        trajet,
        entree.mode,
        entree.profil,
        entree.parametres,
      );
      if (evalM.metric > params.borneMaxM) {
        return;
      }
      candidats.push({
        trajet,
        metric: evalM.metric,
        dureeEstimeeMinutes: evalM.dureeEstimeeMinutes,
        cleChemin: etat.cleChemin,
      });
    }
    const sortantes = entree.graphe.adjacence.get(etat.noeudId) ?? [];
    for (const t of sortantes) {
      if (etat.visites.has(t.versNoeudId)) {
        continue;
      }
      if (
        !respecteDifficulte(
          t.arete.cotation,
          params.difficulteMaximale,
          entree.echelleCotation,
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
      const visites = new Set(etat.visites);
      visites.add(t.versNoeudId);
      const cle =
        etat.cleChemin === "" ? t.arete.id : `${etat.cleChemin}|${t.arete.id}`;
      dfs({
        noeudId: t.versNoeudId,
        traversees: [...etat.traversees, t],
        visites,
        costDPlusM: nouveauDPlus,
        cleChemin: cle,
      });
    }
  }

  dfs({
    noeudId: entree.departId,
    traversees: [],
    visites: new Set([entree.departId]),
    costDPlusM: 0,
    cleChemin: "",
  });
  return candidats;
}

/**
 * Calcule la distance d'une valeur à l'intervalle `[min, max]`.
 *
 * @param val - Valeur mesurée.
 * @param min - Borne inférieure.
 * @param max - Borne supérieure.
 * @returns Écart à la plage (0 si dedans).
 */
function ecartPlage(val: number, min: number, max: number): number {
  if (val < min) return min - val;
  if (val > max) return val - max;
  return 0;
}

/**
 * Choisit le meilleur candidat selon la proximité à la plage puis au milieu.
 *
 * @param candidats - Candidats évalués.
 * @param min - Borne inférieure cible.
 * @param max - Borne supérieure cible.
 * @returns Meilleur candidat, ou `null`.
 */
export function choisirMeilleurCandidat(
  candidats: readonly CandidatSuggestion[],
  min: number,
  max: number,
): CandidatSuggestion | null {
  if (candidats.length === 0) {
    return null;
  }
  const milieu = (min + max) / 2;
  let meilleur = candidats[0]!;
  for (let i = 1; i < candidats.length; i += 1) {
    const c = candidats[i]!;
    const eC = ecartPlage(c.metric, min, max);
    const eM = ecartPlage(meilleur.metric, min, max);
    if (eC !== eM) {
      if (eC < eM) meilleur = c;
      continue;
    }
    const dC = Math.abs(c.metric - milieu);
    const dM = Math.abs(meilleur.metric - milieu);
    if (
      dC < dM ||
      (dC === dM && c.cleChemin.localeCompare(meilleur.cleChemin) < 0)
    ) {
      meilleur = c;
    }
  }
  return meilleur;
}

/**
 * Convertit un candidat en `TraceSuggeree` figée.
 *
 * @param candidat - Candidat retenu.
 * @param isDansLaPlage - Indique si la trace respecte la plage cible.
 * @returns Trace suggérée ou trace proche.
 */
export function formaterTraceSuggeree(
  candidat: Readonly<CandidatSuggestion>,
  isDansLaPlage: boolean,
): TraceSuggeree {
  return Object.freeze({
    ...candidat.trajet,
    type: isDansLaPlage ? TYPE_TRAJET_CHOISI : TYPE_PARCOURS_PROCHE,
    dansLaPlage: isDansLaPlage,
    estTraceProche: !isDansLaPlage,
    dureeEstimeeMinutes: candidat.dureeEstimeeMinutes,
  });
}
