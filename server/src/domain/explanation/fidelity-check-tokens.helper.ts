/**
 * @pendingAudit Découpe de `fidelity-check.engine.ts` (`SPEC-ARCH-07`) :
 * extraction des jetons obligatoires, nombres et dates des faits pour le
 * contrôle mécanique de fidélité (`ADR-009` point 9, `SPEC-CALC-07` AC-4).
 *
 * @packageDocumentation
 */
import type { FaitsExplication } from "./explanation-facts.engine.js";
import {
  GABARIT_INDICATIF_NON_CALIBRE,
  GABARIT_VERDICT_INCOMPLET,
} from "./explanation-templates.constants.js";
import {
  extraireNombresTexte,
  normaliserDate,
  normaliserHeure,
  normaliserNombre,
} from "./fidelity-check-numbers.helper.js";

export {
  extraireDatesTexte,
  extraireHeuresTexte,
  extraireNombresTexte,
  normaliserHeure,
  normaliserNombre,
} from "./fidelity-check-numbers.helper.js";

/** Jetons textuels et numériques tirés des faits. */
export interface JetonsFaits {
  /** Sous-chaînes obligatoires dans un texte fidèle. */
  readonly obligatoires: readonly string[];
  /** Nombres autorisés (normalisés). */
  readonly nombres: ReadonlySet<number>;
  /** Heures autorisées (HH:mm). */
  readonly heures: ReadonlySet<string>;
  /** Dates ISO jour autorisées. */
  readonly dates: ReadonlySet<string>;
  /** Noms présents dans les faits (zones, sentiers…). */
  readonly nomsFaits: ReadonlySet<string>;
}

/**
 * Extrait les jetons de contrôle à partir des faits.
 *
 * @param faits - Faits d'explication.
 * @returns Jetons pour le contrôle de fidélité.
 */
export function extraireJetonsFaits(
  faits: Readonly<FaitsExplication>,
): JetonsFaits {
  const obligatoires: string[] = [];
  const nomsFaits = new Set<string>();
  collecterJetonsAplatis(faits, obligatoires, nomsFaits);
  collecterJetonsStructures(faits, obligatoires, nomsFaits);
  collecterMentionsObligatoires(faits, obligatoires);

  const nombres = new Set<number>();
  const heures = new Set<string>();
  const dates = new Set<string>();
  parcourirPourNombres(faits, nombres, heures, dates);

  return {
    obligatoires: dedupliquer(obligatoires.filter((s) => s.length > 0)),
    nombres,
    heures,
    dates,
    nomsFaits,
  };
}

/**
 * @param faits - Faits.
 * @param obligatoires - Accumulateur.
 * @param nomsFaits - Accumulateur de noms.
 */
function collecterJetonsAplatis(
  faits: Readonly<FaitsExplication>,
  obligatoires: string[],
  nomsFaits: Set<string>,
): void {
  ajouterOptionnel(faits.verdict, obligatoires, nomsFaits);
  ajouterOptionnel(faits.zone, obligatoires, nomsFaits);
  ajouterOptionnel(faits.nomZone, obligatoires, nomsFaits);
  ajouterOptionnel(faits.critere, obligatoires, nomsFaits);
  ajouterOptionnel(faits.heure, obligatoires, nomsFaits);
  ajouterOptionnel(faits.passage, obligatoires, nomsFaits);
  ajouterOptionnel(faits.sentier, obligatoires, nomsFaits);
  ajouterOptionnel(faits.dateForcage, obligatoires, nomsFaits);
  ajouterOptionnel(faits.secteurDemande, obligatoires, nomsFaits);
  if (typeof faits.conseille === "string") {
    ajouterOptionnel(faits.conseille, obligatoires, nomsFaits);
    return;
  }
  if (faits.conseille !== null && typeof faits.conseille === "object") {
    ajouterOptionnel(faits.conseille.nom, obligatoires, nomsFaits);
    ajouterOptionnel(faits.conseille.secteur, obligatoires, nomsFaits);
  }
}

/**
 * @param faits - Faits.
 * @param obligatoires - Accumulateur.
 * @param nomsFaits - Accumulateur de noms.
 */
