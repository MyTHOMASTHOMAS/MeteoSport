/**
 * @pendingAudit Règle ajoutée au domaine météo pour `CASE-METEO-24` ; à
 * inscrire à l'inventaire des signatures du domaine (`signature-server-domain`).
 *
 * Durée de conservation de l'historique des pluies face aux périodes de cumul
 * qui l'utilisent (`SPEC-METEO-05` AC-6, `R-10`, `P-21`) : une conservation
 * plus courte qu'une période de cumul rendrait ce cumul toujours indisponible.
 *
 * @packageDocumentation
 */

/** Clé du catalogue : durée de conservation des pluies, en heures. */
export const CLE_CONSERVATION_PLUIES_H = "METEO.duree_conservation_pluies_h";

/** Clé du catalogue : fenêtre des pluies récentes (verdict, clarté de l'eau). */
export const CLE_FENETRE_PLUIES_RECENTES_H = "CALC.fenetre_pluies_recentes_h";

/**
 * Période d'un critère de cumul de pluie, en heures (`periodeHeures`,
 * `periode.dureeHeures` ou donnée `cumul<N>h`) ; `null` pour un critère
 * évalué à l'heure de passage.
 *
 * @param cond - Condition du critère.
 * @returns La période, ou `null`.
 */
export function periodeCumulCritere(
  cond: Readonly<Record<string, unknown>>,
): number | null {
  const periode = cond["periode"] as { dureeHeures?: unknown } | undefined;
  const brut = cond["periodeHeures"] ?? periode?.dureeHeures;
  if (typeof brut === "number" && brut > 0) {
    return brut;
  }
  const donnee = typeof cond["donnee"] === "string" ? cond["donnee"] : "";
  const motif = /^cumul(\d+)h$/u.exec(donnee);
  return motif ? Number(motif[1]) : null;
}

/**
 * Plus longue période de cumul parmi des critères de sentiers.
 *
 * @param conditions - Conditions des critères enregistrés.
 * @returns La période la plus longue en heures, ou `null` sans critère de cumul.
 */
export function periodeMaxCriteres(
  conditions: readonly Readonly<Record<string, unknown>>[],
): number | null {
  let max: number | null = null;
  for (const c of conditions) {
    const p = periodeCumulCritere(c);
    if (p !== null && (max === null || p > max)) {
      max = p;
    }
  }
  return max;
}

/** Réglages comparés par le contrôle. */
export interface ReglagesConservationPluies {
  /** Durée de conservation des pluies (h). */
  readonly conservationHeures: number;
  /** Fenêtre des pluies récentes du verdict et de la clarté (h). */
  readonly fenetreHeures: number | null;
  /** Plus longue période des critères des sentiers (h). */
  readonly periodeMaxCriteresHeures: number | null;
}

/**
 * Vérifie que la conservation couvre chaque période de cumul.
 *
 * @param reglages - Conservation, fenêtre et période maximale des critères.
 * @returns Motif du refus nommant la conservation, la période trop longue et
 * ce qui l'utilise, ou `null` si les réglages sont cohérents.
 */
export function controlerConservationPluies(
  reglages: Readonly<ReglagesConservationPluies>,
): string | null {
  const { conservationHeures, fenetreHeures, periodeMaxCriteresHeures } =
    reglages;
  const usages: { readonly periode: number | null; readonly usage: string }[] =
    [
      {
        periode: fenetreHeures,
        usage:
          "la fenêtre des pluies récentes du verdict et de la clarté de l'eau",
      },
      {
        periode: periodeMaxCriteresHeures,
        usage: "un critère de sécurité d'un sentier",
      },
    ];
  for (const { periode, usage } of usages) {
    if (periode !== null && periode > conservationHeures) {
      return (
        `Durée de conservation des pluies (${String(conservationHeures)} h) ` +
        `plus courte que la période de ${String(periode)} h utilisée par ${usage}.`
      );
    }
  }
  return null;
}
