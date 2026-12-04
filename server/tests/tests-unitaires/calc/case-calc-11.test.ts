/**
 * CASE-CALC-11 — Croissance des quantités d'eau et de nourriture avec la
 * durée du parcours (SPEC-CALC-03 AC-3, REQ-013, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : variation température → CASE-CALC-10 ;
 * durée non estimable (altitude) → CASE-CALC-09.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerQuantites` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-034 supplies.engine, signature-server-domain.md)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirEauAffichage`, `arrondirEnergieAffichage`
 *   ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md ; ADR-008 pt 4)
 */
import { describe, expect, it } from "vitest";

import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
} from "@meteosport/shared/utils/display-rounding.utils.js";

import {
  calculerQuantites,
  type ContexteCalcul,
  type ResultatQuantites,
} from "../../../src/domain/calc/index.js";

/** Vue d'inspection permissive de `ResultatQuantites` : variantes de noms de champs tolérées par le CASE. */
type ResultatQuantitesInspecte = ResultatQuantites & {
  readonly quantiteCaloriesKcal?: unknown;
  readonly quantiteEauLitres?: unknown;
};

/** Données CASE — température constante 22 °C (× 1,20). */
const TEMPERATURE_CONSTANTE_C = 22;

/**
 * Paramètres R-05 injectés (Données) — identiques pour les deux parcours.
 */
const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-11",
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

/** Résultat attendu calculé à la main. */
const RESULTAT_ATTENDU = Object.freeze({
  court: Object.freeze({
    dureeH: 3.0,
    eauBruteL: 1.8,
    eauArrondieL: 2.0,
    nourritureBruteKcal: 750,
    nourritureArrondieKcal: 800,
  }),
  long: Object.freeze({
    dureeH: 6.0,
    eauBruteL: 3.6,
    eauArrondieL: 3.75,
    nourritureBruteKcal: 1500,
    nourritureArrondieKcal: 1500,
  }),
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

function contextePourDuree(dureeHeures: number): ContexteCalcul {
  return gelerProfond({
    profil: { poidsKg: 70, vma: 14 },
    trajet: {
      type: "choisi",
      troncons: [
        Object.freeze({
          identifiant: "T1",
          sens: "aller" as const,
          zone: "Zone Unique",
          dureeHeures,
          temperaturePrevueC: TEMPERATURE_CONSTANTE_C,
          altitudes: Object.freeze([800, 900]),
        }),
      ],
    },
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

function caloriesDuResultat(resultat: ResultatQuantitesInspecte): number {
  const calories =
    resultat.caloriesKcal ??
    resultat.calories ??
    resultat.nourritureKcal ??
    resultat.quantiteCaloriesKcal ??
    resultat.trace?.caloriesKcal;
  expect(calories, "quantité de nourriture absente du résultat").toBeDefined();
  expect(calories).not.toBeNull();
  return calories as number;
}

describe("CASE-CALC-11 — ravitaillement croissant avec la durée", () => {
  it("test_CASE_CALC_11_ravitaillement_croissant_avec_duree", () => {
    // --- Parcours 3 h 00 puis 6 h 00 : même profil, même météo 22 °C ---
    const resultatCourt = calculerQuantites(
      contextePourDuree(RESULTAT_ATTENDU.court.dureeH),
    );
    const resultatLong = calculerQuantites(
      contextePourDuree(RESULTAT_ATTENDU.long.dureeH),
    );

    const eauBruteCourt = eauDuResultat(resultatCourt);
    const eauBruteLong = eauDuResultat(resultatLong);
    const kcalBruteCourt = caloriesDuResultat(resultatCourt);
    const kcalBruteLong = caloriesDuResultat(resultatLong);

    expect(eauBruteCourt).toBeCloseTo(RESULTAT_ATTENDU.court.eauBruteL, 5);
    expect(eauBruteLong).toBeCloseTo(RESULTAT_ATTENDU.long.eauBruteL, 5);
    expect(kcalBruteCourt).toBeCloseTo(
      RESULTAT_ATTENDU.court.nourritureBruteKcal,
      5,
    );
    expect(kcalBruteLong).toBeCloseTo(
      RESULTAT_ATTENDU.long.nourritureBruteKcal,
      5,
    );

    const eauAfficheeCourt = arrondirEauAffichage(eauBruteCourt);
    const eauAfficheeLong = arrondirEauAffichage(eauBruteLong);
    const kcalAfficheeCourt = arrondirEnergieAffichage(kcalBruteCourt);
    const kcalAfficheeLong = arrondirEnergieAffichage(kcalBruteLong);

    expect(eauAfficheeCourt).toBe(RESULTAT_ATTENDU.court.eauArrondieL);
    expect(eauAfficheeLong).toBe(RESULTAT_ATTENDU.long.eauArrondieL);
    expect(kcalAfficheeCourt).toBe(
      RESULTAT_ATTENDU.court.nourritureArrondieKcal,
    );
    expect(kcalAfficheeLong).toBe(RESULTAT_ATTENDU.long.nourritureArrondieKcal);

    // Alors : 6 h → eau supérieure (3,75 L > 2,00 L)
    expect(eauAfficheeLong).toBeGreaterThan(eauAfficheeCourt);
    expect(eauBruteLong).toBeGreaterThan(eauBruteCourt);

    // Et : 6 h → nourriture supérieure (1 500 kcal > 800 kcal)
    expect(kcalAfficheeLong).toBeGreaterThan(kcalAfficheeCourt);
    expect(kcalBruteLong).toBeGreaterThan(kcalBruteCourt);
  });
});
