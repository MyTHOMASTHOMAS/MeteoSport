/**
 * CASE-CALC-09 — Quantités d'eau et de nourriture aller-retour, correction
 * thermique tronçon par tronçon, arrondis au supérieur, filet sans altitude
 * (SPEC-CALC-03 AC-1, REQ-013, R-03, R-05, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : monotonie thermique → CASE-CALC-10 ; température absente R-07
 * → CASE-CALC-37 ; indépendance points d'eau → CASE-CALC-13.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerQuantites` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-034 supplies.engine, signature-server-domain.md)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirEauAffichage`, `arrondirEnergieAffichage`
 *   ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md ; ADR-008 pt 4 : arrondi à l'affichage)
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
  readonly estimable?: unknown;
  readonly quantiteCaloriesKcal?: unknown;
  readonly quantiteEauLitres?: unknown;
};

/**
 * Paramètres de règles R-05 injectés (Données CASE — provisoire avant
 * validation client dans tdd/docs/regles-calcul.md).
 */
const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire-R-05",
  version: "essai-calc-09",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseParHeure: 0.5,
  caloriesBaseParHeure: 250,
  /** `< 20 °C` → ×1,00 ; `[20 ; 25[` → ×1,20 ; `>= 25 °C` → ×1,40 */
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

/** Tronçons aller + retour — parcours nominal A-R (Données). */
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

/** Cas limite 8 — T2 sans altitude → durée non estimable. */
const TRONCONS_SANS_ALTITUDE = Object.freeze([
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
    dureeHeures: null,
    temperaturePrevueC: 18,
    altitudes: null,
  }),
]);

/**
 * Résultat attendu calculé à la main (section Données / Résultat attendu).
 * Bruts moteur (ADR-008) puis arrondis d'affichage (SHD-UTL-002).
 */
