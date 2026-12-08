/**
 * @pendingAudit Découpe de `verdict.engine.ts` (`SPEC-ARCH-07`) :
 * assemblage du résultat public et critères d'état des sentiers
 * (`SPEC-CALC-06`, `R-02`, `R-08`).
 *
 * @packageDocumentation
 */
import { MENTION_INDICATIF_NON_CALIBRE } from "@meteosport/shared/schemas/assessment.schema.js";
import {
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
  VERDICT_A_RISQUE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

import type {
  AlertePrioritaireVerdict,
  CritereVerdict,
  ResultatVerdict,
} from "./calculation-engines.types.js";
import type {
  EtatSentierVerdict,
  PassageVerdict,
} from "./verdict-context.helper.js";

/**
 * Critères issus de l'état des sentiers (fermeture / indisponible).
 *
 * @param etats - États injectés.
 * @returns Critères (sans auteur / motif R-08).
 */
export function criteresEtatsSentiers(
  etats: readonly EtatSentierVerdict[],
): CritereVerdict[] {
  const criteres: CritereVerdict[] = [];
  for (const etat of etats) {
    const code = String(etat.etat ?? "").toLowerCase();
    if (code === "ferme" || code === "fermé") {
      const forcage = etat.forcage;
      criteres.push({
        libelle: `fermeture ${etat.sentier}`,
        sentier: etat.sentier,
        niveau: VERDICT_A_RISQUE,
        issue: ISSUE_REGLE_DECLENCHEE,
        statut: ISSUE_REGLE_DECLENCHEE,
        estForcageAdmin: forcage?.estForcageAdmin === true,
        dateForcage:
          typeof forcage?.dateForcage === "string"
            ? forcage.dateForcage
            : undefined,
      });
      continue;
    }
    if (code === "indisponible" || code === "inconnu") {
      criteres.push({
        libelle: `état / statut d'ouverture ${etat.sentier}`,
        sentier: etat.sentier,
        issue: ISSUE_REGLE_NON_EVALUABLE,
        statut: ISSUE_REGLE_NON_EVALUABLE,
      });
    }
  }
  return criteres;
}

/** Entrée d'assemblage du résultat verdict (arité ≤ 4). */
export interface EntreeAssemblageVerdict {
  readonly verdict: NiveauVerdict;
  readonly criteres: readonly CritereVerdict[];
  readonly verdictIncomplet: boolean;
  readonly etats: readonly EtatSentierVerdict[];
  readonly passages: readonly PassageVerdict[];
  readonly alertes: readonly AlertePrioritaireVerdict[];
  readonly messages: readonly string[];
}

/**
 * Assemble le résultat public de `calculerVerdict`.
 *
 * @param entree - Verdict agrégé, critères, états et alertes.
 * @returns Résultat exposé (trace incluse).
 */
export function assemblerResultatVerdict(
  entree: Readonly<EntreeAssemblageVerdict>,
): ResultatVerdict {
  const {
    verdict,
    criteres,
    verdictIncomplet,
    etats,
    passages,
    alertes,
    messages,
  } = entree;
  const nonPilotes = etats.filter((e) => e.estPilote === false);
  const pilotes = etats.filter((e) => e.estPilote === true);
  const mentionIndicatif =
    nonPilotes.length > 0 ? MENTION_INDICATIF_NON_CALIBRE : null;
  const messagesFinaux = [...messages];
  if (verdictIncomplet) messagesFinaux.push("verdict incomplet");

  const heuresPassage = passages.map((p) => ({
    identifiant: p.identifiant,
    troncon: p.troncon ?? p.identifiant,
    zone: p.zone,
    heurePassage: typeof p.heurePassage === "string" ? p.heurePassage : null,
  }));
  const cumuls: Record<string, number> = {};
  for (const c of criteres) {
    if (typeof c.cumulRetenuMm === "number" && typeof c.zone === "string") {
      cumuls[c.zone] = c.cumulRetenuMm;
    }
  }
  const mentions = mentionIndicatif !== null ? [mentionIndicatif] : [];

  return {
    verdict,
    valeur: verdict,
    niveau: verdict,
    verdictGlobal: verdict,
    criteres,
    criteresDeclenches: criteres,
    criteresEnCause: criteres,
    criteresNonEvaluables: criteres.filter(
      (c) => c.issue === ISSUE_REGLE_NON_EVALUABLE,
    ),
    problemes: criteres,
    verdictIncomplet,
    incomplet: verdictIncomplet,
    mentionVerdictIncomplet: verdictIncomplet,
    mentionIndicatif,
    mentionSentierNonCalibre: mentionIndicatif,
    indicatifSentierNonCalibre: mentionIndicatif,
    mentions,
    mentionsParSentier: nonPilotes.map((e) => ({
      sentier: e.sentier,
      mention: MENTION_INDICATIF_NON_CALIBRE,
    })),
    sentiersNonCalibres: nonPilotes.map((e) => e.sentier),
    estMixteNonCalibre: nonPilotes.length > 0 && pilotes.length > 0,
    alertes,
    alertesPrioritaires: alertes,
    alertePrioritaire: alertes[0] ?? null,
    messages: messagesFinaux,
    avertissements: messagesFinaux,
    heuresPassage,
    passages: heuresPassage,
    troncons: heuresPassage,
    trace: {
      verdict,
      criteres,
      criteresDeclenches: criteres,
      verdictIncomplet,
      mentionIndicatif,
      mentions,
      alertes,
      cumulsPluieRecente: cumuls,
      heuresPassage,
      passages: heuresPassage,
    },
  };
}
