/**
 * CASE-CALC-02 — Correction par le dénivelé positif/négatif et positivité
 * stricte du temps estimé (SPEC-CALC-01 AC-2, REQ-005, R-05, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : somme / filet altitude → CASE-CALC-01 ;
 * référence publique R-05 → CASE-CALC-36.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerTempsParcours` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-033 travel-time.engine, signature-server-domain.md)
 * - types de contexte ← SRV-DOM-030 calculation-context.types (via index calc/)
 */
import { describe, expect, it } from "vitest";

import {
  calculerTempsParcours,
  type ContexteCalcul,
  type ResultatTempsParcours,
  type TempsParTroncon,
} from "../../../src/domain/calc/index.js";

/** Données CASE — profil. */
const VMA_KM_H = 12;

/** Données CASE — distance commune. */
const DISTANCE_COMMUNE_KM = 4.0;

/**
 * Jeu de paramètres d'essai (section Données) : allure 6,0 km/h,
 * équivalent effort +1 km / 100 m D+, plancher positif garanti.
 * Formule exacte / référence publique R-05 hors portée (CASE-CALC-36).
 */
const REGLE_EFFORT_EQUIVALENT = Object.freeze({
  identifiant: "effort-equivalent-provisoire",
  version: "essai-calc-02",
  referencePublique: "provisoire-attente-recette-R-05",
  allureKmH: 6,
  kmPar100mDenivelePositif: 1,
  plancherPositifGaranti: true,
});

/** T_plat : 0 m D+ / 0 m D-. */
const TRONCON_PLAT = Object.freeze({
  identifiant: "T_plat",
  longueurKm: DISTANCE_COMMUNE_KM,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([700, 700]),
});

/** T_montee : +500 m D+. */
const TRONCON_MONTEE = Object.freeze({
  identifiant: "T_montee",
  longueurKm: DISTANCE_COMMUNE_KM,
  denivelePositifM: 500,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([700, 1200]),
});

/** T_descente : +800 m D- (cas limite 1). */
const TRONCON_DESCENTE = Object.freeze({
  identifiant: "T_descente",
  longueurKm: DISTANCE_COMMUNE_KM,
  denivelePositifM: 0,
  deniveleNegatifM: 800,
  altitudes: Object.freeze([1500, 700]),
});

/**
 * Résultat attendu calculé à la main :
 * T_plat = 4,0 / 6,0 × 60 = 40 min ;
 * T_montee = (4,0 + 5,0) / 6,0 × 60 = 90 min ;
 * T_descente > 0 (jamais nul ni négatif).
 */
const RESULTAT_ATTENDU = Object.freeze({
  tempsPlatMin: 40,
  tempsMonteeMin: 90,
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

function contexteDenivele(): ContexteCalcul {
  return gelerProfond({
    profil: { vma: VMA_KM_H },
    trajet: {
      type: "choisi",
      troncons: [TRONCON_PLAT, TRONCON_MONTEE, TRONCON_DESCENTE],
    },
    parametres: {
      pasArrondiAffichageMinutes: 5,
    },
    tablesRegles: {
      effortEquivalent: REGLE_EFFORT_EQUIVALENT,
    },
  }) as ContexteCalcul;
}

function tempsMinutesDuTroncon(
  resultat: ResultatTempsParcours,
  identifiant: string,
): number {
  const liste = resultat.tempsParTroncon as readonly TempsParTroncon[];
  const trouve = liste.find(
    (troncon) => troncon.identifiant === identifiant,
  );
  expect(
    trouve,
    `tronçon ${identifiant} absent du résultat tempsParTroncon`,
  ).toBeDefined();
  expect(
    trouve!.tempsMinutes,
    `temps de ${identifiant} non estimé (null)`,
  ).not.toBeNull();
  return trouve!.tempsMinutes as number;
}

describe("CASE-CALC-02 — dénivelé augmente le temps et positivité stricte", () => {
  it("test_CASE_CALC_02_denivele_augmente_temps_et_positivite_stricte", () => {
    const resultat = calculerTempsParcours(contexteDenivele());

    const tempsPlat = tempsMinutesDuTroncon(resultat, "T_plat");
    const tempsMontee = tempsMinutesDuTroncon(resultat, "T_montee");
    const tempsDescente = tempsMinutesDuTroncon(resultat, "T_descente");

    // Résultat attendu calculé à la main (Données).
    expect(tempsPlat).toBe(RESULTAT_ATTENDU.tempsPlatMin);
    expect(tempsMontee).toBe(RESULTAT_ATTENDU.tempsMonteeMin);

    // AC-2 / Gherkin : à longueur égale, D+ augmente le temps.
    expect(tempsMontee).toBeGreaterThan(tempsPlat);

    // Cas limite 1 : aucun temps nul ni négatif (plat et forte descente).
    expect(tempsPlat).toBeGreaterThan(0);
    expect(tempsDescente).toBeGreaterThan(0);
  });
});
