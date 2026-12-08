/**
 * @pendingAudit Découpe de `rule-evaluator.engine.ts` (construction d'issues
 * et conclusion seuil / fraîcheur) pour tenir le plafond SPEC-ARCH-07.
 *
 * Helpers purs de fabrication d'issues et de décision déclenchée / non
 * déclenchée / non évaluable après lecture de la mesure.
 *
 * @packageDocumentation
 */
import {
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
} from "@meteosport/shared/constants/verdict.constants.js";

import {
  comparerSeuil,
  estDonneePerimee,
  type LectureCreneauxPassage,
  zoneEffective,
} from "./rule-observation.helper.js";
import type {
  CodeIssueEvaluation,
  ConditionRegle,
  ContexteEvaluationRegles,
  IssueRegle,
} from "./rule-table.types.js";

/** Motif : donnée observée périmée. */
export const MOTIF_DONNEE_PERIMEE = "donnee_perimee";

/** Motif : créneau de prévision du passage indisponible. */
const MOTIF_DONNEE_MANQUANTE_CRENEAU = "donnee_manquante";

/**
 * Construit une issue figée.
 *
 * @param base - Champs communs.
 * @param issue - Code d'issue.
 * @param extras - Champs optionnels.
 * @returns L'issue figée.
 */
export function creerIssue(
  base: Readonly<{
    id: string;
    active: boolean;
    ignoree: boolean;
    evaluee: boolean;
    zoneId?: string;
    donnee?: string;
    sensibilite?: string;
    libelle?: string;
  }>,
  issue: CodeIssueEvaluation,
  extras: Readonly<{
    motif?: string;
    valeurObservee?: number;
    seuil?: number;
    dateDonnee?: string;
  }> = {},
): IssueRegle {
  return Object.freeze({
    id: base.id,
    critereId: base.id,
    ligneId: base.id,
    issue,
    resultat: issue,
    statut: issue,
    active: base.active,
    ignoree: base.ignoree,
    evaluee: base.evaluee,
    motif: extras.motif,
    zoneId: base.zoneId,
    donnee: base.donnee,
    valeurObservee: extras.valeurObservee,
    seuil: extras.seuil,
    dateDonnee: extras.dateDonnee,
    sensibilite: base.sensibilite,
    libelle: base.libelle ?? base.sensibilite,
  });
}

/**
 * Identifiant stable d'une condition (id, sinon dérivé).
 *
 * @param condition - Ligne / critère.
 * @param index - Rang dans la liste source.
 * @returns L'identifiant.
 */
export function idCondition(
  condition: Readonly<ConditionRegle>,
  index: number,
): string {
  if (typeof condition.id === "string" && condition.id.length > 0) {
    return condition.id;
  }
  return `${condition.donnee ?? "ligne"}-${index}`;
}

/**
 * Prépare les champs communs d'une issue.
 *
 * @param id - Identifiant.
 * @param condition - Condition.
 * @param contexte - Contexte.
 * @param isActif - Critère actif.
 * @returns La base d'issue.
 */
export function baseIssue(
  id: string,
  condition: Readonly<ConditionRegle>,
  contexte: Readonly<ContexteEvaluationRegles>,
  isActif: boolean,
): {
  readonly id: string;
  readonly active: boolean;
  readonly ignoree: boolean;
  readonly evaluee: boolean;
  readonly zoneId?: string;
  readonly donnee?: string;
  readonly sensibilite?: string;
  readonly libelle?: string;
} {
  return {
    id,
    active: isActif,
    ignoree: !isActif,
    evaluee: isActif,
    zoneId: zoneEffective(condition, contexte),
    donnee: condition.donnee,
    sensibilite: condition.sensibilite,
    libelle: condition.libelle ?? condition.libelleCondition ?? condition.nom,
  };
}