const RESULTAT_ATTENDU = Object.freeze({
  eauT1AllerBrutL: 0.625,
  eauT2AllerBrutL: 1.05,
  eauT2RetourBrutL: 0.7,
  eauT1RetourBrutL: 0.6,
  eauTotaleBruteL: 2.975,
  eauTotaleAfficheeL: 3.0,
  nourritureTotaleBruteKcal: 1187.5,
  nourritureTotaleAfficheeKcal: 1200,
  /** Cas limite 5 — juste au-dessus d'un palier. */
  casLimite5EauBruteL: 2.51,
  casLimite5EauAfficheeL: 2.75,
  casLimite5CaloriesBrutesKcal: 1101,
  casLimite5CaloriesAfficheesKcal: 1200,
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

function contexteAvecTroncons(
  troncons: readonly {
    readonly identifiant: string;
    readonly sens: "aller" | "retour";
    readonly zone: string;
    readonly dureeHeures: number | null;
    readonly temperaturePrevueC: number;
    readonly altitudes: readonly number[] | null;
  }[],
): ContexteCalcul {
  return gelerProfond({
    profil: { poidsKg: 70, vma: 14 },
    trajet: {
      type: "choisi",
      troncons,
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

function eauDuResultat(resultat: ResultatQuantitesInspecte): number | null {
  const eau =
    resultat.eauLitres ??
    resultat.eau ??
    resultat.quantiteEauLitres ??
    resultat.trace?.eauLitres;
  if (eau === undefined) {
    return undefined as unknown as null;
  }
  return eau as number | null;
}

function caloriesDuResultat(resultat: ResultatQuantitesInspecte): number | null {
  const calories =
    resultat.caloriesKcal ??
    resultat.calories ??
    resultat.nourritureKcal ??
    resultat.quantiteCaloriesKcal ??
    resultat.trace?.caloriesKcal;
  if (calories === undefined) {
    return undefined as unknown as null;
  }
  return calories as number | null;
}

function estNonEstimable(resultat: ResultatQuantitesInspecte): boolean {
  if (resultat.nonEstimable === true) {
    return true;
  }
  if (resultat.estimable === false) {
    return true;
  }
  const trace = resultat.trace ?? {};
  return (
    (trace as { nonEstimable?: boolean }).nonEstimable === true ||
    (trace as { estimable?: boolean }).estimable === false
  );
}

function texteSignaux(resultat: ResultatQuantites): string {
  const avertissements = resultat.avertissements ?? [];
  const signalements = resultat.signalements ?? [];
  const message = resultat.message ?? resultat.messageNonEstimable ?? "";
  const trace = resultat.trace ?? {};
  const manques = (trace as { manques?: readonly unknown[] }).manques ?? [];
  return JSON.stringify({
    avertissements,
    signalements,
    message,
    manques,
    nonEstimable: resultat.nonEstimable,
  }).toLowerCase();
}

describe("CASE-CALC-09 — quantités eau/nourriture A-R, arrondis, filet altitude", () => {
  it("test_CASE_CALC_09_quantites_eau_et_nourriture_aller_retour_arrondis", () => {
    // --- Parcours nominal A-R : correction thermique tronçon par tronçon ---
    const resultatNominal = calculerQuantites(
      contexteAvecTroncons(TRONCONS_NOMINAUX),
    );

    const eauBrute = eauDuResultat(resultatNominal);
    const caloriesBrutes = caloriesDuResultat(resultatNominal);

    expect(eauBrute).toBeCloseTo(RESULTAT_ATTENDU.eauTotaleBruteL, 5);
    expect(caloriesBrutes).toBeCloseTo(
      RESULTAT_ATTENDU.nourritureTotaleBruteKcal,
      5,
    );
    expect(estNonEstimable(resultatNominal)).toBe(false);

    // Arrondi d'affichage uniquement (ADR-008 pt 4 / SHD-UTL-002).
    expect(arrondirEauAffichage(eauBrute as number)).toBe(
      RESULTAT_ATTENDU.eauTotaleAfficheeL,
    );
    expect(arrondirEnergieAffichage(caloriesBrutes as number)).toBe(
      RESULTAT_ATTENDU.nourritureTotaleAfficheeKcal,
    );

    // Vérification manuelle des composantes (Données) — cohérence de la somme.
    const sommeManuelle =
      RESULTAT_ATTENDU.eauT1AllerBrutL +
      RESULTAT_ATTENDU.eauT2AllerBrutL +
      RESULTAT_ATTENDU.eauT2RetourBrutL +
      RESULTAT_ATTENDU.eauT1RetourBrutL;
    expect(sommeManuelle).toBeCloseTo(RESULTAT_ATTENDU.eauTotaleBruteL, 5);

    // --- Cas limite 5 : juste au-dessus d'un palier → toujours au supérieur ---
    expect(
      arrondirEauAffichage(RESULTAT_ATTENDU.casLimite5EauBruteL),
    ).toBe(RESULTAT_ATTENDU.casLimite5EauAfficheeL);
    expect(
      arrondirEnergieAffichage(RESULTAT_ATTENDU.casLimite5CaloriesBrutesKcal),
    ).toBe(RESULTAT_ATTENDU.casLimite5CaloriesAfficheesKcal);

    // --- Cas limite 8 : tronçon sans altitude → non estimable, pas de valeur inventée ---
    const resultatSansAlt = calculerQuantites(
      contexteAvecTroncons(TRONCONS_SANS_ALTITUDE),
    );

    expect(eauDuResultat(resultatSansAlt)).toBeNull();
    expect(caloriesDuResultat(resultatSansAlt)).toBeNull();
    expect(estNonEstimable(resultatSansAlt)).toBe(true);

    const signaux = texteSignaux(resultatSansAlt);
    expect(
      signaux.includes("altitude") ||
        signaux.includes("nonestimable") ||
        signaux.includes("non_estimable") ||
        signaux.includes("non estimable") ||
        signaux.includes("non_calculable") ||
        signaux.includes("non calculable"),
      "le manque d'altitude / durée non estimable doit être signalé explicitement",
    ).toBe(true);
  });
});
