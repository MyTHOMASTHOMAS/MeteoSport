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
export function presenterVerdict(
  brut: Verdict | NiveauVerdict,
): PresentationVerdict {
  const verdict = normaliserVerdict(brut) ?? VERDICT_INCONNU;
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

const NIVEAUX_CONNUS: readonly string[] = Object.freeze([
  "favorable",
  "defavorable",
  "a_risque",
]);

const VERDICT_INCONNU: Verdict = Object.freeze({
  valeur: "defavorable",
  criteres: [],
  incomplet: false,
  mentionIncomplet: null,
  indicatifNonCalibre: false,
  mentionIndicatif: null,
  alertePrioritaire: null,
});

function estNiveauVerdict(valeur: unknown): valeur is NiveauVerdict {
  return typeof valeur === "string" && NIVEAUX_CONNUS.includes(valeur);
}

/**
 * Normalise un verdict reçu sous forme complète ou réduite (niveau seul,
 * champs optionnels absents) vers la forme {@link Verdict}.
 *
 * @param brut - Verdict complet, niveau seul ou valeur inconnue.
 * @returns Verdict complet, ou `null` si aucun niveau n'est reconnu.
 */
export function normaliserVerdict(brut: unknown): Verdict | null {
  if (estNiveauVerdict(brut)) {
    return Object.freeze({ ...VERDICT_INCONNU, valeur: brut });
  }
  if (typeof brut !== "object" || brut === null) {
    return null;
  }
  const obj = brut as Readonly<Record<string, unknown>>;
  if (!estNiveauVerdict(obj.valeur)) {
    return null;
  }
  return Object.freeze({
    ...VERDICT_INCONNU,
    ...(obj as Partial<Verdict>),
    valeur: obj.valeur,
    criteres: Array.isArray(obj.criteres)
      ? (obj.criteres as Verdict["criteres"])
      : [],
  });
}
