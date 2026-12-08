/** @fileExemption Sous-module d'évaluation des critères de verdict déjà découpé depuis verdict.engine.ts (TSDoc complet).
 * @pendingAudit Découpe de `verdict.engine.ts` (`SPEC-ARCH-07`) :
 * évaluation des lignes horaires / pluie récente et construction des
 * critères déclenchés ou non évaluables (`SPEC-CALC-06`, `R-07`).
 *
 * @packageDocumentation
 */
import {
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
} from "@meteosport/shared/constants/verdict.constants.js";

import type { CritereVerdict } from "./calculation-engines.types.js";
import { comparerSeuil } from "./equipment-motif.helper.js";
import {
  cumulPluieRecenteZone,
  normaliserNiveauLigne,
  type LigneVerdict,
  type PassageVerdict,
} from "./verdict-context.helper.js";
import type { ContexteCalcul } from "./calculation-context.types.js";

/**
 * Lit la valeur horaire d'une donnée sur un passage.
 *
 * @param donnee - Nom technique.
 * @param passage - Passage.
 * @returns Nombre, ou `null`.
 */
export function lireValeurHoraire(
  donnee: string,
  passage: Readonly<PassageVerdict>,
): number | null {
  const cle = donnee.toLowerCase();
  if (cle === "pluie" || cle === "pluiemm" || cle === "pluiemmh") {
    return nombreOuNull(passage.pluieMmh);
  }
  if (cle === "temperature") return nombreOuNull(passage.temperatureC);
  if (cle === "ventrafales" || cle === "vent") {
    return nombreOuNull(passage.ventRafalesKmh);
  }
  if (cle === "pluierecente") {
    return nombreOuNull(passage.pluieRecente48hMm);
  }
  return null;
}

/**
 * Vérifie si un objet état de prévision indique une donnée périmée ou absente.
 *
 * @param objet - Objet état de prévision.
 * @returns `true` si non exploitable.
 */
function isObjetPrevisionIndisponible(
  objet: Readonly<Record<string, unknown>>,
): boolean {
  if (objet.fraiche === false) return true;
  const etat = typeof objet.etat === "string" ? objet.etat.toLowerCase() : "";
  return etat === "perimee" || etat === "périmée" || etat === "indisponible";
}

/**
 * Indique si la prévision du passage est absente / périmée.
 *
 * @param passage - Passage.
 * @param sourcesPrevisions - Index optionnel par zone.
 * @returns `true` si non évaluable.
 */
export function isPrevisionPassageAbsente(
  passage: Readonly<PassageVerdict>,
  sourcesPrevisions: Readonly<Record<string, unknown>> | undefined,
): boolean {
  const prev = passage.prevision;
  if (prev === null) return true;
  if (prev && isObjetPrevisionIndisponible(prev)) {
    return true;
  }
  const zone = String(passage.zone ?? "");
  if (!sourcesPrevisions || !(zone in sourcesPrevisions)) {
    return false;
  }
  const source = sourcesPrevisions[zone];
  if (source === null || source === undefined) return true;
  return (
    typeof source === "object" &&
    isObjetPrevisionIndisponible(source as Record<string, unknown>)
  );
}

/**
 * Construit le socle commun d'un critère horaire pour un passage.
 *
 * @param ligne - Ligne de grille.
 * @param donnee - Nom de la donnée.
 * @param passage - Passage.
 * @param isReglePropre - Indique une règle propre au sentier.
 * @returns Critère de base.
 */
function creerBaseCritereHoraire(
  ligne: Readonly<LigneVerdict>,
  donnee: string,
  passage: Readonly<PassageVerdict>,
  isReglePropre: boolean,
): CritereVerdict {
  const libelle = String(
    ligne.libelle ?? ligne.libelleCondition ?? ligne.identifiant ?? donnee,
  );
  const sens = String(passage.sens ?? passage.passage ?? "");
  const heure =
    typeof passage.heurePassage === "string" ? passage.heurePassage : undefined;
  return {
    libelle,
    donnee,
    zone: passage.zone !== undefined ? String(passage.zone) : undefined,
    sentier:
      passage.sentier !== undefined ? String(passage.sentier) : undefined,
    heure,
    heurePassage: heure,
    sens,
    passage: sens,
    severite: ligne.severite,
    estReglePropreSentier: isReglePropre,
    reglePropre: isReglePropre,
    motif: ligne.motif !== undefined ? String(ligne.motif) : undefined,
  };
}

function isSentierFiltreExclu(
  ligne: Readonly<LigneVerdict>,
  sentierFiltre: string | undefined,
): boolean {
  return (
    sentierFiltre !== undefined &&
    ligne.sentier !== undefined &&
    ligne.sentier !== sentierFiltre
  );
}

function isPassageHeureAbsente(passage: Readonly<PassageVerdict>): boolean {
  return (
    passage.heurePassage === null ||
    passage.heurePassage === undefined ||
    passage.heurePassageNonEstimable === true
  );
}

/**
 * Évalue une ligne horaire unique sur un passage.
 *
 * @param ligne - Ligne candidate.
 * @param passage - Passage.
 * @param options - Options d'évaluation.
 * @returns Critère produit ou `null`.
 */
