/**
 * [SRV-DOM-054] Construction des faits d'explication à partir des traces de
 * calcul, sans aucune donnée du profil ni identifiant de compte
 * (`SPEC-CALC-07` AC-5, `ADR-009` points 1–2, `REQ-009`).
 *
 * @packageDocumentation
 */
import { formaterMesureAffichage } from '@meteosport/shared/utils/display-rounding.utils.js';
import {
  ISSUE_REGLE_NON_EVALUABLE,
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
} from '@meteosport/shared/constants/verdict.constants.js';
import type { AlertePrioritaireVerdict, CritereVerdict, ResultatVerdict } from '../calc/index.js';
import type {
  CritereFaits,
  EntreeConstructionFaits,
  FaitsExplication,
  VigilanceFaits,
} from './explanation-facts.types.js';

export type {
  ClePersonnelleInterdite,
  ConseilleDetailFaits,
  CritereFaits,
  EntreeConstructionFaits,
  FaitsExplication,
  SentierEviteFaits,
  VigilanceFaits,
} from './explanation-facts.types.js';

const DONNEES: Readonly<Record<string, Readonly<{ libelle: string; unite: string }>>> =
  Object.freeze({
    temperature: { libelle: 'température', unite: ' °C' },
    pluie: { libelle: 'pluie', unite: ' mm' },
    pluierecente: { libelle: 'cumul de pluie récente', unite: ' mm' },
    vent: { libelle: 'vent', unite: ' km/h' },
    ventrafales: { libelle: 'rafales de vent', unite: ' km/h' },
    indiceuv: { libelle: 'indice UV', unite: '' },
  });

/**
 * Met en forme une valeur observée avec son unité.
 *
 * @param donnee - Nom technique de la donnée mesurée.
 * @param valeur - Valeur observée.
 * @returns Valeur arrondie suivie de son unité.
 */
export function formaterValeurObservee(donnee: string | undefined, valeur: unknown): string {
  if (typeof valeur !== 'number') {
    return String(valeur);
  }
  const unite = DONNEES[(donnee ?? '').toLowerCase()]?.unite ?? '';
  return `${formaterMesureAffichage(valeur)}${unite}`;
}

/**
 * Convertit un code de verdict technique en libellé français d'explication
 * (`ADR-009` : libellés distincts des codes `a_risque` / `defavorable`).
 *
 * @param code - Code `NiveauVerdict` ou libellé déjà français.
 * @returns Libellé affichable dans le texte type.
 */
export function libelleVerdictFrancais(code: string): string {
  if (code === VERDICT_A_RISQUE || code === 'à risque') {
    return 'à risque';
  }
  if (code === VERDICT_DEFAVORABLE || code === 'défavorable') {
    return 'défavorable';
  }
  if (code === VERDICT_FAVORABLE || code === 'favorable') {
    return 'favorable';
  }
  return String(code);
}

/**
 * Construit les faits d'explication à partir des traces / résultats métier,
 * en excluant toute donnée personnelle et tout `auteur` / `motif` R-08.
 *
 * @param entree - Verdict, itinéraire conseillé et écarts de plage.
 * @returns Faits typés prêts pour `rediger` / `controler` / l'IA.
 * @throws {RangeError} Si `entree` n'est pas un objet.
 */
export function construireFaits(entree: Readonly<EntreeConstructionFaits>): FaitsExplication {
  if (entree === null || typeof entree !== 'object') {
    throw new RangeError('entree : objet attendu');
  }
  const faits: Record<string, unknown> = {};
  const verdictSrc = entree.verdict;
  if (verdictSrc !== null && verdictSrc !== undefined) {
    appliquerVerdictAuxFaits(faits, verdictSrc);
  }
  projeterItineraireAuxFaits(faits, entree);
  return faits;
}

/**
 * Projette les métadonnées d'itinéraire / suggestion (sans profil).
 *
 * @param faits - Accumulateur local.
 * @param entree - Entrée de construction.
 */
function projeterItineraireAuxFaits(
  faits: Record<string, unknown>,
  entree: Readonly<EntreeConstructionFaits>,
): void {
  copierSiDefini(faits, 'sentiersEvites', entree.sentiersEvites);
  if (entree.conseille !== undefined) {
    faits['conseille'] = entree.conseille;
  } else if (typeof entree.motifAbsence === 'string') {
    // Cas limite 4 : motif d'absence sans trajet ⇒ `conseille: null`.
    faits['conseille'] = null;
  }
  copierSiChaine(faits, 'motifAbsence', entree.motifAbsence);
  copierSiChaine(faits, 'secteurDemande', entree.secteurDemande);
  if (entree.modeSuggestion === true) {
    faits['modeSuggestion'] = true;
  }
  copierSiDefini(faits, 'fourchetteDemandeeKm', entree.fourchetteDemandeeKm);
  copierSiNombre(faits, 'distanceConseilleeKm', entree.distanceConseilleeKm);
  copierSiDefini(faits, 'fourchetteDemandeeMin', entree.fourchetteDemandeeMin);
  copierSiNombre(faits, 'dureeConseilleeMin', entree.dureeConseilleeMin);
  copierSiNombre(faits, 'eauLitres', entree.eauLitres);
}

/**
 * @param faits - Accumulateur.
 * @param cle - Clé cible.
 * @param valeur - Valeur optionnelle.
 */
function copierSiDefini(faits: Record<string, unknown>, cle: string, valeur: unknown): void {
  if (valeur !== undefined) {
    faits[cle] = valeur;
  }
}

