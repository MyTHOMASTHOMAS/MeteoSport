/**
 * [SRV-DOM-057] Contrôle mécanique de fidélité d'un texte d'explication :
 * verdict, critères, zones, heures, nombres et longueur bornée
 * (`SPEC-CALC-07` AC-4, cas limites 1–2, `ADR-009` point 9).
 *
 * @packageDocumentation
 */
import type { FaitsExplication } from "./explanation-facts.engine.js";
import { rediger } from "./explanation-writer.engine.js";
import {
  extraireDatesTexte,
  extraireHeuresTexte,
  extraireJetonsFaits,
  extraireNombresTexte,
  type JetonsFaits,
} from "./fidelity-check-tokens.helper.js";

/** Libellés de verdict reconnus (français). */
const LIBELLES_VERDICT = Object.freeze([
  "favorable",
  "défavorable",
  "à risque",
] as const);

/** Borne basse technique de longueur (`ADR-009` point 9). */
export const MIN_CHARS_FIDELITE = 40 as const;

/** Résultat du contrôle de fidélité. */
export type ResultatControleFidelite =
  | { readonly conforme: true }
  | { readonly conforme: false; readonly motif: string };

/**
 * Contrôle qu'un texte reste fidèle aux faits calculés.
 *
 * @param texte - Texte candidat (souvent issu de l'IA).
 * @param faits - Faits d'explication de référence.
 * @param nomsReferentiel - Noms de sentiers/zones du référentiel chargé.
 * @returns `{ conforme: true }` ou `{ conforme: false, motif }`.
 * @throws {RangeError} Si un argument n'a pas le type attendu.
 */
export function controler(
  texte: string,
  faits: Readonly<FaitsExplication>,
  nomsReferentiel: readonly string[],
): ResultatControleFidelite {
  if (typeof texte !== "string") {
    throw new RangeError("texte : chaîne attendue");
  }
  if (faits === null || typeof faits !== "object") {
    throw new RangeError("faits : objet attendu");
  }
  if (!Array.isArray(nomsReferentiel)) {
    throw new RangeError("nomsReferentiel : tableau attendu");
  }

  const jetons = extraireJetonsFaits(faits);
  const contredit = controlerVerdict(texte, faits.verdict);
  if (contredit !== null) {
    return contredit;
  }
  const manquant = controlerFaitsObligatoires(texte, jetons.obligatoires);
  if (manquant !== null) {
    return manquant;
  }
  const invente = controlerValeursInventees(texte, jetons);
  if (invente !== null) {
    return invente;
  }
  const horsRef = controlerNomsReferentiel(texte, jetons, nomsReferentiel);
  if (horsRef !== null) {
    return horsRef;
  }
  return controlerLongueur(texte, faits);
}

/**
 * Cas limite 1 : libellé de verdict absent ou contredit.
 *
 * @param texte - Texte candidat.
 * @param verdict - Libellé attendu.
 * @returns Rejet ou `null` si OK.
 */
function controlerVerdict(
  texte: string,
  verdict: string | undefined,
): ResultatControleFidelite | null {
  if (typeof verdict !== "string" || verdict.length === 0) {
    return null;
  }
  if (!contientLibelleVerdict(texte, verdict)) {
    return { conforme: false, motif: "verdict contredit" };
  }
  for (const autre of LIBELLES_VERDICT) {
    if (autre === verdict) {
      continue;
    }
    if (contientLibelleVerdict(texte, autre)) {
      return { conforme: false, motif: "verdict contredit" };
    }
  }
  return null;
}

/**
 * Détecte un libellé de verdict sans faux positif
 * (« favorable » dans « défavorable »).
 *
 * @param texte - Texte candidat.
 * @param libelle - Libellé recherché.
 * @returns `true` si le libellé apparaît de façon autonome.
 */
function contientLibelleVerdict(texte: string, libelle: string): boolean {
  if (libelle !== "favorable") {
    return texte.includes(libelle);
  }
  let from = 0;
  while (from < texte.length) {
    const i = texte.indexOf("favorable", from);
    if (i < 0) {
      return false;
    }
    if (i < 2 || texte.slice(i - 2, i) !== "dé") {
      return true;
    }
    from = i + 1;
  }
  return false;
}

/**
 * Absence d'un fait obligatoire.
 *
 * @param texte - Texte candidat.
 * @param obligatoires - Jetons exigés.
 * @returns Rejet ou `null`.
 */
function controlerFaitsObligatoires(
  texte: string,
  obligatoires: readonly string[],
): ResultatControleFidelite | null {
  for (const jeton of obligatoires) {
    if (texte.includes(jeton)) {
      continue;
    }
    // Accepte « forcage » sans cédille pour le motif R-08.
    if (jeton === "forçage" && texte.toLowerCase().includes("forcage")) {
      continue;
    }
    return { conforme: false, motif: "fait manquant" };
  }
  return null;
}

/**
 * Cas limite 2 : nombre / heure / date absent des faits.
 *
 * @param texte - Texte candidat.
 * @param jetons - Jetons autorisés.
 * @returns Rejet ou `null`.
 */
function controlerValeursInventees(
  texte: string,
  jetons: Readonly<JetonsFaits>,
): ResultatControleFidelite | null {
  for (const n of extraireNombresTexte(texte)) {
    if (!jetons.nombres.has(n)) {
      return { conforme: false, motif: "donnée non étayée" };
    }
  }
  for (const h of extraireHeuresTexte(texte)) {
    if (!jetons.heures.has(h)) {
      return { conforme: false, motif: "donnée non étayée" };
    }
  }
  for (const d of extraireDatesTexte(texte)) {
    if (!jetons.dates.has(d)) {
      return { conforme: false, motif: "donnée non étayée" };
    }
  }
  return null;
}

/**
 * Nom du référentiel cité mais absent des faits.
 *
 * @param texte - Texte candidat.
 * @param jetons - Jetons des faits.
 * @param nomsReferentiel - Noms connus.
 * @returns Rejet ou `null`.
 */
function controlerNomsReferentiel(
  texte: string,
  jetons: Readonly<JetonsFaits>,
  nomsReferentiel: readonly string[],
): ResultatControleFidelite | null {
  for (const nom of nomsReferentiel) {
    if (typeof nom !== "string" || nom.length === 0) {
      continue;
    }
    if (!texte.includes(nom)) {
      continue;
    }
    if (!jetons.nomsFaits.has(nom)) {
      return { conforme: false, motif: "donnée non étayée" };
    }
  }
  return null;
}

/**
 * Longueur hors bornes `[MIN_CHARS, max(600, 2 × |texteType|)]`.
 *
 * @param texte - Texte candidat.
 * @param faits - Faits (pour le texte type de référence).
 * @returns Conforme ou rejet.
 */
function controlerLongueur(
  texte: string,
  faits: Readonly<FaitsExplication>,
): ResultatControleFidelite {
  const texteType = rediger(faits).texte;
  const maxChars = Math.max(600, 2 * texteType.length);
  if (texte.length < MIN_CHARS_FIDELITE || texte.length > maxChars) {
    return { conforme: false, motif: "donnée non étayée" };
  }
  return { conforme: true };
}
