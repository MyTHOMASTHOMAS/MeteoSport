/**
 * @pendingAudit Sous-module des services trail (`SRV-SVC-027..029`), séparé
 * pour respecter `SPEC-ARCH-07` : critères de sécurité d'un sentier évalués
 * sur un cumul de pluie (`SPEC-REF-05`, `R-06`, `R-10`), à côté des critères
 * évalués à l'heure de passage.
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import { formaterIsoReunion } from "../../domain/calc/index.js";
import { calculerCumulPluies } from "../../domain/meteo/index.js";
import type { IssueCritereEntree } from "../../domain/trail/index.js";
import type { CritereSecuriteStocke } from "../../types/referential-repository.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";

/** Durée d'une heure (ms). */
const MS_PAR_HEURE = 3_600_000;

/**
 * Cumul de pluie des dernières heures d'une zone (`SPEC-METEO-08`) ; `null`
 * sans zone, sans relevé ou si le cumul est indisponible.
 *
 * @param depotMeteo - Dépôt météo.
 * @param zoneId - Zone lue.
 * @param maintenant - Instant de la demande.
 * @param fenetreHeures - Période du cumul.
 * @returns Le cumul en mm, ou `null`.
 */
async function lireCumulZone(
  depotMeteo: Pick<DepotMeteo, "lireHistoriquePluies">,
  zoneId: string | null,
  maintenant: Date,
  fenetreHeures: number,
): Promise<number | null> {
  if (zoneId === null) {
    return null;
  }
  const lignes = await depotMeteo.lireHistoriquePluies(zoneId, {
    depuis: new Date(maintenant.getTime() - fenetreHeures * MS_PAR_HEURE),
    jusqua: maintenant,
  });
  if (lignes.length === 0) {
    return null;
  }
  const res = calculerCumulPluies({
    zoneId,
    instantIso: formaterIsoReunion(maintenant),
    dureeHeures: fenetreHeures,
    ageMaxHeures: fenetreHeures,
    fuseau: FUSEAU_REUNION,
    historiques: { [zoneId]: lignes },
  });
  return res.disponible ? res.cumulMm : null;
}

/** Opérateurs de comparaison d'un critère. */
export const COMPARATEURS_SEUIL: Readonly<
  Record<string, (v: number, s: number) => boolean>
> = Object.freeze({
  ">": (v, s) => v > s,
  ">=": (v, s) => v >= s,
  "<": (v, s) => v < s,
  "<=": (v, s) => v <= s,
  "==": (v, s) => v === s,
  "===": (v, s) => v === s,
});

/**
 * Période d'un critère de cumul de pluie, en heures (`periodeHeures`,
 * `periode.dureeHeures` ou donnée `cumul<N>h`) ; `null` pour un critère
 * évalué à l'heure de passage.
 *
 * @param cond - Condition du critère.
 * @returns La période, ou `null`.
 */
export function periodeCumulCritere(
  cond: Readonly<Record<string, unknown>>,
): number | null {
  const periode = cond["periode"] as { dureeHeures?: unknown } | undefined;
  const brut = cond["periodeHeures"] ?? periode?.dureeHeures;
  if (typeof brut === "number" && brut > 0) {
    return brut;
  }
  const donnee = typeof cond["donnee"] === "string" ? cond["donnee"] : "";
  const motif = /^cumul(\d+)h$/u.exec(donnee);
  return motif ? Number(motif[1]) : null;
}

/**
 * Compare une valeur au seuil d'un critère.
 *
 * @param valeur - Valeur observée.
 * @param cond - Condition du critère (opérateur, seuil).
 * @returns `true` si la condition est remplie, `null` si elle est illisible.
 */
export function conditionRemplie(
  valeur: number,
  cond: Readonly<Record<string, unknown>>,
): boolean | null {
  const operateur =
    typeof cond["operateur"] === "string" ? cond["operateur"] : ">";
  const comparateur = COMPARATEURS_SEUIL[operateur];
  const seuil = cond["seuil"];
  return comparateur && typeof seuil === "number"
    ? comparateur(valeur, seuil)
    : null;
}

/**
 * Nom de la règle porté par la condition (`nom` ou `libelle`).
 *
 * @param cond - Condition du critère.
 * @returns Le nom, ou `undefined`.
 */
function nomRegle(cond: Readonly<Record<string, unknown>>): string | undefined {
  const nom = cond["nom"] ?? cond["libelle"];
  return typeof nom === "string" ? nom : undefined;
}

/** Critère de cumul validé : condition lisible et période. */
interface CritereCumul {
  readonly critere: CritereSecuriteStocke;
  readonly cond: Readonly<Record<string, unknown>>;
  readonly periodeHeures: number;
}

/**
 * Retient les critères validés à la recette qui portent sur un cumul.
 *
 * @param criteres - Critères du sentier.
 * @returns Les critères de cumul.
 */
function criteresCumul(
  criteres: readonly CritereSecuriteStocke[],
): readonly CritereCumul[] {
  const retenus: CritereCumul[] = [];
  for (const critere of criteres) {
    const cond = critere.condition;
    if (!critere.isValideRecette || !cond || typeof cond !== "object") {
      continue;
    }
    const lisible = cond as Readonly<Record<string, unknown>>;
    const periodeHeures = periodeCumulCritere(lisible);
    if (periodeHeures !== null) {
      retenus.push({ critere, cond: lisible, periodeHeures });
    }
  }
  return retenus;
}

/**
 * Évalue les critères de cumul de pluie d'un sentier : cumul des dernières
 * heures de la période, sur la zone du critère (ou, à défaut, celle du
 * sentier). Sans relevé exploitable, la règle est non évaluable ; aucune
 * valeur n'est inventée.
 *
 * @param params - Critères, dépôt météo, zone du sentier, instant et sens.
 * @returns Issues déclenchées ou non évaluables.
 */
export async function evaluerCriteresCumulSentier(params: {
  readonly criteres: readonly CritereSecuriteStocke[];
  readonly depotMeteo: Pick<DepotMeteo, "lireHistoriquePluies">;
  readonly zoneSentier: string | undefined;
  readonly maintenant: Date;
  readonly sens: string;
}): Promise<readonly IssueCritereEntree[]> {
  const issues: IssueCritereEntree[] = [];
  for (const { critere, cond, periodeHeures } of criteresCumul(
    params.criteres,
  )) {
    const cumulMm = await lireCumulZone(
      params.depotMeteo,
      critere.zoneId ?? params.zoneSentier ?? null,
      params.maintenant,
      periodeHeures,
    );
    const remplie = cumulMm === null ? null : conditionRemplie(cumulMm, cond);
    if (remplie === false) {
      continue;
    }
    issues.push({
      critereId: critere.id,
      sensibilite: nomRegle(cond) ?? critere.sensibilite,
      sens: params.sens,
      issue: remplie === null ? "non_evaluable" : "declenchee",
    });
  }
  return issues;
}
