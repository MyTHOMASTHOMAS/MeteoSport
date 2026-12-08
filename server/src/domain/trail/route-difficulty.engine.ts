/**
 * [SRV-DOM-047] Détermination de la difficulté d'un parcours à partir des
 * cotations officielles des sentiers empruntés (`SPEC-TRAIL-06`, `REQ-006`,
 * `R-20`, `ADR-007`).
 *
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

/** Valeur retournée pour un parcours dont aucun sentier n'est coté. */
export const DIFFICULTE_NON_RENSEIGNEE = "non_renseignee" as const;

/** Valeur retournée sur un passage dont le sentier est sans cotation. */
export const COTATION_NON_RENSEIGNEE = "cotation_non_renseignee" as const;

/** Mention indicative exigée par `SPEC-TRAIL-06` AC-1. */
export const MENTION_DIFFICULTE_DEDUITE =
  "difficulté déduite de la cotation officielle la plus élevée des sentiers empruntés" as const;

/** Passage d'entrée pour le calcul de difficulté d'un parcours. */
export type PassageEntreeDifficulte = Readonly<{
  sentierId: string;
  cotation?: string | null;
  sens?: string;
  longueurM?: number;
  denivelePositifM?: number;
}>;

/** Entrée du moteur `determinerDifficulteParcours`. */
export type EntreeDifficulteParcours = Readonly<{
  passages: readonly PassageEntreeDifficulte[];
  echelleCotation: readonly string[];
  typeSortie?: string;
  allerRetour?: boolean;
  profil?: unknown;
}>;

/** Passage annoté dans le résultat du calcul de difficulté. */
export type PassageResultatDifficulte = Readonly<{
  sentierId: string;
  sens: string;
  cotation: string;
  cotationAbsente: boolean;
  cotationNonRenseignee: boolean;
}>;

/** Résultat du moteur `determinerDifficulteParcours`. */
export type ResultatDifficulteParcours = Readonly<{
  difficulte: string;
  difficulteGlobale: string;
  passages: readonly PassageResultatDifficulte[];
  sentiersSansCotation: readonly string[];
  calculPartiel: boolean;
  mentionDifficulteDedduite: boolean;
  mention: string | null;
  typeMention: string | null;
  signalement: string | null;
}>;

/**
 * Vérifie si une cotation brute est absente ou explicitement non renseignée.
 *
 * @param cotation - Cotation brute du sentier.
 * @returns `true` si aucune cotation exploitable n'est fournie.
 */
function estCotationAbsente(cotation: string | null | undefined): boolean {
  if (cotation === undefined || cotation === null) {
    return true;
  }
  const nettoye = cotation.trim().toLowerCase();
  if (nettoye.length === 0) {
    return true;
  }
  return (
    nettoye === COTATION_NON_RENSEIGNEE ||
    nettoye === DIFFICULTE_NON_RENSEIGNEE ||
    nettoye === "non renseignée" ||
    nettoye === "cotation non renseignée"
  );
}

/**
 * Compare deux cotations selon l'échelle officielle fournie.
 *
 * @param a - Première cotation.
 * @param b - Deuxième cotation.
 * @param echelle - Échelle ordonnée en ordre croissant.
 * @returns Indice positif si `a > b`.
 */
const ORDRE_COTATION_FR: Readonly<Record<string, number>> = Object.freeze({
  tres_facile: 0,
  "très facile": 0,
  facile: 1,
  moyen: 2,
  moyenne: 2,
  difficile: 3,
  tres_difficile: 4,
  "très difficile": 4,
  extreme: 5,
  extrême: 5,
});

function comparerCotation(
  a: string,
  b: string,
  echelle: readonly string[],
): number {
  const indexA = echelle.indexOf(a);
  const indexB = echelle.indexOf(b);
  if (indexA !== -1 && indexB !== -1) {
    return indexA - indexB;
  }
  if (indexA !== -1) return 1;
  if (indexB !== -1) return -1;
  const rangA = ORDRE_COTATION_FR[a.toLowerCase()];
  const rangB = ORDRE_COTATION_FR[b.toLowerCase()];
  if (rangA !== undefined && rangB !== undefined) {
    return rangA - rangB;
  }
  return a.localeCompare(b);
}

/**
 * Construit les passages annotés et collecte les cotations valides et manquantes.
 *
 * @param passages - Passages d'entrée.
 * @returns Passages annotés, cotations valides et sentiers sans cotation.
 */
function analyserPassages(passages: readonly PassageEntreeDifficulte[]): {
  readonly passagesResultat: readonly PassageResultatDifficulte[];
  readonly cotationsValides: readonly string[];
  readonly sentiersSansCotation: readonly string[];
} {
  const passagesResultat: PassageResultatDifficulte[] = [];
  const cotationsValides: string[] = [];
  const sansCotationSet = new Set<string>();

  for (const passage of passages) {
    const absente = estCotationAbsente(passage.cotation);
    const cotationTexte = absente
      ? COTATION_NON_RENSEIGNEE
      : String(passage.cotation).trim();
    if (absente) {
      sansCotationSet.add(passage.sentierId);
    } else {
      cotationsValides.push(cotationTexte);
    }
    passagesResultat.push(
      Object.freeze({
        sentierId: passage.sentierId,
        sens: passage.sens ?? SENS_PASSAGE_ALLER,
        cotation: cotationTexte,
        cotationAbsente: absente,
        cotationNonRenseignee: absente,
      }),
    );
  }

  return {
    passagesResultat: Object.freeze(passagesResultat),
    cotationsValides: Object.freeze(cotationsValides),
    sentiersSansCotation: Object.freeze([...sansCotationSet]),
  };
}

/**
 * Détermine la difficulté globale d'un parcours à partir des cotations
 * officielles des sentiers empruntés (`SPEC-TRAIL-06`).
 * Le profil utilisateur n'a aucun effet (`R-20`).
 *
 * @param entree - Passages du parcours et échelle de cotation officielle.
 * @returns Difficulté globale, cotations par passage et signalements éventuels.
 */
export function determinerDifficulteParcours(
  entree: EntreeDifficulteParcours,
): ResultatDifficulteParcours {
  const { passagesResultat, cotationsValides, sentiersSansCotation } =
    analyserPassages(entree.passages);

  const aucunCote = cotationsValides.length === 0;
  const allerRetour =
    entree.allerRetour === true ||
    entree.typeSortie === TYPE_SORTIE_ALLER_RETOUR;
  void allerRetour;

  let difficulte: string = DIFFICULTE_NON_RENSEIGNEE;
  if (!aucunCote) {
    difficulte = cotationsValides.reduce((max, courante) =>
      comparerCotation(courante, max, entree.echelleCotation) > 0
        ? courante
        : max,
    );
  }

  const calculPartiel = !aucunCote && sentiersSansCotation.length > 0;
  const mentionDifficulteDedduite = !aucunCote;
  const signalement =
    sentiersSansCotation.length === 0
      ? null
      : calculPartiel
        ? `Calcul partiel : cotation non renseignée pour ${sentiersSansCotation.join(", ")}`
        : "Difficulté non renseignée : aucun sentier du parcours n'est coté";

  return Object.freeze({
    difficulte,
    difficulteGlobale: difficulte,
    passages: passagesResultat,
    sentiersSansCotation,
    calculPartiel,
    mentionDifficulteDedduite,
    mention: mentionDifficulteDedduite ? MENTION_DIFFICULTE_DEDUITE : null,
    typeMention: mentionDifficulteDedduite
      ? calculPartiel
        ? "difficulte_deduite_partielle"
        : "difficulte_deduite"
      : null,
    signalement,
  });
}
