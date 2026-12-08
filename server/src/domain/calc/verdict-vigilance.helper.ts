/**
 * @pendingAudit Découpe de `verdict.engine.ts` (`SPEC-ARCH-07`) :
 * vigilances majeures, source indisponible et plancher de verdict
 * (`SPEC-CALC-06` cas limites 5 et 9, `R-19`).
 *
 * @packageDocumentation
 */
import {
  ISSUE_REGLE_DECLENCHEE,
  ISSUE_REGLE_NON_EVALUABLE,
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

import type { ContexteCalcul } from "./calculation-context.types.js";
import type {
  AlertePrioritaireVerdict,
  CritereVerdict,
} from "./calculation-engines.types.js";
import { lireCommunesTraversees } from "./verdict-context.helper.js";

/** Résultat du traitement des vigilances. */
export interface ResultatVigilancesVerdict {
  readonly alertes: readonly AlertePrioritaireVerdict[];
  readonly criteres: readonly CritereVerdict[];
  readonly plancher: NiveauVerdict;
  readonly incomplet: boolean;
  readonly messages: readonly string[];
}

/**
 * Indique si la source des vigilances est absente ou périmée.
 *
 * @param source - Métadonnées source.
 * @param vigilances - Liste ou `null`.
 * @returns `true` si non exploitable.
 */
function isSourceVigilanceAbsente(
  source: Readonly<{ etat?: string; fraiche?: boolean }> | null | undefined,
  vigilances: readonly unknown[] | null | undefined,
): boolean {
  if (source === null || vigilances === null) {
    return true;
  }
  if (source === undefined) {
    return false;
  }
  if (source.fraiche === false) {
    return true;
  }
  const etat = String(source.etat ?? "").toLowerCase();
  return etat === "perimee" || etat === "périmée" || etat === "indisponible";
}

/**
 * Convertit une valeur scalaire en texte ; tout autre valeur donne le défaut.
 *
 * @param valeur - Valeur lue dans le contexte.
 * @param defaut - Texte si la valeur n'est ni chaîne ni nombre.
 * @returns Le texte.
 */
function texteOuDefaut(valeur: unknown, defaut: string): string {
  if (typeof valeur === "string") return valeur;
  if (typeof valeur === "number") return String(valeur);
  return defaut;
}

/**
 * Traite les vigilances officielles du contexte.
 *
 * @param contexte - Contexte de calcul.
 * @returns Alertes, critères, plancher et messages.
 */
export function traiterVigilances(
  contexte: Readonly<ContexteCalcul>,
): ResultatVigilancesVerdict {
  const communes = lireCommunesTraversees(contexte);
  const source = (contexte as Readonly<Record<string, unknown>>)
    .sourceVigilances as
    Readonly<{ etat?: string; fraiche?: boolean }> | null | undefined;
  const vigilances = (contexte as Readonly<Record<string, unknown>>)
    .vigilances as
    readonly Readonly<Record<string, unknown>>[] | null | undefined;

  if (isSourceVigilanceAbsente(source, vigilances)) {
    const noms = communes.length > 0 ? communes.join(", ") : "parcours";
    const message =
      `Source des vigilances indisponible ou périmée pour ${noms} : ` +
      `consultez les bulletins officiels ; l'absence de vigilance n'est pas confirmée.`;
    return {
      alertes: [],
      criteres: [
        {
          libelle: "vigilance officielle",
          issue: ISSUE_REGLE_NON_EVALUABLE,
          statut: ISSUE_REGLE_NON_EVALUABLE,
          commune: noms,
        },
      ],
      plancher: VERDICT_DEFAVORABLE,
      incomplet: true,
      messages: [message],
    };
  }

  const alertes: AlertePrioritaireVerdict[] = [];
  const criteres: CritereVerdict[] = [];
  let plancher: NiveauVerdict = VERDICT_FAVORABLE;
  for (const v of vigilances ?? []) {
    const commune = texteOuDefaut(v.commune, "");
    const niveau = texteOuDefaut(v.niveau, "");
    if (communes.length > 0 && !communes.includes(commune)) {
      continue;
    }
    if (v.majeure !== true) continue;
    plancher = VERDICT_A_RISQUE;
    alertes.push({
      libelle: `vigilance ${niveau || "majeure"} ${commune}`,
      commune,
      niveau,
      majeure: true,
      prioritaire: true,
    });
    criteres.push({
      libelle: `vigilance ${niveau || "majeure"}`,
      commune,
      niveau: VERDICT_A_RISQUE,
      issue: ISSUE_REGLE_DECLENCHEE,
      statut: ISSUE_REGLE_DECLENCHEE,
    });
  }
  return { alertes, criteres, plancher, incomplet: false, messages: [] };
}
