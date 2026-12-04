/**
 * [SRV-DOM-006] Évaluateur commun de règles à trois issues
 * (`declenchee` | `non_declenchee` | `non_evaluable`) — `SPEC-CALC-06`,
 * `SPEC-REF-05`, `R-07`, `ADR-008`.
 *
 * « Donnée manquante » est une valeur générique renseignée par l'appelant
 * (tronçon sans zone, prévision absente, etc.), jamais inventée ici.
 *
 * @packageDocumentation
 */
import {
  ISSUE_REGLE_NON_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
} from "@meteosport/shared/constants/verdict.constants.js";
import {
  comparerChaines,
  trierParIdentifiant,
} from "../../utils/stable-order.utils.js";

import {
  baseIssue,
  conclureParCreneaux,
  conclureParSeuil,
  creerIssue,
  estZoneAbsenteDuDecoupage,
  idCondition,
} from "./rule-issue.helper.js";
import {
  estActifEnService,
  heureEstimablePour,
  lireCreneauxPassage,
  lireDateMesure,
  lireMesure,
  observationsPourZone,
} from "./rule-observation.helper.js";
import type {
  ConditionRegle,
  ContexteEvaluationRegles,
  EntreeEvaluationRegles,
  IssueRegle,
  ResultatEvaluationRegles,
} from "./rule-table.types.js";

/** Motifs internes de non-évaluabilité. */
const MOTIF_INACTIF = "critere_non_valide_recette";
const MOTIF_DONNEE_MANQUANTE = "donnee_manquante";
const MOTIF_HEURE_NON_ESTIMABLE = "heure_passage_non_estimable";
const MOTIF_ZONE_ABSENTE = "zone_absente_decoupage";
const MOTIF_PREVISION_ABSENTE = "prevision_absente";
const MOTIF_CONDITION_INCOMPLETE = "condition_incomplete";

/**
 * Évalue une condition active et renvoie son issue.
 *
 * @param condition - Condition active.
 * @param id - Identifiant stable.
 * @param contexte - Contexte d'évaluation.
 * @returns L'issue.
 */
function evaluerConditionActive(
  condition: Readonly<ConditionRegle>,
  id: string,
  contexte: Readonly<ContexteEvaluationRegles>,
): IssueRegle {
  const base = baseIssue(id, condition, contexte, true);
  const zoneId = base.zoneId;
  const donnee = condition.donnee;
  const operateur = condition.operateur;
  const seuil = condition.seuil;

  // R-07 : zone absente du découpage prioritaire sur les autres motifs.
  if (estZoneAbsenteDuDecoupage(zoneId, contexte)) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_ZONE_ABSENTE,
      seuil,
    });
  }
  if (
    donnee === undefined ||
    operateur === undefined ||
    typeof seuil !== "number"
  ) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_CONDITION_INCOMPLETE,
    });
  }
  if (contexte.previsionAbsente === true) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_PREVISION_ABSENTE,
      seuil,
    });
  }
  if (!heureEstimablePour(condition, contexte)) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      // Le motif reste « heure non estimable » ; la cause du passage (ex.
      // tronçon sans altitude) est jointe, jamais substituée.
      motif:
        contexte.motifHeureNonEstimable === undefined
          ? MOTIF_HEURE_NON_ESTIMABLE
          : `${MOTIF_HEURE_NON_ESTIMABLE} (${contexte.motifHeureNonEstimable})`,
      seuil,
    });
  }

  const observations = observationsPourZone(contexte.observations, zoneId);
  const valeur = lireMesure(observations, donnee);
  if (
    valeur === undefined &&
    condition.agregation === "valeur_a_heure_passage"
  ) {
    const lecture = lireCreneauxPassage(observations, donnee, contexte);
    if (lecture !== undefined) {
      return conclureParCreneaux(base, condition, lecture, contexte);
    }
  }
  if (valeur === undefined) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_DONNEE_MANQUANTE,
      seuil,
    });
  }
  return conclureParSeuil({
    base,
    valeur,
    operateur,
    seuil,
    dateMesure: lireDateMesure(observations, donnee),
    contexte,
    donnee,
  });
}

/**
 * Collecte les conditions à évaluer depuis l'entrée.
 *
 * @param entree - Entrée d'évaluation.
 * @returns La liste des conditions.
 */
function collecterConditions(
  entree: Readonly<EntreeEvaluationRegles>,
): readonly ConditionRegle[] {
  if (entree.criteres !== undefined) return entree.criteres;
  if (entree.lignes !== undefined) return entree.lignes;
  if (entree.table !== undefined) return entree.table.lignes;
  return Object.freeze([]);
}

/**
 * Évalue un ensemble de critères / lignes de table.
 *
 * Chaque ligne active donne `declenchee`, `non_declenchee` ou
 * `non_evaluable`. Un critère non validé à la recette est ignoré
 * (`active: false`) et n'apparaît pas dans `criteresActifs`.
 *
 * @param entree - Critères / table et contexte d'observation.
 * @returns Les issues et la liste des critères actifs.
 */
export function evaluerRegles(
  entree: Readonly<EntreeEvaluationRegles>,
): ResultatEvaluationRegles {
  const contexte = entree.contexte;
  // R-06 / REQ-023 : hors panel pilote, les règles propres au sentier ne sont
  // ni évaluées ni tracées (seule une fermeture peut désactiver le sentier).
  const horsPanel =
    contexte.dansPanelPilote === false || contexte.estPanelPilote === false;
  const conditions = horsPanel ? [] : collecterConditions(entree);
  const issuesBrutes: IssueRegle[] = [];
  const actifs: string[] = [];

  for (let i = 0; i < conditions.length; i += 1) {
    const condition = conditions[i];
    if (condition === undefined) {
      continue;
    }
    const id = idCondition(condition, i);
    if (!estActifEnService(condition)) {
      issuesBrutes.push(
        creerIssue(
          baseIssue(id, condition, contexte, false),
          ISSUE_REGLE_NON_DECLENCHEE,
          { motif: MOTIF_INACTIF, seuil: condition.seuil },
        ),
      );
      continue;
    }
    actifs.push(id);
    issuesBrutes.push(evaluerConditionActive(condition, id, contexte));
  }

  const issues = trierParIdentifiant(issuesBrutes);
  const criteresActifs = Object.freeze(
    [...actifs].sort((a, b) => comparerChaines(a, b)),
  );
  return Object.freeze({
    issues,
    criteresActifs,
    reglesActives: criteresActifs,
  });
}
