/**
 * [SRV-DOM-059] Moteur pur du comparateur trail / pêche du jour même
 * (`SPEC-COMP-01`..`03`, `R-12`, `R-19`, `R-07`, `ADR-008`).
 *
 * Calcule le score comparatif justifié entre trail (sentiers du panel pilote
 * proches) et pêche (spots proches), applique la priorité du double
 * défavorable, le seuil d'équivalence et le départage par les sports favoris,
 * ainsi que la réserve de vigilance officielle majeure et l'indisponibilité
 * partielle ou totale sans jamais inventer de donnée.
 *
 * @packageDocumentation
 */

import {
  ACTIVITE_PECHE,
  ACTIVITE_TRAIL,
  type Activite,
} from "@meteosport/shared/constants/sport.constants.js";
import {
  evaluerActivitePeche,
  resoudreAlerteComparateur,
  resoudreVigilancesComparateur,
  trierIndisponibilitesComparateur,
} from "./comparator-peche.helper.js";
import {
  creerEvaluationNonEvaluable,
  evaluerActiviteTrail,
  resoudreCreneauComparateur,
  resoudreJourComparateur,
} from "./comparator-trail.helper.js";
import type {
  EntreeComparateur,
  EvaluationActiviteComparateur,
  ResultatComparateurDomaine,
} from "./comparator.types.js";

/** Seuil d'équivalence par défaut entre scores trail et pêche (`R-12`). */
const SEUIL_EQUIVALENCE_DEFAUT = 25;

/** Seuil minimal de score pêche non défavorable par défaut. */
const SEUIL_FAVORABLE_PECHE_DEFAUT = 40;

interface DecisionComparateur {
  readonly activiteRecommandee: Activite | null;
  readonly aucuneSortieRecommandee: boolean;
  readonly departageParFavoris: boolean;
  readonly departageFavoris: Activite | null;
  readonly sortieJugeeFavorable: boolean;
  readonly message: string | null;
}

function resoudreSeuil(
  valeurDirecte: number | null | undefined,
  valeurParam: number | null | undefined,
  defaut: number,
): number {
  if (typeof valeurDirecte === "number" && Number.isFinite(valeurDirecte)) {
    return valeurDirecte;
  }
  if (typeof valeurParam === "number" && Number.isFinite(valeurParam)) {
    return valeurParam;
  }
  return defaut;
}

function resoudrePremierFavori(
  favoris: readonly Activite[] | null | undefined,
): Activite | null {
  if (!favoris || favoris.length === 0) {
    return null;
  }
  const premier = favoris[0];
  if (premier === ACTIVITE_TRAIL || premier === ACTIVITE_PECHE) {
    return premier;
  }
  return null;
}

/** @complexityExemption Arbitrage multi-critères trail vs pêche (évaluabilité, vigilance, seuils, favori) */
function deciderComparaison(args: {
  readonly trail: EvaluationActiviteComparateur;
  readonly peche: EvaluationActiviteComparateur;
  readonly seuilEquivalence: number;
  readonly premierFavori: Activite | null;
  readonly vigilanceActive: boolean;
}): DecisionComparateur {
  const { trail, peche, seuilEquivalence, premierFavori, vigilanceActive } =
    args;

  if (
    !trail.evaluable ||
    !peche.evaluable ||
    trail.score === null ||
    peche.score === null
  ) {
    return {
      activiteRecommandee: null,
      aucuneSortieRecommandee: false,
      departageParFavoris: false,
      departageFavoris: null,
      sortieJugeeFavorable: false,
      message: "Comparaison partielle ou impossible : données insuffisantes.",
    };
  }

  if (trail.defavorableEtabli && peche.defavorableEtabli) {
    return {
      activiteRecommandee: null,
      aucuneSortieRecommandee: true,
      departageParFavoris: false,
      departageFavoris: null,
      sortieJugeeFavorable: false,
      message:
        "Les deux activités sont défavorables : aucune sortie recommandée.",
    };
  }

  const ecart = Math.abs(trail.score - peche.score);
  if (ecart < seuilEquivalence) {
    if (!premierFavori) {
      return {
        activiteRecommandee: null,
        aucuneSortieRecommandee: false,
        departageParFavoris: false,
        departageFavoris: null,
        sortieJugeeFavorable: false,
        message:
          "Scores équivalents : veuillez renseigner votre classement des sports favoris pour départager.",
      };
    }
    return {
      activiteRecommandee: vigilanceActive ? null : premierFavori,
      aucuneSortieRecommandee: false,
      departageParFavoris: true,
      departageFavoris: premierFavori,
      sortieJugeeFavorable: !vigilanceActive,
      message: vigilanceActive
        ? `Équivalence départagée selon vos sports favoris (${premierFavori}) sous vigilance officielle majeure.`
        : `Scores équivalents : départage selon vos sports favoris (${premierFavori}).`,
    };
  }

  if (vigilanceActive) {
    return {
      activiteRecommandee: null,
      aucuneSortieRecommandee: false,
      departageParFavoris: false,
      departageFavoris: null,
      sortieJugeeFavorable: false,
      message:
        "Vigilance officielle majeure active sur le secteur : prudence requise.",
    };
  }

  const gagnant = trail.score >= peche.score ? ACTIVITE_TRAIL : ACTIVITE_PECHE;
  return {
    activiteRecommandee: gagnant,
    aucuneSortieRecommandee: false,
    departageParFavoris: false,
    departageFavoris: null,
    sortieJugeeFavorable: true,
    message: null,
  };
}

