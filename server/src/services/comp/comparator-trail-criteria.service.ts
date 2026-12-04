/**
 * @pendingAudit Sous-module extrait de `comparator-trail-candidates.helper.ts`
 * pour respecter `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10, profondeur <= 3) :
 * distance minimale d'un sentier et évaluation de ses critères de sécurité.
 *
 * @packageDocumentation
 */
import type {
  CritereSecuriteStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";
import type { PrevisionHoraireStockee } from "../../types/weather-repository.types.js";
import { calculerDistanceKm } from "../peche/fishing-geo.service.js";

/**
 * Calcule la distance minimale (km) entre un point de départ et un sentier.
 *
 * @param depart - Depart.
 * @param sentier - Sentier.
 * @returns Valeur de type `number`.
 */
export function distanceMinSentierKm(
  depart: Readonly<{ readonly latitude: number; readonly longitude: number }>,
  sentier: SentierStocke,
): number {
  let minKm = Number.POSITIVE_INFINITY;
  for (const pt of sentier.trace.coordinates) {
    const d = calculerDistanceKm(depart, { latitude: pt[1], longitude: pt[0] });
    if (d < minKm) {
      minKm = d;
    }
  }
  return Number.isFinite(minKm) ? minKm : 0;
}

function comparerCondition(
  valeur: number,
  operateur: string,
  seuil: number,
): boolean {
  switch (operateur) {
    case ">":
      return valeur > seuil;
    case ">=":
      return valeur >= seuil;
    case "<":
      return valeur < seuil;
    case "<=":
      return valeur <= seuil;
    default:
      return false;
  }
}

/**
 * Évalue un critère de sécurité sur les mesures météo/pluie du sentier.
 *
 * @complexityExemption Correspondance multi-paramètres météo/pluie et opérateur de seuil
 * @param critere - Critere.
 * @param mesures - Mesures.
 * @returns Valeur de type `boolean`.
 */
export function evaluerCritereSecuriteTrail(
  critere: CritereSecuriteStocke,
  mesures: Readonly<{
    readonly cumulPluiesMm: number | null;
    readonly ventKmh: number | null;
    readonly pluieMm: number | null;
    readonly temperatureC: number | null;
  }>,
): boolean {
  if (
    !critere.isValideRecette ||
    typeof critere.condition !== "object" ||
    critere.condition === null
  ) {
    return false;
  }
  const cond = critere.condition as {
    readonly donnee?: unknown;
    readonly operateur?: unknown;
    readonly seuil?: unknown;
  };
  if (typeof cond.operateur !== "string" || typeof cond.seuil !== "number") {
    return false;
  }
  const donnee = typeof cond.donnee === "string" ? cond.donnee : "";
  if (donnee === "cumulPluiesMm" && mesures.cumulPluiesMm !== null) {
    return comparerCondition(mesures.cumulPluiesMm, cond.operateur, cond.seuil);
  }
  if ((donnee === "ventKmh" || donnee === "vent") && mesures.ventKmh !== null) {
    return comparerCondition(mesures.ventKmh, cond.operateur, cond.seuil);
  }
  if (
    (donnee === "pluieMm" || donnee === "pluie") &&
    mesures.pluieMm !== null
  ) {
    return comparerCondition(mesures.pluieMm, cond.operateur, cond.seuil);
  }
  if (
    (donnee === "temperatureC" || donnee === "temperature") &&
    mesures.temperatureC !== null
  ) {
    return comparerCondition(mesures.temperatureC, cond.operateur, cond.seuil);
  }
  return false;
}

/**
 * Extrait la valeur maximale d'une série de prévisions horaires.
 *
 * @param lignes - Lignes.
 * @param lecteur - Lecteur.
 * @returns Valeur de type `number | null`.
 */
export function maxValeurPrevisionTrail(
  lignes: readonly PrevisionHoraireStockee[],
  lecteur: (p: PrevisionHoraireStockee) => number | null,
): number | null {
  let max: number | null = null;
  for (const l of lignes) {
    const v = lecteur(l);
    if (typeof v === "number" && Number.isFinite(v)) {
      max = max === null ? v : Math.max(max, v);
    }
  }
  return max;
}
