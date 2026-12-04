/**
 * Diagnostic des contraintes bloquantes lors d'une suggestion de trace sans
 * résultat dans la plage cible (`SPEC-TRAIL-03`, `SPEC-TRAIL-04` AC-4).
 *
 * @pendingAudit Sous-module interne extrait pour maintenir `route-suggestion.engine.ts`
 *   sous le plafond de 300 lignes (`SPEC-ARCH-07`, `SPEC-ARCH-10`).
 * @packageDocumentation
 */
import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  type ContrainteBloquante,
} from "@meteosport/shared/constants/trail.constants.js";

import type { EntreeSuggestionTrace } from "./trail-graph.types.js";

/** Fonction d'exploration injectée pour tester la faisabilité sous filtres. */
export type TestFaisabilitePlage = (params: {
  readonly deniveleAccepteM: number | null;
  readonly difficulteMaximale: string | null;
  readonly sansBorneMax?: boolean;
}) => boolean;

/**
 * Détermine les contraintes bloquantes lorsqu'une trace proche existe.
 *
 * @param ctx - Contexte d'évaluation des filtres.
 * @returns Liste des contraintes bloquantes.
 */
function contraintesAvecTraceProche(ctx: {
  readonly contraintePlage: ContrainteBloquante;
  readonly deniv: number | null;
  readonly diff: string | null;
  readonly okSansDeniv: boolean;
  readonly okSansDiff: boolean;
  readonly okSansFiltres: boolean;
}): readonly ContrainteBloquante[] {
  const contraintes: ContrainteBloquante[] = [ctx.contraintePlage];
  if (ctx.okSansDeniv) {
    contraintes.push(CONTRAINTE_DENIVELE_ACCEPTE);
  }
  if (ctx.okSansDiff) {
    contraintes.push(CONTRAINTE_DIFFICULTE_MAXIMALE);
  }
  if (!ctx.okSansDeniv && !ctx.okSansDiff && ctx.okSansFiltres) {
    if (ctx.deniv !== null) {
      contraintes.push(CONTRAINTE_DENIVELE_ACCEPTE);
    }
    if (ctx.diff !== null) {
      contraintes.push(CONTRAINTE_DIFFICULTE_MAXIMALE);
    }
  }
  return Object.freeze(contraintes);
}

/**
 * Détermine les contraintes bloquantes lorsqu'aucune trace proche n'existe.
 *
 * @param ctx - Contexte d'évaluation des filtres.
 * @returns Liste des contraintes bloquantes.
 */
function contraintesSansTraceProche(ctx: {
  readonly contraintePlage: ContrainteBloquante;
  readonly deniv: number | null;
  readonly diff: string | null;
  readonly okSansDeniv: boolean;
  readonly okSansDiff: boolean;
  readonly okSansFiltres: boolean;
  readonly existeAvecDiffSeule: boolean;
}): readonly ContrainteBloquante[] {
  if (ctx.okSansDeniv) {
    return Object.freeze([CONTRAINTE_DENIVELE_ACCEPTE]);
  }
  if (ctx.okSansDiff) {
    return Object.freeze([CONTRAINTE_DIFFICULTE_MAXIMALE]);
  }
  const contraintes: ContrainteBloquante[] = [];
  if (!ctx.okSansFiltres || ctx.existeAvecDiffSeule) {
    contraintes.push(ctx.contraintePlage);
  }
  if (ctx.deniv !== null) {
    contraintes.push(CONTRAINTE_DENIVELE_ACCEPTE);
  }
  if (ctx.diff !== null) {
    contraintes.push(CONTRAINTE_DIFFICULTE_MAXIMALE);
  }
  return Object.freeze(contraintes);
}

/**
 * Détermine l'ensemble des contraintes bloquantes lorsqu'aucune trace n'a
 * été trouvée dans la plage (`SPEC-TRAIL-03`, `SPEC-TRAIL-04` AC-4).
 *
 * @param params - Entrée de suggestion, contrainte de plage et testeur de faisabilité.
 * @returns Liste figée des contraintes bloquantes.
 */
export function determinerContraintesSuggestion(params: {
  readonly entree: Readonly<EntreeSuggestionTrace>;
  readonly contraintePlage: ContrainteBloquante;
  readonly aTraceProche: boolean;
  readonly existeDansPlage: TestFaisabilitePlage;
}): readonly ContrainteBloquante[] {
  const { entree, contraintePlage, aTraceProche, existeDansPlage } = params;
  const deniv = entree.deniveleAccepteM ?? null;
  const diff = entree.difficulteMaximale ?? null;
  const okSansDeniv =
    deniv !== null &&
    existeDansPlage({ deniveleAccepteM: null, difficulteMaximale: diff });
  const okSansDiff =
    diff !== null &&
    existeDansPlage({ deniveleAccepteM: deniv, difficulteMaximale: null });
  const okSansFiltres =
    (deniv !== null || diff !== null) &&
    existeDansPlage({ deniveleAccepteM: null, difficulteMaximale: null });

  if (aTraceProche) {
    return contraintesAvecTraceProche({
      contraintePlage,
      deniv,
      diff,
      okSansDeniv,
      okSansDiff,
      okSansFiltres,
    });
  }
  const existeAvecDiffSeule =
    okSansFiltres &&
    existeDansPlage({
      deniveleAccepteM: null,
      difficulteMaximale: diff,
      sansBorneMax: true,
    });
  return contraintesSansTraceProche({
    contraintePlage,
    deniv,
    diff,
    okSansDeniv,
    okSansDiff,
    okSansFiltres,
    existeAvecDiffSeule,
  });
}
