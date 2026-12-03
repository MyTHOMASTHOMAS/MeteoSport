/**
 * @pendingAudit Découpe de `explanation-writer.engine.ts` (`SPEC-ARCH-07`) :
 * phrases d'itinéraire conseillé (sentiers évités, absence, secteur, écart
 * suggestion) pour `SPEC-CALC-07` cas limites 4, 8, 9 et 10 / `ADR-009`.
 *
 * @packageDocumentation
 */
import type {
  ConseilleDetailFaits,
  FaitsExplication,
  SentierEviteFaits,
} from "./explanation-facts.engine.js";
import {
  appliquerGabarit,
  GABARIT_AUCUNE_ALTERNATIVE,
  GABARIT_AUTRE_SECTEUR,
  GABARIT_ECART_SUGGESTION,
  GABARIT_ECART_SUGGESTION_DUREE,
  GABARIT_EVITE_FERMETURE,
  GABARIT_EVITE_FORCAGE,
  GABARIT_EVITE_REGLE,
  GABARIT_TRAJET_EVITE,
  MOTIF_AUCUNE_ALTERNATIVE_DEFAUT,
} from "./explanation-templates.constants.js";

/**
 * Phrases liées à l'itinéraire conseillé (cas limites 4, 8, 9, 10).
 *
 * @param faits - Faits d'explication.
 * @returns Phrases éventuelles, dans l'ordre ADR-009.
 */
export function phrasesItineraire(
  faits: Readonly<FaitsExplication>,
): readonly string[] {
  const sorties: string[] = [];
  const evites = phraseSentiersEvites(faits);
  if (evites !== null) sorties.push(evites);
  const absence = phraseAbsenceAlternative(faits);
  if (absence !== null) sorties.push(absence);
  const secteur = phraseAutreSecteur(faits);
  if (secteur !== null) sorties.push(secteur);
  const ecart = phraseEcartSuggestion(faits);
  if (ecart !== null) sorties.push(ecart);
  return sorties;
}

/**
 * @param faits - Faits.
 * @returns Phrase sentiers évités ou `null`.
 */
function phraseSentiersEvites(
  faits: Readonly<FaitsExplication>,
): string | null {
  const evites = faits.sentiersEvites ?? [];
  if (evites.length === 0) {
    return null;
  }
  const conseille = nomConseille(faits.conseille) ?? "l'alternative retenue";
  const liste = evites.map((s) => formaterSentierEvite(s)).join(" ; ");
  return appliquerGabarit(GABARIT_TRAJET_EVITE, { conseille, liste });
}

/**
 * @param s - Sentier évité.
 * @returns Fragment textuel (sans auteur / motif R-08).
 */
function formaterSentierEvite(s: SentierEviteFaits): string {
  if (s.raison === "ferme_forcage" && typeof s.dateForcage === "string") {
    return appliquerGabarit(GABARIT_EVITE_FORCAGE, {
      nom: s.nom,
      date: s.dateForcage,
    });
  }
  if (
    (s.raison === "ferme" || s.raison === "fermeture") &&
    typeof s.dateFermeture === "string"
  ) {
    return appliquerGabarit(GABARIT_EVITE_FERMETURE, {
      nom: s.nom,
      date: s.dateFermeture,
    });
  }
  if (typeof s.regle === "string") {
    return appliquerGabarit(GABARIT_EVITE_REGLE, {
      nom: s.nom,
      regle: s.regle,
      heure: s.heure ?? "",
    });
  }
  return s.nom;
}

/**
 * @param faits - Faits.
 * @returns Phrase d'absence d'alternative ou `null`.
 */
function phraseAbsenceAlternative(
  faits: Readonly<FaitsExplication>,
): string | null {
  // Trajet nommé / détaillé → pas d'absence.
  if (faits.conseille !== null && faits.conseille !== undefined) {
    return null;
  }
  // Sans `conseille: null` ni motif → contexte verdict seul (pas cas limite 4).
  if (faits.conseille === undefined && typeof faits.motifAbsence !== "string") {
    return null;
  }
  const motif = faits.motifAbsence ?? MOTIF_AUCUNE_ALTERNATIVE_DEFAUT;
  const texte = motif.endsWith(".") ? motif.slice(0, -1) : motif;
  return appliquerGabarit(GABARIT_AUCUNE_ALTERNATIVE, { motif: texte });
}

