/**
 * [SRV-DOM-056] Rédaction du texte type à partir des faits, dans l'ordre fixe
 * d'`ADR-009` : vigilance, verdict, critères par heure, données manquantes,
 * sentiers évités, secteur, écart de plage, mention indicative
 * (`SPEC-CALC-07`, `REQ-009`).
 *
 * @packageDocumentation
 */
import type { CritereFaits, FaitsExplication, VigilanceFaits } from './explanation-facts.engine.js';
import { formaterIsoReunion } from '../calc/index.js';
import {
  appliquerGabarit,
  GABARIT_CRITERE,
  GABARIT_DONNEES_MANQUANTES,
  GABARIT_FAVORABLE_BREF,
  GABARIT_INDICATIF_NON_CALIBRE,
  GABARIT_SENTIER_NON_CALIBRE,
  GABARIT_VERDICT,
  GABARIT_VERDICT_INCOMPLET,
  GABARIT_VIGILANCE,
} from './explanation-templates.constants.js';
import { phrasesItineraire } from './explanation-writer-itineraire.helper.js';

/** Enveloppe du texte type (`SHD-SCH-007`). */
export interface ResultatRedaction {
  /** Texte déterministe. */
  readonly texte: string;
  /** Toujours `false` pour les textes types. */
  readonly estGenereParIA: false;
}

/**
 * Rédige le texte type à partir des faits. Pure : mêmes faits ⇒ même texte.
 *
 * @param faits - Faits d'explication (sans donnée personnelle).
 * @returns `{ texte, estGenereParIA: false }`.
 * @throws {RangeError} Si `faits` n'est pas un objet.
 */
export function rediger(faits: Readonly<FaitsExplication>): ResultatRedaction {
  if (faits === null || typeof faits !== 'object') {
    throw new RangeError('faits : objet attendu');
  }
  const phrases = collecterPhrases(faits);
  const texte = phrases.join(' ').trim();
  return { texte, estGenereParIA: false };
}

/**
 * Assemble les phrases dans l'ordre ADR-009.
 *
 * @param faits - Faits d'explication.
 * @returns Phrases non vides, ordonnées.
 */
function collecterPhrases(faits: Readonly<FaitsExplication>): readonly string[] {
  const phrases: string[] = [];
  phrases.push(...phrasesVigilances(faits.vigilances ?? []));
  const phraseVerdict = phraseVerdictOuFavorable(faits);
  if (phraseVerdict !== null) {
    phrases.push(phraseVerdict);
  }
  const phraseCriteres = phraseListeCriteres(faits);
  if (phraseCriteres !== null) {
    phrases.push(phraseCriteres);
  }
  const phraseManques = phraseDonneesManquantes(faits);
  if (phraseManques !== null) {
    phrases.push(phraseManques);
  }
  phrases.push(...phrasesItineraire(faits));
  const phraseIndicatif = phraseSentiersNonCalibres(faits);
  if (phraseIndicatif !== null) {
    phrases.push(phraseIndicatif);
  }
  return phrases.filter((p) => p.length > 0);
}

/**
 * @param vigilances - Vigilances majeures.
 * @returns Phrases de vigilance (en tête).
 */
function phrasesVigilances(vigilances: readonly VigilanceFaits[]): readonly string[] {
  return vigilances.map((v) =>
    appliquerGabarit(GABARIT_VIGILANCE, {
      niveau: v.niveau,
      commune: v.commune,
    }),
  );
}

/**
 * Verdict détaillé, ou formulation brève si favorable sans alerte.
 *
 * @param faits - Faits.
 * @returns Phrase ou `null`.
 */
function phraseVerdictOuFavorable(faits: Readonly<FaitsExplication>): string | null {
  const verdict = faits.verdict;
  if (typeof verdict !== 'string' || verdict.length === 0) {
    return null;
  }
  if (estFavorableBref(faits)) {
    return GABARIT_FAVORABLE_BREF;
  }
  const suffixe = faits.incomplet === true ? ` (${GABARIT_VERDICT_INCOMPLET})` : '';
  return appliquerGabarit(GABARIT_VERDICT, { verdict, suffixe });
}

/**
 * @param faits - Faits.
 * @returns `true` si cas limite 6 (favorable bref).
 */
function estFavorableBref(faits: Readonly<FaitsExplication>): boolean {
  if (faits.verdict !== 'favorable') return false;
  if (faits.incomplet === true) return false;
  if ((faits.vigilances ?? []).length > 0) return false;
  if ((faits.criteres ?? []).length > 0) return false;
  if (typeof faits.critere === 'string' && faits.critere.length > 0) {
    return false;
  }
  const nonPilotes = faits.sentiersNonPilotes ?? [];
  return nonPilotes.length === 0 && faits.mentionNonCalibre !== true;
}

/**
 * Critères structurés (tri horaire) ou forme aplatie.
 *
 * @param faits - Faits.
 * @returns Phrase unique ou `null`.
 */
function phraseListeCriteres(faits: Readonly<FaitsExplication>): string | null {
  const structures = [...(faits.criteres ?? [])].sort(comparerHeureCritere);
  if (structures.length > 0) {
    const details = structures.map((c) => formaterCritere(c));
    return `Critères en cause : ${details.join(' ; ')}.`;
  }
  return phraseCritereAplati(faits);
}

