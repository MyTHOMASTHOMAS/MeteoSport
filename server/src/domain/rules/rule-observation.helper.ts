/**
 * @pendingAudit Découpe de `rule-evaluator.engine.ts` (lecture d'observations
 * et comparaison) pour tenir le plafond SPEC-ARCH-07.
 *
 * Helpers purs de lecture de mesures, fraîcheur et comparaison de seuils.
 *
 * @packageDocumentation
 */
import type {
  ConditionRegle,
  ContexteEvaluationRegles,
  ObservationsRegle,
  OperateurComparaisonRegle,
} from "./rule-table.types.js";

/**
 * Convertit une date injectée en epoch ms ; `undefined` si absente/invalide.
 *
 * @param valeur - Date ou chaîne ISO.
 * @returns Epoch ms ou `undefined`.
 */
export function epochDe(
  valeur: Date | string | null | undefined,
): number | undefined {
  if (valeur === null || valeur === undefined) {
    return undefined;
  }
  if (valeur instanceof Date) {
    const t = valeur.getTime();
    return Number.isFinite(t) ? t : undefined;
  }
  const t = new Date(valeur).getTime();
  return Number.isFinite(t) ? t : undefined;
}

/**
 * Résout le dictionnaire d'observations utile pour une zone.
 *
 * @param observations - Observations brutes.
 * @param zoneId - Zone ciblée éventuelle.
 * @returns Un dictionnaire plat de mesures.
 */
export function observationsPourZone(
  observations: ObservationsRegle | undefined,
  zoneId: string | undefined,
): ObservationsRegle {
  if (observations === undefined) {
    return Object.freeze({});
  }
  if (zoneId !== undefined) {
    const parZone = observations[zoneId];
    if (
      parZone !== null &&
      typeof parZone === "object" &&
      !Array.isArray(parZone)
    ) {
      return parZone as ObservationsRegle;
    }
  }
  return observations;
}

/**
 * Lit une mesure numérique nommée dans les observations.
 *
 * @param observations - Dictionnaire plat.
 * @param donnee - Nom de la donnée.
 * @returns La valeur ou `undefined` si absente.
 */
export function lireMesure(
  observations: ObservationsRegle,
  donnee: string,
): number | undefined {
  const brut = observations[donnee];
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut;
  }
  return undefined;
}

/**
 * Lit la date de mise à jour associée à une donnée (si fournie).
 *
 * @param observations - Dictionnaire plat.
 * @param donnee - Nom de la donnée.
 * @returns Epoch ms ou `undefined`.
 */
export function lireDateMesure(
  observations: ObservationsRegle,
  donnee: string,
): number | undefined {
  const initiale = donnee[0]?.toUpperCase() ?? "";
  const reste = donnee.slice(1);
  const cles = [
    `dateMiseAJour${initiale}${reste}`,
    `date${initiale}${reste}`,
    "dateMiseAJour",
    "date",
  ];
  for (const cle of cles) {
    const brut = observations[cle];
    if (typeof brut === "string" || brut instanceof Date) {
      const epoch = epochDe(brut);
      if (epoch !== undefined) {
        return epoch;
      }
    }
  }
  return undefined;
}

/**
 * Applique un opérateur de comparaison.
 *
 * @param valeur - Valeur observée.
 * @param operateur - Opérateur.
 * @param seuil - Seuil.
 * @returns `true` si la condition est remplie.
 */
export function comparerSeuil(
  valeur: number,
  operateur: OperateurComparaisonRegle,
  seuil: number,
): boolean {
  if (operateur === ">=") return valeur >= seuil;
  if (operateur === ">") return valeur > seuil;
  if (operateur === "<=") return valeur <= seuil;
  if (operateur === "<") return valeur < seuil;
  return valeur === seuil;
}

/**
 * Zone effective d'une condition dans un contexte.
 *
 * @param condition - Condition.
 * @param contexte - Contexte.
 * @returns L'identifiant de zone ou `undefined`.
 */
export function zoneEffective(
  condition: Readonly<ConditionRegle>,
  contexte: Readonly<ContexteEvaluationRegles>,
): string | undefined {
  return condition.zoneId ?? contexte.zoneId ?? contexte.rattachementZone;
}

/**
 * Indique si l'heure de passage est estimable pour une agrégation horaire.
 *
 * @param condition - Condition.
 * @param contexte - Contexte.
 * @returns `true` si l'évaluation horaire est possible.
 */
export function heureEstimablePour(
  condition: Readonly<ConditionRegle>,
  contexte: Readonly<ContexteEvaluationRegles>,
): boolean {
  if (condition.agregation !== "valeur_a_heure_passage") {
    return true;
  }
  if (contexte.heurePassageEstimable === false) {
    return false;
  }
  return contexte.heurePassage !== null;
}

/**
 * Indique si la donnée est périmée au regard de l'instant injecté.
 *
 * @param dateMesure - Epoch de la mesure.
 * @param contexte - Contexte (instant + âges max).
 * @param donnee - Nom de la donnée (choix de l'âge max).
 * @returns `true` si périmée.
 */
export function estDonneePerimee(
  dateMesure: number | undefined,
  contexte: Readonly<ContexteEvaluationRegles>,
  donnee: string,
): boolean {
  const instant = epochDe(contexte.instant);
  if (dateMesure === undefined || instant === undefined) {
    return false;
  }
  const estPluie =
    donnee.toLowerCase().includes("pluie") ||
    donnee.toLowerCase().includes("cumul");
  const ageMaxH = estPluie
    ? (contexte.ageMaxPluieHeures ?? contexte.ageMaxPrevisionsHeures)
    : contexte.ageMaxPrevisionsHeures;
  if (ageMaxH === undefined) {
    return false;
  }
  return instant - dateMesure > ageMaxH * 3_600_000;
}

/**
 * Indique si le critère est actif en service (`REQ-023`).
 *
 * @param condition - Critère à tester.
 * @returns `true` s'il doit être évalué.
 */
export function estActifEnService(
  condition: Readonly<ConditionRegle>,
): boolean {
  if (condition.statutValidationRecette === "non_valide") {
    return false;
  }
  if (condition.statutValidationRecette === "valide") {
    return true;
  }
  if (condition.valideALaRecette === false) {
    return false;
  }
  if (condition.valideALaRecette === true) {
    return true;
  }
  return condition.donnee !== undefined && condition.operateur !== undefined;
}
