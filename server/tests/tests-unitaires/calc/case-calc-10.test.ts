/**
 * CASE-CALC-10 — Monotonie de la quantité d'eau selon la chaleur et
 * neutralité de l'humidité (SPEC-CALC-03 AC-2, REQ-013, R-05, ADR-003,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : température absente/périmée R-07 → CASE-CALC-37 ;
 * impact durée → CASE-CALC-11.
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
};

/** Données CASE — durée totale aller-retour sur une zone unique. */
const DUREE_TOTALE_H = 3.0;

/**
 * Paramètres R-05 injectés (Données) :
 * eauBaseParHeure = 0,50 L/h ; coeffs < 20 / [20 ; 25[ / >= 25.
 */
const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-10",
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
});

/**
 * Scénarios Données / Résultat attendu (brut + arrondi + relations).
 * Humidité fournie pour vérifier qu'elle n'altère pas le calcul.
 */
const SCENARIOS = Object.freeze([
  Object.freeze({
    cle: "18C_40",
    temperaturePrevueC: 18,
    humiditeRelativePct: 40,
    eauBruteAttendueL: 1.5,
    eauArrondieAttendueL: 1.5,
  }),
  Object.freeze({
    cle: "21C_40",
    temperaturePrevueC: 21,
    humiditeRelativePct: 40,
    eauBruteAttendueL: 1.8,
    eauArrondieAttendueL: 2.0,
  }),
  Object.freeze({
    cle: "21C_90",
    temperaturePrevueC: 21,
    humiditeRelativePct: 90,
    eauBruteAttendueL: 1.8,
    eauArrondieAttendueL: 2.0,
  }),
  Object.freeze({
    cle: "23C_40",
    temperaturePrevueC: 23,
    humiditeRelativePct: 40,
    eauBruteAttendueL: 1.8,
    eauArrondieAttendueL: 2.0,
  }),
  Object.freeze({
    cle: "26C_40",
    temperaturePrevueC: 26,
    humiditeRelativePct: 40,
    eauBruteAttendueL: 2.1,
    eauArrondieAttendueL: 2.25,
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

function contextePourMeteo(
  temperaturePrevueC: number,
  humiditeRelativePct: number,
): ContexteCalcul {
  return gelerProfond({
    profil: { poidsKg: 70, vma: 14 },
    trajet: {
      type: "choisi",
      troncons: [
        Object.freeze({
          identifiant: "T1",
          sens: "aller" as const,
          zone: "Zone Unique",
          dureeHeures: DUREE_TOTALE_H,
          temperaturePrevueC,
          humiditeRelativePct,
          altitudes: Object.freeze([800, 900]),
        }),
      ],
    },
    parametres: {
      pasArrondiEauL: REGLE_RAVITAILLEMENT.pasArrondiEauL,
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
  expect(eau, "quantité d'eau non estimable alors qu'elle devrait l'être").not.toBeNull();
  return eau as number;
}

describe("CASE-CALC-10 — monotonie chaleur eau et neutralité humidité", () => {
  it("test_CASE_CALC_10_monotonie_chaleur_eau_et_neutralite_humidite", () => {
    const eauxBrutes: Record<string, number> = {};
    const eauxArrondies: Record<string, number> = {};

    for (const scenario of SCENARIOS) {
      const resultat = calculerQuantites(
        contextePourMeteo(
          scenario.temperaturePrevueC,
          scenario.humiditeRelativePct,
        ),
      );
      const eauBrute = eauDuResultat(resultat);
      expect(eauBrute).toBeCloseTo(scenario.eauBruteAttendueL, 5);

      const eauArrondie = arrondirEauAffichage(eauBrute);
      expect(eauArrondie).toBeCloseTo(scenario.eauArrondieAttendueL, 5);

      eauxBrutes[scenario.cle] = eauBrute;
      eauxArrondies[scenario.cle] = eauArrondie;
    }

    // Alors : eau(26 °C) > eau(21 °C) > eau(18 °C) (bruts et affichés)
    expect(eauxBrutes["26C_40"]).toBeGreaterThan(eauxBrutes["21C_40"]!);
    expect(eauxBrutes["21C_40"]).toBeGreaterThan(eauxBrutes["18C_40"]!);
    expect(eauxArrondies["26C_40"]).toBeGreaterThan(eauxArrondies["21C_40"]!);
    expect(eauxArrondies["21C_40"]).toBeGreaterThan(eauxArrondies["18C_40"]!);

    // Et : eau(23 °C) >= eau(21 °C) dans le même palier (cas limite 7)
    expect(eauxBrutes["23C_40"]).toBeGreaterThanOrEqual(eauxBrutes["21C_40"]!);
    expect(eauxArrondies["23C_40"]).toBeGreaterThanOrEqual(
      eauxArrondies["21C_40"]!,
    );

    // Et : humidité 40 % → 90 % à 21 °C laisse l'eau strictement inchangée
    expect(eauxBrutes["21C_90"]).toBe(eauxBrutes["21C_40"]);
    expect(eauxArrondies["21C_90"]).toBe(eauxArrondies["21C_40"]);

    // Croissance stricte au franchissement du palier supérieur (26 vs 23)
    expect(eauxBrutes["26C_40"]).toBeGreaterThan(eauxBrutes["23C_40"]!);
    expect(eauxArrondies["26C_40"]).toBeGreaterThan(eauxArrondies["23C_40"]!);
  });
});
