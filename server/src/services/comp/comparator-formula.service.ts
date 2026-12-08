/**
 * @pendingAudit Sous-module extrait pour respecter `SPEC-ARCH-07` (à homologuer
 * dans `tdd/docs/signature/`).
 * Sous-module du service comparateur [SRV-SVC-033] : formule du score
 * comparatif lue dans la table de règles `comparateur` (`ADR-008`,
 * `SPEC-COMP-01`..`03`), avec des valeurs de repli quand aucune table n'est
 * fournie (tests unitaires des services).
 *
 * @packageDocumentation
 */

/** Partie de la table `comparateur` utilisée par le calcul des scores. */
export interface TableFormuleComparateur {
  readonly formuleScoreCandidat: {
    readonly base: number;
    readonly penaliteParCritereDefavorable: number;
    readonly scoreARisque: number;
  };
  readonly pecheDefavorableSous: number;
}

/** Formule résolue du score d'un candidat. */
export interface FormuleScoreComparateur {
  /** Score d'un candidat sans critère défavorable. */
  readonly base: number;
  /** Points retirés par critère défavorable évalué. */
  readonly penalite: number;
  /** Score d'un candidat « à risque ». */
  readonly scoreARisque: number;
  /** Score en dessous duquel un candidat est défavorable. */
  readonly defavorableSous: number;
}

/** Formule de repli, sans table de règles. */
const FORMULE_DEFAUT: FormuleScoreComparateur = Object.freeze({
  base: 100,
  penalite: 25,
  scoreARisque: 0,
  defavorableSous: 40,
});

/**
 * Résout la formule du score depuis la table `comparateur`.
 *
 * @param table - Table de règles validée, si fournie.
 * @returns La formule figée.
 */
export function resoudreFormuleComparateur(
  table: Readonly<TableFormuleComparateur> | undefined,
): FormuleScoreComparateur {
  if (table === undefined) {
    return FORMULE_DEFAUT;
  }
  return Object.freeze({
    base: table.formuleScoreCandidat.base,
    penalite: table.formuleScoreCandidat.penaliteParCritereDefavorable,
    scoreARisque: table.formuleScoreCandidat.scoreARisque,
    defavorableSous: table.pecheDefavorableSous,
  });
}

/**
 * Score d'un candidat : base moins la pénalité de chaque critère défavorable.
 *
 * @param formule - Formule résolue.
 * @param nbDefavorables - Nombre de critères défavorables évalués.
 * @returns Le score, jamais négatif.
 */
export function scoreCandidat(
  formule: FormuleScoreComparateur,
  nbDefavorables: number,
): number {
  return Math.max(0, formule.base - formule.penalite * nbDefavorables);
}