function collecterJetonsStructures(
  faits: Readonly<FaitsExplication>,
  obligatoires: string[],
  nomsFaits: Set<string>,
): void {
  for (const v of faits.vigilances ?? []) {
    ajouterOptionnel(v.commune, obligatoires, nomsFaits);
    ajouterOptionnel(v.niveau, obligatoires, nomsFaits);
  }
  for (const c of faits.criteres ?? []) {
    ajouterOptionnel(c.nom, obligatoires, nomsFaits);
    ajouterOptionnel(c.zone, obligatoires, nomsFaits);
    ajouterOptionnel(c.heure, obligatoires, nomsFaits);
    ajouterOptionnel(c.passage, obligatoires, nomsFaits);
    ajouterOptionnel(c.valeur, obligatoires, nomsFaits);
    ajouterOptionnel(c.sentier, obligatoires, nomsFaits);
    ajouterOptionnel(c.commune, obligatoires, nomsFaits);
  }
  for (const m of faits.donneesManquantes ?? []) {
    ajouterOptionnel(m, obligatoires, nomsFaits);
  }
  for (const s of faits.sentiersNonPilotes ?? []) {
    ajouterOptionnel(s, obligatoires, nomsFaits);
  }
  for (const s of faits.sentiersEvites ?? []) {
    ajouterOptionnel(s.nom, obligatoires, nomsFaits);
    ajouterOptionnel(s.dateForcage, obligatoires, nomsFaits);
    ajouterOptionnel(s.dateFermeture, obligatoires, nomsFaits);
    ajouterOptionnel(s.regle, obligatoires, nomsFaits);
    ajouterOptionnel(s.heure, obligatoires, nomsFaits);
    if (s.raison === "ferme_forcage") {
      obligatoires.push("forçage");
    }
  }
}

/**
 * @param faits - Faits.
 * @param obligatoires - Accumulateur.
 */
function collecterMentionsObligatoires(
  faits: Readonly<FaitsExplication>,
  obligatoires: string[],
): void {
  if (faits.incomplet === true) {
    obligatoires.push(GABARIT_VERDICT_INCOMPLET);
  }
  if (
    faits.mentionNonCalibre === true ||
    (faits.sentiersNonPilotes ?? []).length > 0
  ) {
    obligatoires.push(GABARIT_INDICATIF_NON_CALIBRE);
  }
}

/**
 * @param valeur - Chaîne optionnelle.
 * @param obligatoires - Accumulateur.
 * @param nomsFaits - Accumulateur de noms.
 */
function ajouterOptionnel(
  valeur: string | undefined,
  obligatoires: string[],
  nomsFaits: Set<string>,
): void {
  if (typeof valeur !== "string" || valeur.length === 0) {
    return;
  }
  obligatoires.push(valeur);
  nomsFaits.add(valeur);
}

/**
 * @param texte - Chaîne brute.
 * @param nombres - Accumulateur.
 * @param heures - Accumulateur.
 * @param dates - Accumulateur.
 */
function collecterDepuisChaine(
  texte: string,
  nombres: Set<number>,
  heures: Set<string>,
  dates: Set<string>,
): void {
  const heure = normaliserHeure(texte);
  if (heure !== null) heures.add(heure);
  const date = normaliserDate(texte);
  if (date !== null) dates.add(date);
  for (const n of extraireNombresTexte(texte)) {
    nombres.add(n);
  }
}

/**
 * @param valeur - Nœud.
 * @param nombres - Accumulateur.
 * @param heures - Accumulateur.
 * @param dates - Accumulateur.
 */
function parcourirPourNombres(
  valeur: unknown,
  nombres: Set<number>,
  heures: Set<string>,
  dates: Set<string>,
): void {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    nombres.add(normaliserNombre(valeur));
    return;
  }
  if (typeof valeur === "string") {
    collecterDepuisChaine(valeur, nombres, heures, dates);
    return;
  }
  if (Array.isArray(valeur)) {
    for (const item of valeur) {
      parcourirPourNombres(item, nombres, heures, dates);
    }
    return;
  }
  if (valeur !== null && typeof valeur === "object") {
    for (const item of Object.values(valeur)) {
      parcourirPourNombres(item, nombres, heures, dates);
    }
  }
}

/**
 * @param valeurs - Liste source.
 * @returns Liste sans doublons, ordre conservé.
 */
function dedupliquer(valeurs: readonly string[]): readonly string[] {
  const vus = new Set<string>();
  const sorties: string[] = [];
  for (const v of valeurs) {
    if (vus.has(v)) continue;
    vus.add(v);
    sorties.push(v);
  }
  return sorties;
}