function evaluerUneLigneHoraire(
  ligne: Readonly<LigneVerdict>,
  passage: Readonly<PassageVerdict>,
  options: {
    readonly previsionAbsente: boolean;
    readonly sentierFiltre?: string;
    readonly estReglePropre?: boolean;
  },
): CritereVerdict | null {
  const donnee = ligne.donnee;
  if (donnee === undefined || donnee.toLowerCase() === "pluierecente") {
    return null;
  }
  if (isSentierFiltreExclu(ligne, options.sentierFiltre)) return null;
  const base = creerBaseCritereHoraire(
    ligne,
    donnee,
    passage,
    options.estReglePropre === true,
  );
  if (isPassageHeureAbsente(passage) || options.previsionAbsente) {
    return {
      ...base,
      issue: ISSUE_REGLE_NON_EVALUABLE,
      statut: ISSUE_REGLE_NON_EVALUABLE,
      niveau: undefined,
      heure: undefined,
      heurePassage: undefined,
    };
  }
  const { operateur, seuil } = ligne;
  if (operateur === undefined || typeof seuil !== "number") return null;
  const valeur = lireValeurHoraire(donnee, passage);
  if (valeur === null) {
    return {
      ...base,
      issue: ISSUE_REGLE_NON_EVALUABLE,
      statut: ISSUE_REGLE_NON_EVALUABLE,
    };
  }
  if (!comparerSeuil(valeur, operateur, seuil)) return null;
  return {
    ...base,
    issue: ISSUE_REGLE_DECLENCHEE,
    statut: ISSUE_REGLE_DECLENCHEE,
    niveau: normaliserNiveauLigne(ligne.resultat),
    valeurObservee: valeur,
  };
}

/**
 * Évalue les lignes horaires d'une grille sur un passage.
 *
 * @param lignes - Lignes à évaluer.
 * @param passage - Passage.
 * @param options - Options (prévision absente, sentier cible).
 * @returns Critères produits.
 */
export function evaluerLignesHoraires(
  lignes: readonly LigneVerdict[],
  passage: Readonly<PassageVerdict>,
  options: {
    readonly previsionAbsente: boolean;
    readonly sentierFiltre?: string;
    readonly estReglePropre?: boolean;
  },
): CritereVerdict[] {
  const criteres: CritereVerdict[] = [];
  for (const ligne of lignes) {
    const critere = evaluerUneLigneHoraire(ligne, passage, options);
    if (critere !== null) {
      criteres.push(critere);
    }
  }
  return criteres;
}

/**
 * Évalue une ligne « pluie récente » sur une zone donnée.
 *
 * @param ligne - Ligne pluie récente.
 * @param zone - Zone cible.
 * @param contexte - Contexte.
 * @param options - Options d'évaluation.
 * @returns Critère ou `null`.
 */
function evaluerUneLignePluie(
  ligne: Readonly<LigneVerdict>,
  zone: string,
  contexte: Readonly<ContexteCalcul>,
  options: {
    readonly sentierParZone?: Readonly<Record<string, string>>;
    readonly estReglePropre?: boolean;
    readonly sentierFiltre?: string;
  },
): CritereVerdict | null {
  if (isSentierFiltreExclu(ligne, options.sentierFiltre)) return null;
  const parZone = (contexte as Readonly<Record<string, unknown>>)
    .pluieRecenteParZone;
  const fenetre =
    typeof ligne.fenetreHeures === "number" ? ligne.fenetreHeures : 48;
  const cumul =
    parZone === null ? null : cumulPluieRecenteZone(contexte, zone, fenetre);
  const base = {
    libelle: String(ligne.libelle ?? ligne.libelleCondition ?? "pluie récente"),
    donnee: "pluieRecente",
    zone,
    sentier: options.sentierParZone?.[zone] ?? ligne.sentier,
    estReglePropreSentier: options.estReglePropre === true,
    motif: "pluie récente",
  };
  if (cumul === null) {
    return {
      ...base,
      issue: ISSUE_REGLE_NON_EVALUABLE,
      statut: ISSUE_REGLE_NON_EVALUABLE,
    };
  }
  const seuil = ligne.seuil;
  if (typeof seuil !== "number") return null;
  if (!comparerSeuil(cumul, ligne.operateur ?? ">=", seuil)) return null;
  return {
    ...base,
    issue: ISSUE_REGLE_DECLENCHEE,
    statut: ISSUE_REGLE_DECLENCHEE,
    niveau: normaliserNiveauLigne(ligne.resultat),
    cumulRetenuMm: cumul,
  };
}

/**
 * Évalue les lignes « pluie récente » (une fois par zone).
 *
 * @param lignes - Lignes grille / règles.
 * @param zones - Zones à couvrir.
 * @param contexte - Contexte.
 * @param options - Options (sentier, règle propre).
 * @returns Critères.
 */
export function evaluerPluieRecente(
  lignes: readonly LigneVerdict[],
  zones: readonly string[],
  contexte: Readonly<ContexteCalcul>,
  options: {
    readonly sentierParZone?: Readonly<Record<string, string>>;
    readonly estReglePropre?: boolean;
    readonly sentierFiltre?: string;
  },
): CritereVerdict[] {
  const criteres: CritereVerdict[] = [];
  const lignesPluie = lignes.filter(
    (l) => String(l.donnee ?? "").toLowerCase() === "pluierecente",
  );
  if (lignesPluie.length === 0) return criteres;
  for (const zone of zones) {
    for (const ligne of lignesPluie) {
      const critere = evaluerUneLignePluie(ligne, zone, contexte, options);
      if (critere !== null) {
        criteres.push(critere);
      }
    }
  }
  return criteres;
}

/**
 * Convertit en nombre fini ou `null`.
 *
 * @param valeur - Candidat.
 * @returns Nombre ou `null`.
 */
function nombreOuNull(valeur: unknown): number | null {
  if (typeof valeur === "number" && Number.isFinite(valeur)) return valeur;
  return null;
}
