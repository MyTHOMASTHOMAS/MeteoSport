/**
 * [SRV-DOM-037] Verdict `favorable` / `defavorable` / `a_risque` : valeur
 * la plus grave des critères, vigilance majeure, sentiers fermés, données
 * manquantes ⇒ « verdict incomplet » (`SPEC-CALC-06`, `R-07`, `R-08`,
 * `R-19`, `ADR-008`).
 *
 * @packageDocumentation
 */
import {
  ISSUE_REGLE_NON_EVALUABLE,
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  type NiveauVerdict,
} from "@meteosport/shared/constants/verdict.constants.js";

import type { ContexteCalcul } from "./calculation-context.types.js";
import type {
  CritereVerdict,
  ResultatVerdict,
} from "./calculation-engines.types.js";
import {
  assemblerResultatVerdict,
  criteresEtatsSentiers,
} from "./verdict-assemble.helper.js";
import {
  evaluerLignesHoraires,
  evaluerPluieRecente,
  isPrevisionPassageAbsente,
} from "./verdict-criteria.helper.js";
import {
  lireEtatsSentiers,
  lireGrilleGenerale,
  lirePassagesVerdict,
  lireReglesPropres,
  maxSeverite,
  type EtatSentierVerdict,
  type PassageVerdict,
} from "./verdict-context.helper.js";
import { traiterVigilances } from "./verdict-vigilance.helper.js";

/**
 * Évalue grille + règles propres sur tous les passages.
 *
 * @param contexte - Contexte.
 * @param passages - Passages.
 * @param etats - États.
 * @returns Critères horaires et index zones.
 */
function evaluerPassages(
  contexte: Readonly<ContexteCalcul>,
  passages: readonly PassageVerdict[],
  etats: readonly EtatSentierVerdict[],
): {
  readonly criteres: CritereVerdict[];
  readonly zones: string[];
  readonly sentierParZone: Record<string, string>;
} {
  const grille = lireGrilleGenerale(contexte);
  const reglesPropres = lireReglesPropres(contexte);
  const sourcesPrevisions = (contexte as Readonly<Record<string, unknown>>)
    .sourcesPrevisions as Readonly<Record<string, unknown>> | undefined;
  const criteres: CritereVerdict[] = [];
  const zones = new Set<string>();
  const sentierParZone: Record<string, string> = {};

  for (const passage of passages) {
    if (typeof passage.zone === "string") {
      zones.add(passage.zone);
      if (typeof passage.sentier === "string") {
        sentierParZone[passage.zone] = passage.sentier;
      }
    }
    const previsionAbsente = isPrevisionPassageAbsente(
      passage,
      sourcesPrevisions,
    );
    criteres.push(
      ...evaluerLignesHoraires(grille, passage, { previsionAbsente }),
    );
    const sentier = passage.sentier;
    const etat = etats.find((e) => e.sentier === sentier);
    if (etat?.estPilote !== true || typeof sentier !== "string") {
      continue;
    }
    const propres = reglesPropres.filter((r) => r.sentier === sentier);
    criteres.push(
      ...evaluerLignesHoraires(propres, passage, {
        previsionAbsente,
        sentierFiltre: sentier,
        estReglePropre: true,
      }),
    );
  }
  return { criteres, zones: [...zones], sentierParZone };
}

/** Entrée regroupée pour l'évaluation pluie récente (arité ≤ 4). */
interface EntreePluiesRecentes {
  readonly contexte: Readonly<ContexteCalcul>;
  readonly passages: readonly PassageVerdict[];
  readonly etats: readonly EtatSentierVerdict[];
  readonly zones: readonly string[];
  readonly sentierParZone: Readonly<Record<string, string>>;
}

/**
 * Évalue la pluie récente (grille + règles propres pilotes).
 *
 * @param entree - Contexte, passages, états et zones.
 * @returns Critères pluie récente.
 */
function evaluerToutesPluiesRecentes(
  entree: Readonly<EntreePluiesRecentes>,
): CritereVerdict[] {
  const { contexte, passages, etats, zones, sentierParZone } = entree;
  const grille = lireGrilleGenerale(contexte);
  const reglesPropres = lireReglesPropres(contexte);
  const criteres = [
    ...evaluerPluieRecente(grille, zones, contexte, { sentierParZone }),
  ];
  for (const etat of etats) {
    if (etat.estPilote !== true) continue;
    const propres = reglesPropres.filter((r) => r.sentier === etat.sentier);
    const zonesSentier = passages
      .filter((p) => p.sentier === etat.sentier && typeof p.zone === "string")
      .map((p) => String(p.zone));
    criteres.push(
      ...evaluerPluieRecente(propres, zonesSentier, contexte, {
        sentierParZone,
        estReglePropre: true,
        sentierFiltre: etat.sentier,
      }),
    );
  }
  return criteres;
}

/**
 * Agrège le niveau global.
 *
 * @param criteres - Critères.
 * @param plancher - Plancher.
 * @returns Verdict et drapeau incomplet.
 */
function agregerVerdict(
  criteres: readonly CritereVerdict[],
  plancher: NiveauVerdict,
): { readonly verdict: NiveauVerdict; readonly incomplet: boolean } {
  let verdict: NiveauVerdict = plancher;
  let isIncomplet = false;
  for (const c of criteres) {
    if (
      c.issue === ISSUE_REGLE_NON_EVALUABLE ||
      c.statut === ISSUE_REGLE_NON_EVALUABLE
    ) {
      isIncomplet = true;
      verdict = maxSeverite(verdict, VERDICT_DEFAVORABLE);
      continue;
    }
    if (c.niveau === VERDICT_A_RISQUE || c.niveau === VERDICT_DEFAVORABLE) {
      verdict = maxSeverite(verdict, c.niveau);
    }
  }
  return { verdict, incomplet: isIncomplet };
}

/**
 * Calcule le verdict d'un itinéraire.
 *
 * @param contexte - Passages, états, vigilances, grilles injectées.
 * @returns Verdict, critères, alertes et mentions.
 * @throws Ne lève pas.
 */
export function calculerVerdict(
  contexte: Readonly<ContexteCalcul>,
): ResultatVerdict {
  const passages = lirePassagesVerdict(contexte);
  const etats = lireEtatsSentiers(contexte);
  const evalues = evaluerPassages(contexte, passages, etats);
  const criteres: CritereVerdict[] = [
    ...criteresEtatsSentiers(etats),
    ...evalues.criteres,
    ...evaluerToutesPluiesRecentes({
      contexte,
      passages,
      etats,
      zones: evalues.zones,
      sentierParZone: evalues.sentierParZone,
    }),
  ];

  const vig = traiterVigilances(contexte);
  criteres.push(...vig.criteres);

  const agregat = agregerVerdict(criteres, vig.plancher);
  return assemblerResultatVerdict({
    verdict: agregat.verdict,
    criteres,
    verdictIncomplet: agregat.incomplet || vig.incomplet,
    etats,
    passages,
    alertes: vig.alertes,
    messages: vig.messages,
  });
}