/**
 * Calcule le résultat comparatif trail / pêche pour le jour même
 * (`SPEC-COMP-01`..`03`, `R-12`, `R-19`, `R-07`).
 *
 * @param entree - Entree.
 * @returns Valeur de type `ResultatComparateurDomaine`.
 */
export function comparerActivites(
  entree: EntreeComparateur,
): ResultatComparateurDomaine {
  const jour = resoudreJourComparateur(entree);
  const creneau = resoudreCreneauComparateur(entree, jour);
  const vigilances = resoudreVigilancesComparateur(entree, jour);
  const alertePrioritaire = resoudreAlerteComparateur(entree, jour);
  const vigilanceActive = alertePrioritaire !== null;
  const indisponibilites = trierIndisponibilitesComparateur(
    entree.indisponibilites,
  );

  const sentiers = entree.sentiers ?? [];
  const spots = entree.spots ?? [];
  const criteresRetiresGlobaux = entree.criteresRetiresSansSource ?? [];

  if (sentiers.length === 0 || spots.length === 0) {
    const motif =
      "Absence de données comparables : aucun sentier du panel pilote ou aucun spot de pêche disponible à proximité.";
    return Object.freeze({
      jour,
      creneau,
      trail: creerEvaluationNonEvaluable({ activite: ACTIVITE_TRAIL, motif }),
      peche: creerEvaluationNonEvaluable({
        activite: ACTIVITE_PECHE,
        motif,
        criteresRetires: criteresRetiresGlobaux,
      }),
      activiteRecommandee: null,
      aucuneSortieRecommandee: false,
      departageParFavoris: false,
      departageFavoris: null,
      sortieJugeeFavorable: false,
      alertePrioritaire,
      vigilances,
      indisponibilites,
      criteresRetiresSansSource: Object.freeze([...criteresRetiresGlobaux]),
      message: motif,
    });
  }

  const seuilEquivalence = resoudreSeuil(
    entree.seuilEquivalence,
    entree.parametres?.seuilEquivalence,
    SEUIL_EQUIVALENCE_DEFAUT,
  );
  const seuilFavorablePeche = resoudreSeuil(
    entree.seuilFavorablePeche,
    entree.parametres?.seuilFavorablePeche,
    SEUIL_FAVORABLE_PECHE_DEFAUT,
  );

  const trail = evaluerActiviteTrail(sentiers, vigilanceActive);
  const peche = evaluerActivitePeche({
    spots,
    criteresRetiresGlobaux,
    seuilFavorablePeche,
    vigilanceActive,
  });

  const decision = deciderComparaison({
    trail,
    peche,
    seuilEquivalence,
    premierFavori: resoudrePremierFavori(entree.sportsFavoris),
    vigilanceActive,
  });

  return Object.freeze({
    jour,
    creneau,
    trail,
    peche,
    activiteRecommandee: decision.activiteRecommandee,
    aucuneSortieRecommandee: decision.aucuneSortieRecommandee,
    departageParFavoris: decision.departageParFavoris,
    departageFavoris: decision.departageFavoris,
    sortieJugeeFavorable: decision.sortieJugeeFavorable,
    alertePrioritaire,
    vigilances,
    indisponibilites,
    criteresRetiresSansSource: peche.criteresRetires,
    message: decision.message,
  });
}
