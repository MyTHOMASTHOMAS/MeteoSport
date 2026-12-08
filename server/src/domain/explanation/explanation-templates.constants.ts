/**
 * [SRV-DOM-055] Gabarits de phrases en français pour les textes types
 * d'explication (`SPEC-CALC-07` cas limites 3 à 10, `ADR-009` points 3–4).
 * Les cas limites 1 et 2 (textes d'IA rejetés) relèvent du contrôle de
 * fidélité, pas des gabarits.
 *
 * @packageDocumentation
 */

/** Mention « verdict incomplet » (`SPEC-CALC-07` cas limite 3, R-07). */
export const GABARIT_VERDICT_INCOMPLET = 'verdict incomplet' as const;

/** Mention hors panel (`SPEC-CALC-07` cas limite 5). */
export const GABARIT_INDICATIF_NON_CALIBRE = 'indicatif, sentier non calibré' as const;

/**
 * Phrase brève d'un verdict favorable sans critère problématique
 * (`SPEC-CALC-07` cas limite 6).
 */
export const GABARIT_FAVORABLE_BREF =
  'Les conditions sont favorables : aucun critère ne pose problème.' as const;

/**
 * Gabarit de vigilance majeure en tête (`SPEC-CALC-07` cas limite 7).
 * Placeholders : `{niveau}`, `{commune}`.
 */
export const GABARIT_VIGILANCE = 'Vigilance {niveau} sur la commune {commune}.' as const;

/**
 * Gabarit de la valeur du verdict. Placeholders : `{verdict}`, `{suffixe}`.
 */
export const GABARIT_VERDICT = 'Verdict {verdict}{suffixe}.' as const;

/**
 * Gabarit d'un critère horaire. Placeholders : `{nom}`, `{valeur}`, `{zone}`,
 * `{passage}`, `{heure}` ; chacun porte sa préposition et reste vide si absent.
 */
export const GABARIT_CRITERE = '{nom} {valeur} {zone} {passage} {heure}' as const;

/**
 * Gabarit des données manquantes (`SPEC-CALC-07` cas limite 3).
 * Placeholder : `{liste}`.
 */
export const GABARIT_DONNEES_MANQUANTES = 'Donnée manquante : {liste}.' as const;

/**
 * Gabarit d'un sentier évité par forçage R-08 (`SPEC-CALC-07` cas limite 8).
 * Placeholders : `{nom}`, `{date}`.
 */
export const GABARIT_EVITE_FORCAGE = '{nom}, fermé par forçage du {date}' as const;

/**
 * Gabarit d'un sentier évité par fermeture sans forçage.
 * Placeholders : `{nom}`, `{date}`.
 */
export const GABARIT_EVITE_FERMETURE = '{nom}, déclaré fermé (information du {date})' as const;

/**
 * Gabarit d'un sentier évité par règle de sécurité.
 * Placeholders : `{nom}`, `{regle}`, `{heure}`.
 */
export const GABARIT_EVITE_REGLE = '{nom}, désactivé par la règle « {regle} » à {heure}' as const;

/**
 * Gabarit d'introduction des sentiers évités. Placeholders : `{conseille}`,
 * `{liste}`.
 */
export const GABARIT_TRAJET_EVITE = 'Le trajet conseillé ({conseille}) évite {liste}.' as const;

/**
 * Absence de trajet conseillé (`SPEC-CALC-07` cas limite 4).
 * Placeholder : `{motif}`.
 */
export const GABARIT_AUCUNE_ALTERNATIVE = '{motif}.' as const;

/** Motif par défaut si aucune alternative n'est fournie. */
export const MOTIF_AUCUNE_ALTERNATIVE_DEFAUT = 'Aucune alternative disponible sans danger' as const;

/**
 * Changement de secteur (`SPEC-CALC-07` cas limite 9).
 * Placeholders : `{nom}`, `{secteur}`, `{secteurDemande}`.
 */
export const GABARIT_AUTRE_SECTEUR =
  "Le trajet conseillé {nom} se situe dans un autre secteur ({secteur}) : aucune variante du secteur demandé ({secteurDemande}) n'était disponible." as const;

/**
 * Écart de distance en mode suggestion (`SPEC-CALC-07` cas limite 10).
 * Placeholders : `{distance}`, `{min}`, `{max}`.
 */
export const GABARIT_ECART_SUGGESTION =
  'En mode suggestion, la distance du trajet conseillé ({distance} km) sort de la fourchette demandée ({min}–{max} km).' as const;

/**
 * Écart de durée en mode suggestion (`SPEC-CALC-07` cas limite 10).
 * Placeholders : `{duree}`, `{min}`, `{max}`.
 */
export const GABARIT_ECART_SUGGESTION_DUREE =
  'En mode suggestion, la durée du trajet conseillé ({duree} min) sort de la fourchette demandée ({min}–{max} min).' as const;

/**
 * Mention indicative rattachée à un sentier non calibré.
 * Placeholders : `{sentier}`, `{mention}`.
 */
export const GABARIT_SENTIER_NON_CALIBRE = 'Sentier {sentier} ({mention})' as const;

/**
 * Remplace les `{cle}` d'un gabarit par les valeurs fournies.
 *
 * @param gabarit - Phrase type avec placeholders.
 * @param valeurs - Couples clé → texte de substitution (non muté).
 * @returns La phrase renseignée.
 */
export function appliquerGabarit(
  gabarit: string,
  valeurs: Readonly<Record<string, string>>,
): string {
  let texte = gabarit;
  for (const [cle, valeur] of Object.entries(valeurs)) {
    texte = texte.split(`{${cle}}`).join(valeur);
  }
  return texte;
}