/**
 * @param faits - Accumulateur.
 * @param cle - Clé cible.
 * @param valeur - Chaîne optionnelle.
 */
function copierSiChaine(
  faits: Record<string, unknown>,
  cle: string,
  valeur: string | undefined,
): void {
  if (typeof valeur === 'string') {
    faits[cle] = valeur;
  }
}

/**
 * @param faits - Accumulateur.
 * @param cle - Clé cible.
 * @param valeur - Nombre optionnel.
 */
function copierSiNombre(
  faits: Record<string, unknown>,
  cle: string,
  valeur: number | undefined,
): void {
  if (typeof valeur === 'number') {
    faits[cle] = valeur;
  }
}

/**
 * Projette un `ResultatVerdict` vers les champs de faits (sans profil).
 *
 * @param faits - Accumulateur mutable local (jamais un argument public).
 * @param verdict - Résultat du moteur.
 */
function appliquerVerdictAuxFaits(
  faits: Record<string, unknown>,
  verdict: Readonly<ResultatVerdict>,
): void {
  const code = verdict.verdict ?? verdict.valeur ?? verdict.niveau ?? verdict.verdictGlobal;
  if (typeof code === 'string') {
    faits['verdict'] = libelleVerdictFrancais(code);
  }
  const incomplet = verdict.verdictIncomplet === true || verdict.incomplet === true;
  if (incomplet) {
    faits['incomplet'] = true;
  }
  const vigilances = projeterVigilances(verdict);
  if (vigilances.length > 0) {
    faits['vigilances'] = vigilances;
  }
  const criteres = projeterCriteres(verdict.criteres ?? []);
  if (criteres.length > 0) {
    faits['criteres'] = criteres;
  }
  const manquantes = listerDonneesManquantes(verdict);
  if (manquantes.length > 0) {
    faits['donneesManquantes'] = manquantes;
  }
  const nonPilotes = verdict.sentiersNonCalibres ?? [];
  if (nonPilotes.length > 0) {
    faits['sentiersNonPilotes'] = nonPilotes;
    faits['mentionNonCalibre'] = true;
  } else if (typeof verdict.mentionIndicatif === 'string' && verdict.mentionIndicatif.length > 0) {
    faits['mentionNonCalibre'] = true;
  }
}

/**
 * @param verdict - Résultat verdict.
 * @returns Vigilances projetées.
 */
function projeterVigilances(verdict: Readonly<ResultatVerdict>): readonly VigilanceFaits[] {
  const sources =
    verdict.alertesPrioritaires ??
    verdict.alertes ??
    (verdict.alertePrioritaire ? [verdict.alertePrioritaire] : []);
  const sorties: VigilanceFaits[] = [];
  for (const a of sources) {
    const v = vigilanceDepuisAlerte(a);
    if (v !== null) {
      sorties.push(v);
    }
  }
  return sorties;
}

/**
 * @param alerte - Alerte prioritaire.
 * @returns Vigilance ou `null` si incomplète.
 */
function vigilanceDepuisAlerte(alerte: Readonly<AlertePrioritaireVerdict>): VigilanceFaits | null {
  const commune = alerte.commune;
  const niveau = alerte.niveau;
  if (typeof commune !== 'string' || typeof niveau !== 'string') {
    return null;
  }
  return { commune, niveau };
}

function premierTexte(a: unknown, b?: unknown): string | undefined {
  if (typeof a === 'string') return a;
  return typeof b === 'string' ? b : undefined;
}

/**
 * @param criteres - Critères du verdict.
 * @returns Critères faits (libellé + localisation).
 */
function projeterCriteres(criteres: readonly CritereVerdict[]): readonly CritereFaits[] {
  const sorties: CritereFaits[] = [];
  for (const c of criteres) {
    const nom = c.libelle;
    // Un critère non évaluable relève des données manquantes, pas des causes.
    const isNonEvaluable = c['issue'] === ISSUE_REGLE_NON_EVALUABLE;
    if (isNonEvaluable || typeof nom !== 'string' || nom.length === 0) {
      continue;
    }
    const item: Record<string, string> = { nom };
    copierSiChaine(item, 'zone', premierTexte(c['nomZone'], c.zone));
    copierSiChaine(item, 'heure', premierTexte(c.heure, c.heurePassage));
    copierSiChaine(item, 'passage', premierTexte(c.passage, c.sens));
    if (c.valeurObservee !== undefined) {
      item['valeur'] = formaterValeurObservee(c.donnee, c.valeurObservee);
    }
    copierSiChaine(item, 'sentier', premierTexte(c['nomSentier'], c.sentier));
    copierSiChaine(item, 'commune', premierTexte(c.commune));
    sorties.push(item as unknown as CritereFaits);
  }
  return sorties;
}

/**
 * @param verdict - Résultat verdict.
 * @returns Libellés de données manquantes.
 */
function listerDonneesManquantes(verdict: Readonly<ResultatVerdict>): readonly string[] {
  const nonEval = verdict.criteresNonEvaluables ?? [];
  const sorties: string[] = [];
  for (const c of nonEval) {
    if (typeof c.donnee === 'string' && c.donnee.length > 0) {
      sorties.push(DONNEES[c.donnee.toLowerCase()]?.libelle ?? c.donnee);
      continue;
    }
    const nomZone = typeof c['nomZone'] === 'string' ? c['nomZone'] : c.zone;
    if (typeof nomZone === 'string') {
      sorties.push(`prévision ${nomZone}`);
      continue;
    }
    if (typeof c.libelle === 'string') {
      sorties.push(c.libelle);
    }
  }
  return [...new Set(sorties)];
}