/**
 * @param a - Critère A.
 * @param b - Critère B.
 * @returns Ordre croissant sur l'heure.
 */
function comparerHeureCritere(a: CritereFaits, b: CritereFaits): number {
  const ha = a.heure ?? '';
  const hb = b.heure ?? '';
  if (ha < hb) return -1;
  if (ha > hb) return 1;
  return 0;
}

/**
 * @param heure - Instant ISO ou heure déjà lisible.
 * @returns `HH:MM` à l'heure de La Réunion.
 */
function formaterHeureFaits(heure: string): string {
  if (!/^\d{4}-\d{2}-\d{2}T/.test(heure)) {
    return heure;
  }
  return formaterIsoReunion(new Date(heure)).slice(11, 16);
}

/**
 * @param passage - Sens du passage.
 * @returns Complément accordé (`à l'aller`, `au retour`).
 */
function complementPassage(passage: string): string {
  return passage === 'aller' ? "à l'aller" : `au ${passage}`;
}

/**
 * @param c - Critère structuré.
 * @returns Fragment textuel.
 */
function formaterCritere(c: CritereFaits): string {
  const zone = c.zone ?? c.commune ?? c.sentier;
  return appliquerGabarit(GABARIT_CRITERE, {
    nom: c.nom,
    valeur: c.valeur ?? '',
    zone: zone ? `en ${zone}` : '',
    passage: c.passage ? complementPassage(c.passage) : '',
    heure: c.heure ? `à ${formaterHeureFaits(c.heure)}` : '',
  })
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Détails aplatis (CASE-31 / 32) sans redoubler le libellé de verdict.
 *
 * @param faits - Faits aplatis.
 * @returns Phrase ou `null`.
 */
function phraseCritereAplati(faits: Readonly<FaitsExplication>): string | null {
  if (!aDesDetailsAplatis(faits)) {
    return null;
  }
  const corps = assemblerCorpsAplati(faits);
  const suffixes = assemblerSuffixesAplatis(faits);
  const texte = `${corps}${suffixes}`.trim();
  if (texte.length === 0) {
    return null;
  }
  return texte.endsWith('.') ? texte : `${texte}.`;
}

/**
 * @param faits - Faits.
 * @returns `true` s'il existe au moins un détail aplati à rédiger.
 */
function aDesDetailsAplatis(faits: Readonly<FaitsExplication>): boolean {
  return (
    typeof faits.critere === 'string' ||
    typeof faits.zone === 'string' ||
    typeof faits.nomZone === 'string' ||
    faits.estForcageAdmin === true ||
    typeof faits.eauLitres === 'number'
  );
}

/**
 * @param faits - Faits aplatis.
 * @returns Corps (critère, zone, passage, heure, sentier).
 */
function assemblerCorpsAplati(faits: Readonly<FaitsExplication>): string {
  const parts: string[] = [];
  if (typeof faits.critere === 'string') parts.push(faits.critere);
  const zone = faits.zone ?? faits.nomZone;
  if (typeof zone === 'string' && zone.length > 0) parts.push(`en ${zone}`);
  if (typeof faits.passage === 'string') parts.push(complementPassage(faits.passage));
  if (typeof faits.heure === 'string') parts.push(`à ${faits.heure}`);
  if (typeof faits.sentier === 'string') parts.push(`sur ${faits.sentier}`);
  let texte = parts.join(' ');
  if (faits.mentionNonCalibre === true) {
    texte += ` (${GABARIT_INDICATIF_NON_CALIBRE})`;
  }
  return texte;
}

/**
 * @param faits - Faits aplatis.
 * @returns Suffixes eau / forçage.
 */
function assemblerSuffixesAplatis(faits: Readonly<FaitsExplication>): string {
  let texte = '';
  if (typeof faits.eauLitres === 'number') {
    const litres = faits.eauLitres.toFixed(2).replace('.', ',');
    texte += `. Prévoir ${litres} L d'eau`;
  }
  if (faits.estForcageAdmin === true && typeof faits.dateForcage === 'string') {
    texte += `. Forçage du ${faits.dateForcage}`;
  }
  return texte;
}

/**
 * @param faits - Faits.
 * @returns Phrase données manquantes ou `null`.
 */
function phraseDonneesManquantes(faits: Readonly<FaitsExplication>): string | null {
  const liste = faits.donneesManquantes ?? [];
  if (liste.length === 0) {
    return null;
  }
  return appliquerGabarit(GABARIT_DONNEES_MANQUANTES, {
    liste: liste.join(', '),
  });
}

/**
 * @param faits - Faits.
 * @returns Phrase sentiers non calibrés ou `null`.
 */
function phraseSentiersNonCalibres(faits: Readonly<FaitsExplication>): string | null {
  const nonPilotes = faits.sentiersNonPilotes ?? [];
  if (nonPilotes.length === 0) {
    return null;
  }
  const fragments = nonPilotes.map((s) =>
    appliquerGabarit(GABARIT_SENTIER_NON_CALIBRE, {
      sentier: s,
      mention: GABARIT_INDICATIF_NON_CALIBRE,
    }),
  );
  return `${fragments.join(' ; ')}.`;
}
