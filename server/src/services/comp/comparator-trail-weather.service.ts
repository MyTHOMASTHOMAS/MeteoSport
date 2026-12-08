/**
 * @pendingAudit Sous-module extrait de `comparator-trail-candidates.service.ts`
 * pour respecter `SPEC-ARCH-07` (`<= 300` lignes, `CC <= 10`) : évaluation des
 * critères de sécurité (`resultat: "a_risque"`) et des seuils d'inconfort
 * météo trail pour le comparateur.
 *
 * @packageDocumentation
 */
import type { CritereSecuriteStocke } from "../../types/referential-repository.types.js";
import { evaluerCritereSecuriteTrail } from "./comparator-trail-criteria.service.js";

const DEFAUT_SEUIL_VENT_KMH = 40;
const SEUIL_PLUIE_INCONFORT_MM = 2.5;
const SEUIL_TEMPERATURE_INCONFORT_C = 27;

/** Mesures météo/pluie agrégées pour l'évaluation d'un sentier comparateur. */
export interface MesuresMeteoTrailComparateur {
  readonly cumulPluiesMm: number | null;
  readonly ventKmh: number | null;
  readonly pluieMm: number | null;
  readonly temperatureC: number | null;
}

/** Résultat d'évaluation des critères et conditions météo d'un sentier. */
export interface EvaluationCriteresTrailComparateur {
  readonly nbDefavorables: number;
  readonly critereARisque: boolean;
}

function normaliserAxeDonnee(critere: CritereSecuriteStocke): string | null {
  if (typeof critere.condition !== "object" || critere.condition === null) {
    return null;
  }
  const donnee = (critere.condition as { readonly donnee?: unknown }).donnee;
  if (donnee === "ventKmh" || donnee === "vent") {
    return "vent";
  }
  if (donnee === "pluieMm" || donnee === "pluie") {
    return "pluie";
  }
  if (donnee === "temperatureC" || donnee === "temperature") {
    return "temperature";
  }
  return typeof donnee === "string" ? donnee : null;
}

function estCritereARisque(critere: CritereSecuriteStocke): boolean {
  if (typeof critere.condition !== "object" || critere.condition === null) {
    return false;
  }
  return (
    (critere.condition as { readonly resultat?: unknown }).resultat ===
    "a_risque"
  );
}

function compterInconfortsNonCouverts(
  axesCouvert: ReadonlySet<string>,
  mesures: MesuresMeteoTrailComparateur,
  seuilVentInconfortKmh: number,
): number {
  const regles: ReadonlyArray<{
    readonly axe: string;
    readonly valeur: number | null;
    readonly declenche: (v: number) => boolean;
  }> = [
    {
      axe: "vent",
      valeur: mesures.ventKmh,
      declenche: (v) => v > seuilVentInconfortKmh,
    },
    {
      axe: "pluie",
      valeur: mesures.pluieMm,
      declenche: (v) => v >= SEUIL_PLUIE_INCONFORT_MM,
    },
    {
      axe: "temperature",
      valeur: mesures.temperatureC,
      declenche: (v) => v >= SEUIL_TEMPERATURE_INCONFORT_C,
    },
  ];
  let ajout = 0;
  for (const r of regles) {
    if (!axesCouvert.has(r.axe) && r.valeur !== null && r.declenche(r.valeur)) {
      ajout += 1;
    }
  }
  return ajout;
}

/**
 * Compte les critères défavorables et détecte les déclenchements « à risque ».
 *
 * @param criteres - Critères de sécurité propres au sentier.
 * @param mesures - Mesures horaires et cumul de pluie récente.
 * @param seuilVentInconfortKmh - Seuil paramétré de vent défavorable en trail.
 * @returns Le nombre de critères défavorables et l'indicateur « à risque ».
 */
export function evaluerCriteresTrailAvecMeteo(
  criteres: readonly CritereSecuriteStocke[],
  mesures: MesuresMeteoTrailComparateur,
  seuilVentInconfortKmh: number = DEFAUT_SEUIL_VENT_KMH,
): EvaluationCriteresTrailComparateur {
  let nbDefavorables = 0;
  let isCritereARisque = false;
  const axesCouvert = new Set<string>();

  for (const c of criteres) {
    if (!evaluerCritereSecuriteTrail(c, mesures)) {
      continue;
    }
    nbDefavorables += 1;
    isCritereARisque ||= estCritereARisque(c);
    const axe = normaliserAxeDonnee(c);
    if (axe) {
      axesCouvert.add(axe);
    }
  }

  nbDefavorables += compterInconfortsNonCouverts(
    axesCouvert,
    mesures,
    seuilVentInconfortKmh,
  );

  return { nbDefavorables, critereARisque: isCritereARisque };
}