/**
 * Indique si la zone ciblée est absente du découpage actif (`R-07`).
 *
 * @param zoneId - Zone effective éventuelle.
 * @param contexte - Contexte portant `zonesActives`.
 * @returns `true` si la zone est connue absente.
 */
export function estZoneAbsenteDuDecoupage(
  zoneId: string | undefined,
  contexte: Readonly<ContexteEvaluationRegles>,
): boolean {
  return (
    zoneId !== undefined &&
    contexte.zonesActives !== undefined &&
    !contexte.zonesActives.includes(zoneId)
  );
}

/** Entrée de la conclusion seuil / fraîcheur (arité ≤ 4). */
export interface ConclusionSeuil {
  readonly base: Readonly<{
    id: string;
    active: boolean;
    ignoree: boolean;
    evaluee: boolean;
    zoneId?: string;
    donnee?: string;
    sensibilite?: string;
    libelle?: string;
  }>;
  readonly valeur: number;
  readonly operateur: NonNullable<ConditionRegle["operateur"]>;
  readonly seuil: number;
  readonly dateMesure: number | undefined;
  readonly contexte: Readonly<ContexteEvaluationRegles>;
  readonly donnee: string;
}

/**
 * Compare une mesure fraîche au seuil et produit l'issue déclenchée ou non.
 *
 * @param entree - Mesure, seuil, fraîcheur et base d'issue.
 * @returns L'issue figée.
 */
export function conclureParSeuil(
  entree: Readonly<ConclusionSeuil>,
): IssueRegle {
  const { base, valeur, operateur, seuil, dateMesure, contexte, donnee } =
    entree;
  if (estDonneePerimee(dateMesure, contexte, donnee)) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_DONNEE_PERIMEE,
      valeurObservee: valeur,
      seuil,
    });
  }
  const declenchee = comparerSeuil(valeur, operateur, seuil);
  return creerIssue(
    base,
    declenchee ? ISSUE_REGLE_DECLENCHEE : ISSUE_REGLE_NON_DECLENCHEE,
    {
      valeurObservee: valeur,
      seuil,
      dateDonnee:
        dateMesure === undefined
          ? undefined
          : new Date(dateMesure).toISOString(),
    },
  );
}

/**
 * Conclut une condition horaire à partir des créneaux de prévision couvrant
 * le passage : déclenchée si un créneau dépasse le seuil ; sinon non
 * évaluable si un créneau manque (jamais remplacé par 0) ; sinon non
 * déclenchée.
 *
 * @param base - Champs communs de l'issue.
 * @param condition - Condition évaluée.
 * @param lecture - Créneaux lus.
 * @param contexte - Contexte (fraîcheur).
 * @returns L'issue figée.
 */
export function conclureParCreneaux(
  base: ConclusionSeuil["base"],
  condition: Readonly<ConditionRegle>,
  lecture: Readonly<LectureCreneauxPassage>,
  contexte: Readonly<ContexteEvaluationRegles>,
): IssueRegle {
  const operateur = condition.operateur as ConclusionSeuil["operateur"];
  const seuil = condition.seuil as number;
  const donnee = condition.donnee as string;
  const depasse = lecture.valeurs.filter((v) =>
    comparerSeuil(v, operateur, seuil),
  );
  if (depasse.length > 0) {
    return conclureParSeuil({
      base,
      valeur: Math.max(...depasse),
      operateur,
      seuil,
      dateMesure: lecture.dateMesure,
      contexte,
      donnee,
    });
  }
  if (lecture.manquant || lecture.valeurs.length === 0) {
    return creerIssue(base, ISSUE_REGLE_NON_EVALUABLE, {
      motif: MOTIF_DONNEE_MANQUANTE_CRENEAU,
      seuil,
    });
  }
  return conclureParSeuil({
    base,
    valeur: Math.max(...lecture.valeurs),
    operateur,
    seuil,
    dateMesure: lecture.dateMesure,
    contexte,
    donnee,
  });
}
