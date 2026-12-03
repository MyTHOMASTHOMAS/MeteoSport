/**
 * CASE-CALC-07 — Niveau déduit de la VMA par défaut sans VMA ou après
 * retrait de consentement R-13, avec avertissement R-17 (SPEC-CALC-02 AC-2,
 * ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : VMA renseignée → CASE-CALC-06 ; allure / temps → CASE-CALC-03.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `appliquerDefautsProfil` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-031 `profile-defaults.engine`)
 * - `calculerNiveauUtilisateur` ← même index
 *   (SRV-DOM-038 → SRV-DOM-032 `user-level.engine`)
 * - types ← SRV-DOM-030 (`calculation-context.types`, via index calc/)
 *   (`signature-server-domain.md`)
 */
import { describe, expect, it } from "vitest";

import {
  appliquerDefautsProfil,
  calculerNiveauUtilisateur,
  type ContexteCalcul,
  type ProfilEffectif,
  type ResultatNiveauUtilisateur,
} from "../../../src/domain/calc/index.js";

/** Données CASE — paramètre `vmaDefaut` (inclus dans le palier le plus bas). */
const VMA_DEFAUT_KM_H = 9;

/**
 * Paliers Données : débutant [0 ; 11[, intermédiaire [11 ; 14[,
 * confirmé >= 14 (injectés, jamais codés en dur dans le moteur).
 */
const PALIERS_VMA = Object.freeze([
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
    vmaxExclusive: Number.POSITIVE_INFINITY,
  }),
]);

const PARAMETRES = Object.freeze({
  vmaDefaut: VMA_DEFAUT_KM_H,
  paliersVma: PALIERS_VMA,
});

/**
 * Profils Données : `vma = null` ; profil après retrait de consentement R-13.
 */
const PROFILS_SANS_VMA = Object.freeze([
  Object.freeze({
    id: "vma_null",
    profil: Object.freeze({ vma: null }),
  }),
  Object.freeze({
    id: "consentement_retire_r13",
    profil: Object.freeze({
      vma: null,
      consentementRetire: true,
    }),
  }),
]);

/** Résultat attendu calculé à la main : userLevel(9) ∈ [0 ; 11[ → débutant. */
const NIVEAU_ATTENDU = "debutant";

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

function texteAvertissements(resultat: {
  avertissements?: readonly unknown[];
  defautsAppliques?: readonly unknown[];
  estDefautVma?: boolean;
  trace?: {
    avertissements?: readonly unknown[];
    defautsAppliques?: readonly unknown[];
    estDefautVma?: boolean;
  };
}): string {
  const parties = [
    ...(resultat.avertissements ?? []),
    ...(resultat.defautsAppliques ?? []),
    ...(resultat.trace?.avertissements ?? []),
    ...(resultat.trace?.defautsAppliques ?? []),
  ];
  return JSON.stringify(parties);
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

function estDefautVmaDuResultat(
  resultat: ResultatNiveauUtilisateur | ProfilEffectif,
): boolean | undefined {
  const drapeau =
    (resultat as { estDefautVma?: boolean }).estDefautVma ??
    (resultat as { trace?: { estDefautVma?: boolean } }).trace?.estDefautVma;
  return drapeau;
}

function contexteAvecProfilEffectif(
  profilEffectif: ProfilEffectif,
): ContexteCalcul {
  return gelerProfond({
    profil: profilEffectif,
    parametres: PARAMETRES,
  }) as ContexteCalcul;
}

describe("CASE-CALC-07 — niveau défaut sans VMA et avertissement R-17", () => {
  it.each(PROFILS_SANS_VMA)(
    "test_CASE_CALC_07_niveau_defaut_sans_vma_et_avertissement_$id",
    ({ profil }) => {
      const profilResolu = appliquerDefautsProfil(
        gelerProfond({
          profil,
          parametres: PARAMETRES,
        }),
      );

      // VMA effective = paramètre unique vmaDefaut (cohérent CASE-CALC-03).
      expect(profilResolu.vma).toBe(VMA_DEFAUT_KM_H);

      const resultat = calculerNiveauUtilisateur(
        contexteAvecProfilEffectif(profilResolu),
      );

      // userLevel(vmaDefaut = 9) ∈ [0 ; 11[ → débutant
      expect(niveauDuResultat(resultat)).toBe(NIVEAU_ATTENDU);

      // Avertissement explicite nommant la VMA (R-17) ; estDefautVma = true
      const signaux = `${texteAvertissements(profilResolu)} ${texteAvertissements(resultat)}`;
      expect(signaux).toMatch(/VMA/i);

      const estDefaut =
        estDefautVmaDuResultat(resultat) ?? estDefautVmaDuResultat(profilResolu);
      expect(estDefaut, "estDefautVma attendu à true").toBe(true);
    },
  );
});
