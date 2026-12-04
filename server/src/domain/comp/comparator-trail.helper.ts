/**
 * @pendingAudit Découpe de `comparator.engine.ts` pour respecter le plafond de
 * 300 lignes physiques, `CC <= 10` et `profondeur <= 3` (`SPEC-ARCH-07`,
 * `ADR-012`).
 *
 * Fonctions pures communes et évaluation de l'activité trail pour le
 * comparateur (`SPEC-COMP-01`..`03`, `R-19`, `R-07`).
 *
 * @packageDocumentation
 */

import type { CriterePeche } from "@meteosport/shared/constants/fishing.constants.js";
import { ACTIVITE_TRAIL } from "@meteosport/shared/constants/sport.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";
import type {
  CandidatSentierComparateur,
  EntreeComparateur,
  EvaluationActiviteComparateur,
} from "./comparator.types.js";

/** Pénalité par critère défavorable dans le score de repli (0..100). */
const PENALITE_CRITERE = 25;

/** Score maximal sur 100. */
const SCORE_MAX = 100;

/** Durée par défaut d'un créneau comparateur en minutes. */
const DUREE_DEFAUT_MINUTES = 120;

/** Candidat normalisé et scoré pour le classement interne. */
export interface CandidatScore {
  readonly id: string;
  readonly nom: string;
  readonly distanceKm: number;
  readonly score: number;
  readonly verdict: NiveauVerdict;
  readonly incomplet: boolean;
  readonly critereDefavorableEtabli: boolean;
  readonly criteresNonEvaluables: readonly string[];
  readonly criteresRetires: readonly CriterePeche[];
}

/**
 * Trie et déduplique des textes de façon déterministe.
 *
 * @param valeurs - Valeurs.
 * @returns Valeur de type `readonly string[]`.
 */
export function trierTextesUniques(
  valeurs: readonly string[],
): readonly string[] {
  return Object.freeze(
    Array.from(new Set(valeurs)).sort((a, b) => a.localeCompare(b)),
  );
}

/**
 * Trie et déduplique des critères pêche de façon déterministe.
 *
 * @param valeurs - Valeurs.
 * @returns Valeur de type `readonly CriterePeche[]`.
 */
export function trierCriteresUniques(
  valeurs: readonly CriterePeche[],
): readonly CriterePeche[] {
  return Object.freeze(
    Array.from(new Set(valeurs)).sort((a, b) => a.localeCompare(b)),
  );
}

/**
 * Résout la distance en kilomètres depuis km ou mètres.
 *
 * @param distanceKm - Distance km.
 * @param metres - Metres.
 * @returns Valeur de type `number`.
 */
export function resoudreDistanceKm(
  distanceKm: number | undefined,
  metres: number | undefined,
): number {
  if (typeof distanceKm === "number" && Number.isFinite(distanceKm)) {
    return Math.max(0, distanceKm);
  }
  if (typeof metres === "number" && Number.isFinite(metres)) {
    return Math.max(0, metres / 1000);
  }
  return 0;
}

/**
 * Calcule le score d'un candidat (0..100).
 *
 * @param scoreExplicite - Score explicite.
 * @param verdict - Verdict.
 * @param nbDefavorables - Nb defavorables.
 * @returns Valeur de type `number`.
 */
export function calculerScoreCandidat(
  scoreExplicite: number | null | undefined,
  verdict: NiveauVerdict,
  nbDefavorables: number | undefined,
): number {
  if (typeof scoreExplicite === "number" && Number.isFinite(scoreExplicite)) {
    return Math.max(0, Math.min(SCORE_MAX, scoreExplicite));
  }
  if (verdict === VERDICT_A_RISQUE) {
    return 0;
  }
  const nb =
    typeof nbDefavorables === "number" ? Math.max(0, nbDefavorables) : 0;
  return Math.max(0, SCORE_MAX - PENALITE_CRITERE * nb);
}

/**
 * Comparateur déterministe de candidats (score desc, distance asc, id asc).
 *
 * @param a - A.
 * @param b - B.
 * @returns Valeur de type `number`.
 */
export function comparerCandidats(a: CandidatScore, b: CandidatScore): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  if (a.distanceKm !== b.distanceKm) {
    return a.distanceKm - b.distanceKm;
  }
  return a.id.localeCompare(b.id);
}

function estSentierDefavorableEtabli(c: CandidatScore): boolean {
  if (c.verdict === VERDICT_A_RISQUE) {
    return true;
  }
  if (c.verdict !== VERDICT_DEFAVORABLE) {
    return false;
  }
  return c.critereDefavorableEtabli || !c.incomplet;
}

/**
 * Résout le jour civil `YYYY-MM-DD` depuis l'entrée sans horloge système.
 *
 * @param entree - Entree.
 * @returns Valeur de type `string`.
 */
export function resoudreJourComparateur(entree: EntreeComparateur): string {
  if (
    typeof entree.jour === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(entree.jour)
  ) {
    return entree.jour;
  }
  if (entree.now instanceof Date && Number.isFinite(entree.now.getTime())) {
    return entree.now.toISOString().slice(0, 10);
  }
  if (typeof entree.now === "string" && /^\d{4}-\d{2}-\d{2}/.test(entree.now)) {
    return entree.now.slice(0, 10);
  }
  return "1970-01-01";
}

