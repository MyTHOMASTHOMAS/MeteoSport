/**
 * CASE-CALC-03 — VMA absente ou effacée (R-13) : allure déduite de la VMA
 * par défaut et avertissement (R-17) (SPEC-CALC-01 AC-3, ADR-003, ADR-008,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : niveau sans VMA → CASE-CALC-07 ; poids manquant quantités →
 * CASE-CALC-12 ; effet modification vmaDefaut → CASE-CALC-35.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `appliquerDefautsProfil` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-031 profile-defaults.engine)
 * - `calculerTempsParcours` ← même index
 *   (SRV-DOM-038 → SRV-DOM-033 travel-time.engine)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 *   (`signature-server-domain.md`)
 */
import { describe, expect, it } from "vitest";

import {
  appliquerDefautsProfil,
  calculerTempsParcours,
  type ContexteCalcul,
  type ProfilEffectif,
  type ResultatTempsParcours,
} from "../../../src/domain/calc/index.js";

/** Données CASE — paramètre `vmaDefaut`. */
const VMA_DEFAUT_KM_H = 9;

/**
 * Données CASE — palier bas = allure randonnée, ex. 50 % → 4,5 km/h
 * (9 × 0,50). Injecté en paramètres, pas codé en dur dans le moteur.
 */
const POURCENTAGE_ALLURE_RANDONNEE = 50;

/** Données CASE — parcours test. */
const LONGUEUR_PARCOURS_KM = 6.0;

/** Résultat attendu : 6,0 / 4,5 × 60 = 80 min. */
const TEMPS_ATTENDU_MIN = 80;

/**
 * Trois profils Données : (a) VMA null seule ; (b) poids 70 kg + VMA null
 * (cas limite 3) ; (c) consentement retiré (cas limite 7 / R-13).
 */
const PROFILS_SANS_VMA = Object.freeze([
  Object.freeze({
    id: "a_vma_null_seule",
    profil: Object.freeze({ vma: null }),
  }),
  Object.freeze({
    id: "b_poids_renseigne_vma_null",
    profil: Object.freeze({ poidsKg: 70, vma: null }),
  }),
  Object.freeze({
    id: "c_consentement_retire",
    profil: Object.freeze({
      vma: null,
      consentementRetire: true,
    }),
  }),
]);

const TRONCON_PLAT = Object.freeze({
  identifiant: "T_plat",
  longueurKm: LONGUEUR_PARCOURS_KM,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([600, 600]),
});

const PARAMETRES = Object.freeze({
  vmaDefaut: VMA_DEFAUT_KM_H,
  pourcentageAllureRandonnee: POURCENTAGE_ALLURE_RANDONNEE,
  pasArrondiAffichageMinutes: 5,
});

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
  trace?: { avertissements?: readonly unknown[]; defautsAppliques?: readonly unknown[] };
}): string {
  const parties = [
    ...(resultat.avertissements ?? []),
    ...(resultat.defautsAppliques ?? []),
    ...(resultat.trace?.avertissements ?? []),
    ...(resultat.trace?.defautsAppliques ?? []),
  ];
  return JSON.stringify(parties);
}

function contexteAvecProfilEffectif(
  profilEffectif: ProfilEffectif,
): ContexteCalcul {
  return gelerProfond({
    profil: profilEffectif,
    trajet: {
      type: "choisi",
      troncons: [TRONCON_PLAT],
    },
    parametres: PARAMETRES,
    tablesRegles: {
      effortEquivalent: Object.freeze({
        identifiant: "effort-equivalent-provisoire",
        version: "essai-calc-03",
        kmPar100mDenivelePositif: 1,
      }),
    },
  }) as ContexteCalcul;
}

describe("CASE-CALC-03 — VMA absente, allure défaut et avertissement R-17", () => {
  it.each(PROFILS_SANS_VMA)(
    "test_CASE_CALC_03_vma_absente_allure_defaut_et_avertissement_$id",
    ({ profil }) => {
      const profilResolu = appliquerDefautsProfil(
        gelerProfond({
          profil,
          parametres: PARAMETRES,
        }),
      );

      // Allure issue de vmaDefaut paramétré (9 km/h → 50 % = 4,5 km/h), pas d'une constante moteur.
      expect(profilResolu.vma).toBe(VMA_DEFAUT_KM_H);

      const defauts = texteAvertissements(profilResolu);
      expect(defauts).toMatch(/VMA/i);

      const resultat: ResultatTempsParcours = calculerTempsParcours(
        contexteAvecProfilEffectif(profilResolu),
      );

      expect(resultat.tempsTotalMinutes).toBe(TEMPS_ATTENDU_MIN);

      const signaux = `${texteAvertissements(profilResolu)} ${texteAvertissements(resultat)}`;
      expect(signaux).toMatch(/VMA/i);
      expect(signaux.toLowerCase()).toMatch(/non personnalis/);
    },
  );
});
