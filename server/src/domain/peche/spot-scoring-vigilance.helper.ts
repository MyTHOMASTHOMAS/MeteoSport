/**
 * @pendingAudit Découpe de `spot-scoring.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`, `ADR-012`) : évaluation de la
 * vigilance officielle `R-19` sur la zone d'un spot.
 *
 * @packageDocumentation
 */

import type {
  EvaluationVigilanceSpot,
  SpotPecheEntree,
} from "./spot-scoring.types.js";

/**
 * Évalue la vigilance officielle `R-19` sur la zone d'un spot sans jamais
 * inventer de statut « sans vigilance » lorsque la source est indisponible.
 *
 * @param spot - Spot candidat avec sa zone météo et son état de vigilance.
 * @returns Statut d'alerte prioritaire `R-19` ou signalement d'indisponibilité.
 */
export function evaluerVigilanceSpot(
  spot: Readonly<SpotPecheEntree>,
): EvaluationVigilanceSpot {
  const zoneLabel = spot.zoneMeteo?.trim() || "zone du spot";
  const vig = spot.vigilance;
  if (vig === null || vig === undefined) {
    return Object.freeze({
      alertePrioritaireR19: false,
      alertePrioritaire: null,
      vigilanceConfirmeeAbsente: false,
      sansVigilance: false,
      dateMiseAJourVigilance: null,
      signalementVigilance: null,
    });
  }
  const sourceKo =
    vig.sourceDisponible === false ||
    vig.etat === "indisponible" ||
    vig.etat === "perimee";
  if (sourceKo) {
    return Object.freeze({
      alertePrioritaireR19: false,
      alertePrioritaire: null,
      vigilanceConfirmeeAbsente: false,
      sansVigilance: false,
      dateMiseAJourVigilance: vig.dateMiseAJour ?? null,
      signalementVigilance: `Vigilances officielles indisponibles ou périmées sur ${zoneLabel} (SPEC-METEO-06 cas limite 5) : absence de vigilance non confirmée.`,
    });
  }
  if (vig.majeure === true) {
    const niveau = vig.niveau ?? "majeure";
    return Object.freeze({
      alertePrioritaireR19: true,
      alertePrioritaire: Object.freeze({
        code: "R-19" as const,
        niveau,
        message: `Alerte prioritaire R-19 : vigilance officielle majeure (${niveau}) sur ${zoneLabel}, aucune sortie jugée favorable.`,
        dateMiseAJour: vig.dateMiseAJour ?? null,
      }),
      vigilanceConfirmeeAbsente: false,
      sansVigilance: false,
      dateMiseAJourVigilance: vig.dateMiseAJour ?? null,
      signalementVigilance: null,
    });
  }
  return Object.freeze({
    alertePrioritaireR19: false,
    alertePrioritaire: null,
    vigilanceConfirmeeAbsente: false,
    sansVigilance: false,
    dateMiseAJourVigilance: vig.dateMiseAJour ?? null,
    signalementVigilance: null,
  });
}