/**
 * @param faits - Faits.
 * @returns Phrase autre secteur ou `null`.
 */
function phraseAutreSecteur(faits: Readonly<FaitsExplication>): string | null {
  const c = faits.conseille;
  if (c === null || c === undefined || typeof c === "string") {
    return null;
  }
  const detail = c as ConseilleDetailFaits;
  const secteur = detail.secteur;
  const demande = faits.secteurDemande;
  if (typeof secteur !== "string" || typeof demande !== "string") {
    return null;
  }
  if (secteur === demande) {
    return null;
  }
  return appliquerGabarit(GABARIT_AUTRE_SECTEUR, {
    nom: detail.nom,
    secteur,
    secteurDemande: demande,
  });
}

/**
 * @param faits - Faits.
 * @returns Phrase(s) d'écart suggestion (distance et/ou durée) ou `null`.
 */
function phraseEcartSuggestion(
  faits: Readonly<FaitsExplication>,
): string | null {
  if (faits.modeSuggestion !== true) {
    return null;
  }
  const fragments: string[] = [];
  const distance = phraseEcartDistance(faits);
  if (distance !== null) fragments.push(distance);
  const duree = phraseEcartDuree(faits);
  if (duree !== null) fragments.push(duree);
  if (fragments.length === 0) {
    return null;
  }
  return fragments.join(" ");
}

/**
 * @param faits - Faits.
 * @returns Phrase écart km hors plage, ou `null`.
 */
function phraseEcartDistance(faits: Readonly<FaitsExplication>): string | null {
  const bornes = lireBornesNumeriques(
    faits.fourchetteDemandeeKm,
    faits.distanceConseilleeKm,
  );
  if (bornes === null || !estHorsPlage(bornes.valeur, bornes.min, bornes.max)) {
    return null;
  }
  return appliquerGabarit(GABARIT_ECART_SUGGESTION, {
    distance: String(bornes.valeur),
    min: String(bornes.min),
    max: String(bornes.max),
  });
}

/**
 * @param faits - Faits.
 * @returns Phrase écart durée hors plage, ou `null`.
 */
function phraseEcartDuree(faits: Readonly<FaitsExplication>): string | null {
  const bornes = lireBornesNumeriques(
    faits.fourchetteDemandeeMin,
    faits.dureeConseilleeMin,
  );
  if (bornes === null || !estHorsPlage(bornes.valeur, bornes.min, bornes.max)) {
    return null;
  }
  return appliquerGabarit(GABARIT_ECART_SUGGESTION_DUREE, {
    duree: String(bornes.valeur),
    min: String(bornes.min),
    max: String(bornes.max),
  });
}

/**
 * @param fourchette - Couple [min, max] éventuel.
 * @param valeur - Grandeur mesurée.
 * @returns Bornes typées ou `null` si incomplètes.
 */
function lireBornesNumeriques(
  fourchette: readonly number[] | undefined,
  valeur: number | undefined,
): {
  readonly min: number;
  readonly max: number;
  readonly valeur: number;
} | null {
  if (
    fourchette === undefined ||
    fourchette.length < 2 ||
    typeof valeur !== "number"
  ) {
    return null;
  }
  const min = fourchette[0];
  const max = fourchette[1];
  if (typeof min !== "number" || typeof max !== "number") {
    return null;
  }
  return { min, max, valeur };
}

/**
 * @param valeur - Grandeur observée.
 * @param min - Borne basse demandée.
 * @param max - Borne haute demandée.
 * @returns `true` si hors intervalle fermé.
 */
function estHorsPlage(valeur: number, min: number, max: number): boolean {
  return valeur < min || valeur > max;
}

/**
 * @param conseille - Valeur `conseille` des faits.
 * @returns Nom affichable ou `null`.
 */
function nomConseille(conseille: FaitsExplication["conseille"]): string | null {
  if (typeof conseille === "string") {
    return conseille;
  }
  if (conseille !== null && typeof conseille === "object") {
    return conseille.nom;
  }
  return null;
}
