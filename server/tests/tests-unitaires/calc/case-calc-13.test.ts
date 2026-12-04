/**
 * CASE-CALC-13 — Indépendance de la quantité d'eau vis-à-vis des points
 * d'eau du parcours (SPEC-CALC-03 AC-5, REQ-013, R-09, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : sélection / affichage points d'eau → CASE-CALC-18..20, 38.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerQuantites` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-034 supplies.engine, signature-server-domain.md)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirEauAffichage` ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md ; ADR-008 pt 4)
 */
import { describe, expect, it } from "vitest";

import { arrondirEauAffichage } from "@meteosport/shared/utils/display-rounding.utils.js";

import {
  calculerQuantites,
  type ContexteCalcul,
  type ResultatQuantites,
} from "../../../src/domain/calc/index.js";

/** Vue d'inspection permissive de `ResultatQuantites` : variantes de noms de champs tolérées par le CASE. */
type ResultatQuantitesInspecte = ResultatQuantites & {
  readonly quantiteEauLitres?: unknown;
  readonly volumeDeduitPointsEauLitres?: unknown;
};

/**
 * Règles R-05 identiques au parcours nominal CASE-CALC-09 (Données).
 */
const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-13",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseParHeure: 0.5,
  caloriesBaseParHeure: 250,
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

/** Tronçons nominal CASE-CALC-09 — durée totale 4,75 h, brute 2,975 L. */
const TRONCONS_NOMINAUX = Object.freeze([
  Object.freeze({
    identifiant: "T1",
    sens: "aller" as const,
    zone: "Zone A",
    dureeHeures: 1.25,
    temperaturePrevueC: 18,
    altitudes: Object.freeze([800, 900]),
  }),
  Object.freeze({
    identifiant: "T2",
    sens: "aller" as const,
    zone: "Zone B",
    dureeHeures: 1.5,
    temperaturePrevueC: 26,
    altitudes: Object.freeze([900, 1100]),
  }),
  Object.freeze({
    identifiant: "T2",
    sens: "retour" as const,
    zone: "Zone B",
    dureeHeures: 1.0,
    temperaturePrevueC: 27,
    altitudes: Object.freeze([1100, 900]),
  }),
  Object.freeze({
    identifiant: "T1",
    sens: "retour" as const,
    zone: "Zone A",
    dureeHeures: 1.0,
    temperaturePrevueC: 22,
    altitudes: Object.freeze([900, 800]),
  }),
]);

/** Données — 3 points d'eau actifs sur ou près du tracé. */
const POINTS_EAU_ACTIFS = Object.freeze([
  Object.freeze({
    identifiant: "pe-bebour",
    nom: "Source Bébour",
    distanceAuTraceM: 0,
    actif: true,
  }),
  Object.freeze({
    identifiant: "pe-takamaka",
    nom: "Fontaine Takamaka",
    distanceAuTraceM: 200,
    actif: true,
  }),
  Object.freeze({
    identifiant: "pe-village",
    nom: "Borne Village",
    distanceAuTraceM: 500,
    actif: true,
  }),
]);

/** Résultat attendu : 3,00 L dans les deux exécutions ; déduction 0,00 L. */
const EAU_ATTENDUE_L = 3.0;
const DEDUCTION_ATTENDUE_L = 0.0;
const EAU_BRUTE_NOMINALE_L = 2.975;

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

function contexteRavitaillement(
  pointsEau: readonly {
    readonly identifiant: string;
    readonly nom: string;
    readonly distanceAuTraceM: number;
    readonly actif: boolean;
  }[],
): ContexteCalcul {
  return gelerProfond({
    profil: { poidsKg: 70, vma: 14 },
    trajet: {
      type: "choisi",
      troncons: TRONCONS_NOMINAUX,
    },
    pointsEau,
    parametres: {
      pasArrondiEauL: REGLE_RAVITAILLEMENT.pasArrondiEauL,
      pasArrondiCaloriesKcal: REGLE_RAVITAILLEMENT.pasArrondiCaloriesKcal,
    },
    tablesRegles: {
      ravitaillement: REGLE_RAVITAILLEMENT,
    },
  }) as ContexteCalcul;
}

function eauDuResultat(resultat: ResultatQuantitesInspecte): number {
  const eau =
    resultat.eauLitres ??
    resultat.eau ??
    resultat.quantiteEauLitres ??
    resultat.trace?.eauLitres;
  expect(eau, "quantité d'eau absente du résultat").toBeDefined();
  expect(eau).not.toBeNull();
  return eau as number;
}

function deductionDuResultat(resultat: ResultatQuantitesInspecte): number {
  const deduction =
    resultat.deductionPointsEauLitres ??
    resultat.volumeDeduitPointsEauLitres ??
    resultat.trace?.deductionPointsEauLitres ??
    0;
  return deduction as number;
}

describe("CASE-CALC-13 — quantité d'eau indépendante des points d'eau", () => {
  it("test_CASE_CALC_13_quantite_eau_independante_des_points_eau", () => {
    // --- Exécution sans point d'eau (référence CASE-CALC-09 nominal) ---
    const resultatSans = calculerQuantites(contexteRavitaillement([]));
    const eauBruteSans = eauDuResultat(resultatSans);
    expect(eauBruteSans).toBeCloseTo(EAU_BRUTE_NOMINALE_L, 5);

    const eauAfficheeSans = arrondirEauAffichage(eauBruteSans);
    expect(eauAfficheeSans).toBe(EAU_ATTENDUE_L);
    expect(deductionDuResultat(resultatSans)).toBe(DEDUCTION_ATTENDUE_L);

    // --- Même parcours / profil avec 3 points d'eau actifs ---
    const resultatAvec = calculerQuantites(
      contexteRavitaillement(POINTS_EAU_ACTIFS),
    );
    const eauBruteAvec = eauDuResultat(resultatAvec);
    const eauAfficheeAvec = arrondirEauAffichage(eauBruteAvec);

    // Alors : quantité d'eau strictement identique à 3,00 L
    expect(eauAfficheeAvec).toBe(EAU_ATTENDUE_L);
    expect(eauAfficheeAvec).toBe(eauAfficheeSans);
    expect(eauBruteAvec).toBe(eauBruteSans);

    // Et : aucune déduction de volume liée aux points d'eau (R-09)
    expect(deductionDuResultat(resultatAvec)).toBe(DEDUCTION_ATTENDUE_L);
    expect(deductionDuResultat(resultatAvec)).toBe(
      deductionDuResultat(resultatSans),
    );
  });
});
