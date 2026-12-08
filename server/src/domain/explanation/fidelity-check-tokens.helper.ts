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
  const jetons = [...jetonsAplatis(faits), ...jetonsStructures(faits)].filter(
    (j): j is Jeton => typeof j[0] === "string" && j[0].length > 0,
  );
  const obligatoires = [
    ...jetons.map(([valeur]) => valeur),
    ...mentionsObligatoires(faits),
  ];
  const nomsFaits = new Set(
    jetons.filter(([, estNom]) => estNom).map(([valeur]) => valeur),
  );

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

/** Jeton candidat : valeur et indicateur « nom présent dans les faits ». */
type Jeton = readonly [string, boolean];

/** Jeton candidat avant filtrage des valeurs absentes ou vides. */
type JetonBrut = readonly [string | undefined, boolean];

/**
 * Valeur optionnelle des faits, retenue comme sous-chaîne obligatoire et nom.
 *
 * @param valeur - Chaîne optionnelle.
 * @returns Jeton brut.
 */
function nom(valeur: string | undefined): JetonBrut {
  return [valeur, true];
}

/**
 * Jetons des champs aplatis des faits.
 *
 * @param faits - Faits.
 * @returns Jetons bruts, dans l'ordre des champs.
 */
function jetonsAplatis(
  faits: Readonly<FaitsExplication>,
): readonly JetonBrut[] {
  const base = [
    faits.verdict,
    faits.zone,
    faits.nomZone,
    faits.critere,
    faits.heure,
    faits.passage,
    faits.sentier,
    faits.dateForcage,
    faits.secteurDemande,
  ].map(nom);
  if (typeof faits.conseille === "string") {
    return [...base, nom(faits.conseille)];
  }
  if (faits.conseille !== null && typeof faits.conseille === "object") {
    return [...base, nom(faits.conseille.nom), nom(faits.conseille.secteur)];
  }
  return base;
}

/**
 * Jetons des structures des faits (vigilances, critères, manquants, sentiers).
 *
 * @param faits - Faits.
 * @returns Jetons bruts ; « forçage » est obligatoire sans être un nom.
 */
function jetonsStructures(
  faits: Readonly<FaitsExplication>,
): readonly JetonBrut[] {
  return [
    ...(faits.vigilances ?? []).flatMap((v) => [v.commune, v.niveau].map(nom)),
    ...(faits.criteres ?? []).flatMap((c) =>
      [c.nom, c.zone, c.heure, c.passage, c.valeur, c.sentier, c.commune].map(
        nom,
      ),
    ),
    ...(faits.donneesManquantes ?? []).map(nom),
    ...(faits.sentiersNonPilotes ?? []).map(nom),
    ...(faits.sentiersEvites ?? []).flatMap((s): JetonBrut[] => [
      ...[s.nom, s.dateForcage, s.dateFermeture, s.regle, s.heure].map(nom),
      ...(s.raison === "ferme_forcage" ? [["forçage", false] as const] : []),
    ]),
  ];
}

/**
 * Mentions obligatoires (verdict incomplet, indicatif non calibré).
 *
 * @param faits - Faits.
 * @returns Gabarits à retrouver dans le texte.
 */
function mentionsObligatoires(
  faits: Readonly<FaitsExplication>,
): readonly string[] {
  const nonCalibre =
    faits.mentionNonCalibre === true ||
    (faits.sentiersNonPilotes ?? []).length > 0;
  return [
    ...(faits.incomplet === true ? [GABARIT_VERDICT_INCOMPLET] : []),
    ...(nonCalibre ? [GABARIT_INDICATIF_NON_CALIBRE] : []),
  ];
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
