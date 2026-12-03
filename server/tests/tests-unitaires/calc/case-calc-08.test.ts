/**
 * CASE-CALC-08 — Recalcul du niveau après modification des seuils de
 * paliers VMA injectés, sans modifier le code moteur (SPEC-CALC-02 AC-3,
 * REQ-115, R-20, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : persistance / validation admin → CASE-ADMIN-* ;
 * VMA absente → CASE-CALC-07.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerNiveauUtilisateur` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-032 `user-level.engine`, signature-server-domain.md)
 * - types ← SRV-DOM-030 (`calculation-context.types`, via index calc/)
 */
import { describe, expect, it } from "vitest";

import {
  calculerNiveauUtilisateur,
  type ContexteCalcul,
  type ResultatNiveauUtilisateur,
} from "../../../src/domain/calc/index.js";

/** Données CASE — VMA fixe du profil (13,5 km/h). */
const VMA_UTILISATEUR_KM_H = 13.5;

/**
 * Paramétrage initial J1 (Données) :
 * débutant [0 ; 11[, intermédiaire [11 ; 14[, confirmé [14 ; 24[.
 */
const PALIERS_J1 = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 0,
    vmaxExclusive: 11,
  }),
  Object.freeze({
    identifiant: "intermediaire",
    vminInclusive: 11,
    vmaxExclusive: 14,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 14,
    vmaxExclusive: 24,
  }),
]);

/**
 * Paramétrage modifié J2 (Données) :
 * débutant [0 ; 11[, intermédiaire [11 ; 13[, confirmé [13 ; 24[.
 */
const PALIERS_J2 = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 0,
    vmaxExclusive: 11,
  }),
  Object.freeze({
    identifiant: "intermediaire",
    vminInclusive: 11,
    vmaxExclusive: 13,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 13,
    vmaxExclusive: 24,
  }),
]);

/** Résultat attendu calculé à la main. */
const NIVEAU_J1 = "intermediaire";
const NIVEAU_J2 = "confirme";

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function contexteAvecPaliers(
  paliersVma: readonly {
    readonly identifiant: string;
    readonly vminInclusive: number;
    readonly vmaxExclusive: number;
  }[],
): ContexteCalcul {
  return gelerProfond({
    profil: { vma: VMA_UTILISATEUR_KM_H },
    parametres: { paliersVma },
  }) as ContexteCalcul;
}

function niveauDuResultat(resultat: ResultatNiveauUtilisateur): string {
  const niveau =
    resultat.niveau ??
    resultat.identifiantPalier ??
    resultat.trace?.niveau ??
    resultat.trace?.identifiantPalier;
  expect(niveau, "niveau / identifiantPalier absent du résultat").toBeDefined();
  return niveau as string;
}

describe("CASE-CALC-08 — recalcul niveau après modification seuils VMA", () => {
  it("test_CASE_CALC_08_recalcul_niveau_apres_modification_seuils_vma", () => {
    // --- J1 : 13,5 ∈ [11 ; 14[ → intermédiaire ---
    const resultatJ1 = calculerNiveauUtilisateur(
      contexteAvecPaliers(PALIERS_J1),
    );
    expect(niveauDuResultat(resultatJ1)).toBe(NIVEAU_J1);

    // --- J2 : mêmes VMA + code moteur, paliers mis à jour → confirmé ---
    // (13,5 ∈ [13 ; 24[) — aucun état global : seuls les paramètres d'entrée changent
    const resultatJ2 = calculerNiveauUtilisateur(
      contexteAvecPaliers(PALIERS_J2),
    );
    expect(niveauDuResultat(resultatJ2)).toBe(NIVEAU_J2);
    expect(niveauDuResultat(resultatJ2)).not.toBe(niveauDuResultat(resultatJ1));
  });
});