/**
 * Résout le créneau évalué `[debut, fin]` du comparateur.
 *
 * @param entree - Entree.
 * @param jour - Jour.
 * @returns Valeur de type `{ readonly debut: string; readonly fin: string }`.
 */
export function resoudreCreneauComparateur(
  entree: EntreeComparateur,
  jour: string,
): { readonly debut: string; readonly fin: string } {
  if (entree.creneau) {
    return Object.freeze({
      debut: entree.creneau.debut,
      fin: entree.creneau.fin,
    });
  }
  const duree =
    typeof entree.dureeMinutes === "number" && entree.dureeMinutes > 0
      ? entree.dureeMinutes
      : DUREE_DEFAUT_MINUTES;
  const debutIso = `${jour}T09:00:00.000+04:00`;
  const debutMs = Date.parse(debutIso);
  const finReunionMs = debutMs + duree * 60_000 + 4 * 3_600_000;
  const finIso = `${new Date(finReunionMs).toISOString().slice(0, 23)}+04:00`;
  return Object.freeze({
    debut: debutIso,
    fin: finIso,
  });
}

/**
 * Construit une évaluation non évaluable (sources indisponibles ou ensemble vide).
 *
 * @param args - Args.
 * @returns Valeur de type `EvaluationActiviteComparateur`.
 */
export function creerEvaluationNonEvaluable(args: {
  readonly activite: "trail" | "peche";
  readonly motif: string;
  readonly criteresRetires?: readonly CriterePeche[];
  readonly criteresNonEvaluables?: readonly string[];
}): EvaluationActiviteComparateur {
  return Object.freeze({
    activite: args.activite,
    evaluable: false,
    score: null,
    verdict: null,
    incomplet: true,
    defavorableEtabli: false,
    meilleurCandidat: null,
    justification: Object.freeze([args.motif]),
    criteresRetires: trierCriteresUniques(args.criteresRetires ?? []),
    criteresNonEvaluables: trierTextesUniques(args.criteresNonEvaluables ?? []),
  });
}

/**
 * Évalue l'activité trail à partir des sentiers du panel pilote proches.
 *
 * @param sentiers - Sentiers.
 * @param isVigilanceActive - Vigilance active.
 * @returns Valeur de type `EvaluationActiviteComparateur`.
 */
export function evaluerActiviteTrail(
  sentiers: readonly CandidatSentierComparateur[],
  isVigilanceActive: boolean,
): EvaluationActiviteComparateur {
  const evaluables = sentiers
    .filter((s) => s.evaluable !== false)
    .map((s): CandidatScore => {
      const verdict = s.verdict ?? VERDICT_FAVORABLE;
      return {
        id: s.id,
        nom: s.nom ?? s.id,
        distanceKm: resoudreDistanceKm(s.distanceKm, s.longueurM),
        score: calculerScoreCandidat(
          s.score,
          verdict,
          s.nbCriteresDefavorables,
        ),
        verdict,
        incomplet: s.incomplet === true,
        critereDefavorableEtabli: s.critereDefavorableEtabli === true,
        criteresNonEvaluables: s.criteresNonEvaluables ?? [],
        criteresRetires: [],
      };
    })
    .sort(comparerCandidats);

  const meilleur = evaluables[0];
  if (!meilleur) {
    return creerEvaluationNonEvaluable({
      activite: ACTIVITE_TRAIL,
      motif: "Évaluation trail impossible : aucune source exploitable.",
    });
  }

  const tousRisque = evaluables.every((c) => c.verdict === VERDICT_A_RISQUE);
  const tousDefOuRisque = evaluables.every(
    (c) => c.verdict === VERDICT_DEFAVORABLE || c.verdict === VERDICT_A_RISQUE,
  );
  const defavorableEtabli = evaluables.every(estSentierDefavorableEtabli);
  const incomplet = evaluables.some(
    (c) => c.incomplet || c.criteresNonEvaluables.length > 0,
  );
  const criteresNonEvaluables = trierTextesUniques(
    evaluables.flatMap((c) => c.criteresNonEvaluables),
  );

  let verdict: NiveauVerdict = VERDICT_FAVORABLE;
  if (tousRisque) {
    verdict = VERDICT_A_RISQUE;
  } else if (tousDefOuRisque) {
    verdict = VERDICT_DEFAVORABLE;
  } else if (isVigilanceActive) {
    verdict = VERDICT_A_RISQUE;
  }

  const justification = [
    `Score trail ${meilleur.score}/100 sur ${evaluables.length} sentier(s) pilote(s) proche(s).`,
    ...(incomplet ? ["Verdict trail incomplet sur certains critères."] : []),
  ];

  return Object.freeze({
    activite: ACTIVITE_TRAIL,
    evaluable: true,
    score: meilleur.score,
    verdict,
    incomplet,
    defavorableEtabli,
    meilleurCandidat: null,
    justification: Object.freeze(justification),
    criteresRetires: Object.freeze([]),
    criteresNonEvaluables,
  });
}
