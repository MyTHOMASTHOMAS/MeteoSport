/**
 * CASE-CALC-12 — Valeurs par défaut et avertissements ciblés (poids / VMA)
 * pour le ravitaillement (SPEC-CALC-03 AC-4, R-13, R-17, ADR-003, ADR-008,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : effacement profil en base → AUTH ; points d'eau → CASE-CALC-13.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `appliquerDefautsProfil` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-031 profile-defaults.engine)
 * - `calculerTempsParcours` ← même index (SRV-DOM-033 travel-time.engine)
 * - `calculerQuantites` ← même index (SRV-DOM-034 supplies.engine)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirEauAffichage`, `arrondirEnergieAffichage`
 *   ← `@meteosport/shared/utils/display-rounding.utils.js` (SHD-UTL-002)
 */
import { describe, expect, it } from "vitest";

import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
} from "@meteosport/shared/utils/display-rounding.utils.js";

import {
  appliquerDefautsProfil,
  calculerQuantites,
  calculerTempsParcours,
  type ContexteCalcul,
  type ProfilEffectif,
  type ResultatQuantites,
} from "../../../src/domain/calc/index.js";

/** Vue d'inspection permissive de `ResultatQuantites` : variantes de noms de champs tolérées par le CASE. */
type ResultatQuantitesInspecte = ResultatQuantites & {
  readonly quantiteCaloriesKcal?: unknown;
  readonly quantiteEauLitres?: unknown;
};

/** Données CASE — défauts paramétrés. */
const POIDS_DEFAUT_KG = 70;
const VMA_DEFAUT_KM_H = 9;

/** Données CASE — % VMA randonnée 55 %. */
const POURCENTAGE_ALLURE_RANDONNEE = 55;

/** Données CASE — parcours 9 km plat, 20 °C. */
const LONGUEUR_PARCOURS_KM = 9;
const TEMPERATURE_C = 20;

/**
 * Paramètres R-05 injectés : eau 0,50 L/h × coefPoids(poids/70) × coef thermique ;
 * kcal 250 × (poids/70) ; arrondis 0,25 L / 100 kcal.
 */
const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-12",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseParHeure: 0.5,
  caloriesBaseParHeure: 250,
  poidsReferenceKg: POIDS_DEFAUT_KG,
  coefficientsThermiquesEau: Object.freeze([
    Object.freeze({
      tMinInclusive: null,
      tMaxExclusive: 20,
      coefficient: 1.0,
    }),
    Object.freeze({
      tMinInclusive: 20,
      tMaxExclusive: 25,
      coefficient: 1.2,
    }),
    Object.freeze({
      tMinInclusive: 25,
      tMaxExclusive: null,
      coefficient: 1.4,
    }),
  ]),
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
});

const PARAMETRES = Object.freeze({
  poidsDefaut: POIDS_DEFAUT_KG,
  vmaDefaut: VMA_DEFAUT_KM_H,
  pourcentageAllureRandonnee: POURCENTAGE_ALLURE_RANDONNEE,
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
});

const TRONCON_PLAT = Object.freeze({
  identifiant: "T_plat",
  longueurKm: LONGUEUR_PARCOURS_KM,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  temperaturePrevueC: TEMPERATURE_C,
  altitudes: Object.freeze([600, 600]),
});

/** Trois profils Données + résultats attendus calculés à la main. */
const PROFILS = Object.freeze([
  Object.freeze({
    id: "A_vma_null_seule",
    profil: Object.freeze({
      poidsKg: 68,
      vma: null,
      age: 30,
      tailleCm: 175,
    }),
    dureeAttendueH: 1.818,
    eauBruteAttendueL: 1.06,
    eauArrondieAttendueL: 1.25,
    kcalBruteAttendue: 441.5,
    kcalArrondieAttendue: 500,
    champsAverti: Object.freeze(["VMA"] as const),
    champsNonAverti: Object.freeze(["poids", "âge", "age", "taille"] as const),
  }),
  Object.freeze({
    id: "B_r13_poids_et_vma_null",
    profil: Object.freeze({
      poidsKg: null,
      vma: null,
      age: null,
      tailleCm: null,
      consentementRetire: true,
    }),
    dureeAttendueH: 1.818,
    eauBruteAttendueL: 1.091,
    eauArrondieAttendueL: 1.25,
    kcalBruteAttendue: 454.5,
    kcalArrondieAttendue: 500,
    champsAverti: Object.freeze(["VMA", "poids"] as const),
    champsNonAverti: Object.freeze(["âge", "age", "taille"] as const),
  }),
  Object.freeze({
    id: "C_age_taille_null_seuls",
    profil: Object.freeze({
      poidsKg: 68,
      vma: 12,
      age: null,
      tailleCm: null,
    }),
    dureeAttendueH: 1.364,
    eauBruteAttendueL: 0.795,
    eauArrondieAttendueL: 1.0,
    kcalBruteAttendue: 331.1,
    kcalArrondieAttendue: 400,
    champsAverti: Object.freeze([] as const),
    champsNonAverti: Object.freeze([
      "VMA",
      "poids",
      "âge",
      "age",
      "taille",
      "défaut",
      "defaut",
    ] as const),
  }),
]);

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
  trace?: {
    avertissements?: readonly unknown[];
    defautsAppliques?: readonly unknown[];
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

function contexteAvecProfilEffectif(
  profilEffectif: ProfilEffectif,
  dureeHeures: number,
): ContexteCalcul {
  return gelerProfond({
    profil: profilEffectif,
    trajet: {
      type: "choisi",
      troncons: [
        {
          ...TRONCON_PLAT,
          dureeHeures,
        },
      ],
    },
    parametres: PARAMETRES,
    tablesRegles: {
      effortEquivalent: Object.freeze({
        identifiant: "effort-equivalent-provisoire",
        version: "essai-calc-12",
        kmPar100mDenivelePositif: 1,
      }),
      ravitaillement: REGLE_RAVITAILLEMENT,
    },
  }) as ContexteCalcul;
}

function contexteTemps(profilEffectif: ProfilEffectif): ContexteCalcul {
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
        version: "essai-calc-12",
        kmPar100mDenivelePositif: 1,
      }),
    },
  }) as ContexteCalcul;
}

