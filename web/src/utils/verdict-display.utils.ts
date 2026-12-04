/**
 * [WEB-UTL-001] Fonctions pures de présentation d'un verdict et de ses mentions
 * (`SPEC-CALC-06`, `ADR-008`). Ne recalcule jamais le verdict.
 *
 * @packageDocumentation
 */
import type { NiveauVerdict } from "@meteosport/shared/constants/verdict.constants.js";
import type { Verdict } from "@meteosport/shared/types/assessment.types.js";

import {
  LABEL_INDICATIF_NON_CALIBRE,
  LABEL_VERDICT_INCOMPLET,
  LABELS_VERDICT,
} from "../constants/labels.constants.js";

/** Ton visuel associé à un verdict. */
export type TonVerdict = "succes" | "danger" | "avertissement";

/** Représentation d'affichage prête à rendre pour un verdict. */
export interface PresentationVerdict {
  /** Libellé principal en français du verdict. */
  readonly libelle: string;
  /** Ton visuel associé. */
  readonly ton: TonVerdict;
  /** Mentions complémentaires (incomplet, indicatif non calibré). */
  readonly mentions: readonly string[];
}

/**
 * Retourne le libellé en français correspondant à un niveau de verdict.
 *
 * @param valeur - Niveau de verdict calculé par l'API.
 * @returns Libellé lisible en français.
 */
export function libelleVerdict(valeur: NiveauVerdict): string {
  return LABELS_VERDICT[valeur];
}

/**
 * Retourne le ton visuel correspondant à un niveau de verdict.
 *
 * @param valeur - Niveau de verdict calculé par l'API.
 * @returns Ton visuel sémantique.
 */
export function tonVerdict(valeur: NiveauVerdict): TonVerdict {
  switch (valeur) {
    case "favorable":
      return "succes";
    case "defavorable":
      return "danger";
    case "a_risque":
      return "avertissement";
  }
}

/**
 * Prépare la présentation d'un verdict calculé par l'API avec ses mentions.
 *
 * @param verdict - Verdict reçu de l'API.
 * @returns Objet figé contenant libellé, ton et mentions à afficher.
 */
export function presenterVerdict(verdict: Verdict): PresentationVerdict {
  const mentions: string[] = [];
  if (verdict.incomplet) {
    mentions.push(verdict.mentionIncomplet ?? LABEL_VERDICT_INCOMPLET);
  }
  if (verdict.indicatifNonCalibre) {
    mentions.push(verdict.mentionIndicatif ?? LABEL_INDICATIF_NON_CALIBRE);
  }
  return Object.freeze({
    libelle: libelleVerdict(verdict.valeur),
    ton: tonVerdict(verdict.valeur),
    mentions: Object.freeze(mentions),
  });
}