function eauDuResultat(resultat: ResultatQuantitesInspecte): number {
  const eau =
    resultat.eauLitres ??
    resultat.eau ??
    resultat.quantiteEauLitres ??
    resultat.trace?.eauLitres;
  expect(eau, "quantité d'eau absente").toBeDefined();
  expect(eau).not.toBeNull();
  return eau as number;
}

function caloriesDuResultat(resultat: ResultatQuantitesInspecte): number {
  const calories =
    resultat.caloriesKcal ??
    resultat.calories ??
    resultat.nourritureKcal ??
    resultat.quantiteCaloriesKcal ??
    resultat.trace?.caloriesKcal;
  expect(calories, "quantité de nourriture absente").toBeDefined();
  expect(calories).not.toBeNull();
  return calories as number;
}

function nommeChamp(signaux: string, champ: string): boolean {
  const s = signaux.toLowerCase();
  const c = champ.toLowerCase();
  if (c === "vma") {
    return /\bvma\b/i.test(signaux);
  }
  if (c === "poids") {
    return /poids/i.test(signaux);
  }
  return s.includes(c);
}

describe("CASE-CALC-12 — défauts et avertissements poids/VMA ravitaillement", () => {
  it("test_CASE_CALC_12_valeurs_defaut_et_avertissements_poids_vma_ravitaillement", () => {
    for (const cas of PROFILS) {
      const profilResolu = appliquerDefautsProfil(
        gelerProfond({
          profil: cas.profil,
          parametres: PARAMETRES,
        }),
      );

      // Durée issue de la VMA effective (défaut ou renseignée) × % rando 55 %.
      const resultatTemps = calculerTempsParcours(
        contexteTemps(profilResolu),
      );
      expect(resultatTemps.tempsTotalMinutes).not.toBeNull();
      const dureeH = (resultatTemps.tempsTotalMinutes as number) / 60;
      expect(dureeH).toBeCloseTo(cas.dureeAttendueH, 2);

      const resultatQuantites = calculerQuantites(
        contexteAvecProfilEffectif(profilResolu, cas.dureeAttendueH),
      );

      const eauBrute = eauDuResultat(resultatQuantites);
      const kcalBrute = caloriesDuResultat(resultatQuantites);

      expect(eauBrute).toBeCloseTo(cas.eauBruteAttendueL, 2);
      // Tolérance ±0,5 kcal : le calcul à la main du CASE arrondit la durée
      // (1,364 h) avant multiplication — profil C : 331,26 calculé vs 331,1 noté.
      expect(kcalBrute).toBeCloseTo(cas.kcalBruteAttendue, 0);
      expect(arrondirEauAffichage(eauBrute)).toBeCloseTo(
        cas.eauArrondieAttendueL,
        5,
      );
      expect(arrondirEnergieAffichage(kcalBrute)).toBe(
        cas.kcalArrondieAttendue,
      );

      const signaux =
        `${texteAvertissements(profilResolu)} ${texteAvertissements(resultatQuantites)} ${texteAvertissements(resultatTemps)}`;

      // Avertissement nomme exactement les champs substitués (revue AC-4).
      for (const champ of cas.champsAverti) {
        expect(
          nommeChamp(signaux, champ),
          `profil ${cas.id} : avertissement doit nommer « ${champ} »`,
        ).toBe(true);
      }
      for (const champ of cas.champsNonAverti) {
        expect(
          nommeChamp(signaux, champ),
          `profil ${cas.id} : avertissement ne doit pas nommer « ${champ} »`,
        ).toBe(false);
      }

      if (cas.id === "A_vma_null_seule") {
        expect(profilResolu.poidsKg ?? profilResolu.poids).toBe(68);
        expect(profilResolu.vma).toBe(VMA_DEFAUT_KM_H);
      }

      if (cas.id === "B_r13_poids_et_vma_null") {
        expect(profilResolu.vma).toBe(VMA_DEFAUT_KM_H);
        expect(profilResolu.poidsKg ?? profilResolu.poids).toBe(POIDS_DEFAUT_KG);
      }

      if (cas.id === "C_age_taille_null_seuls") {
        // Aucun avertissement de valeur par défaut sur le ravitaillement.
        expect(signaux.toLowerCase()).not.toMatch(
          /défaut|defaut|non personnalis/,
        );
        expect(profilResolu.vma).toBe(12);
        expect(profilResolu.poidsKg ?? profilResolu.poids).toBe(68);
      }
    }
  });
});
