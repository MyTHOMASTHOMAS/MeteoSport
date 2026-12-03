/**
 * CASE-CALC-35 — Isolation de l'effet de `vmaDefaut` (REQ-115) : impact
 * sur profils sans VMA, invariance des profils avec VMA (SPEC-CALC-08 AC-3,
 * R-17, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : persistance / admin → CASE-ADMIN-* ;
 * paliers dynamiques → CASE-CALC-08.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `appliquerDefautsProfil`, `calculerTempsParcours`,
 *   `calculerNiveauUtilisateur`, `calculerQuantites` ←
 *   `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-031 / 033 / 032 / 034 ; types SRV-DOM-030 ;
 *   signature-server-domain.md)
 * - paramètres injectés hors code (ADR-003 / ADR-008 pt 5–6)
 */
import { describe, expect, it } from "vitest";

import {
  appliquerDefautsProfil,
  calculerNiveauUtilisateur,
  calculerQuantites,
  calculerTempsParcours,
  type ContexteCalcul,
  type ProfilEffectif,
  type ResultatNiveauUtilisateur,
  type ResultatQuantites,
  type ResultatTempsParcours,
} from "../../../src/domain/calc/index.js";

/** Fuseau processus attendu (ADR-011 pt 7). */
const FUSEAU_PROCESSUS = "UTC";

/** Données CASE — parcours aller simple plat. */
const LONGUEUR_KM = 9;
const DENIVELE_M = 0;
const ALLURE_RANDONNEE_PCT = 0.55;

/** Données CASE — utilisateurs. */
const VMA_U1 = null;
const VMA_U2_KM_H = 12;

/** Données CASE — paramètres P1 / P2. */
const VMA_DEFAUT_P1_KM_H = 9;
const VMA_DEFAUT_P2_KM_H = 10;

/**
 * Résultat attendu calculé à la main (Données / Gherkin) :
 * durée_h = 9 / (vmaEff × 0,55) ; minutes = durée_h × 60.
 */
const RESULTAT_ATTENDU = Object.freeze({
  u1P1Min: 109.09,
  u1P2Min: 98.18,
  u2Min: 81.82,
});

const TRONCON_PLAT = Object.freeze({
  identifiant: "T_plat_9km",
  longueurKm: LONGUEUR_KM,
  denivelePositifM: DENIVELE_M,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([700, 700]),
  sens: "aller" as const,
});

const PALIERS_VMA = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 0,
    vmaxExclusive: 11,
    modeAllure: "randonnee" as const,
  }),
  Object.freeze({
    identifiant: "intermediaire",
    vminInclusive: 11,
    vmaxExclusive: 14,
    modeAllure: "randonnee" as const,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 14,
    vmaxExclusive: 24,
    modeAllure: "trail" as const,
  }),
]);

const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire",
  version: "essai-calc-35",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseLitresParHeure: 0.5,
  caloriesBaseParHeure: 400,
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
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

function parametresAvecVmaDefaut(vmaDefaut: number) {
  return gelerProfond({
    vmaDefaut,
    pourcentageAllureRandonnee: ALLURE_RANDONNEE_PCT * 100,
    allureRandonneePct: ALLURE_RANDONNEE_PCT,
    paliersVma: PALIERS_VMA,
    pasArrondiAffichageMinutes: 5,
    pasArrondiEauL: 0.25,
    pasArrondiCaloriesKcal: 100,
  });
}

function resoudreProfil(
  profil: { readonly vma: number | null },
  vmaDefaut: number,
): ProfilEffectif {
  return appliquerDefautsProfil(
    gelerProfond({
      profil,
      parametres: parametresAvecVmaDefaut(vmaDefaut),
    }),
  );
}

function contextePour(
  profilEffectif: ProfilEffectif,
  vmaDefaut: number,
): ContexteCalcul {
  return gelerProfond({
    profil: profilEffectif,
    trajet: {
      type: "choisi",
      troncons: [TRONCON_PLAT],
    },
    parametres: parametresAvecVmaDefaut(vmaDefaut),
    tablesRegles: {
      effortEquivalent: Object.freeze({
        identifiant: "effort-equivalent-provisoire",
        version: "essai-calc-35",
        referencePublique: "provisoire-attente-recette-R-05",
        kmPar100mDenivelePositif: 1,
      }),
      paliersVma: PALIERS_VMA,
      ravitaillement: REGLE_RAVITAILLEMENT,
    },
  }) as ContexteCalcul;
}

type BundleCalcul = {
  readonly temps: ResultatTempsParcours;
  readonly niveau: ResultatNiveauUtilisateur;
  readonly ravitaillement: ResultatQuantites;
};

function executerBundle(contexte: ContexteCalcul): BundleCalcul {
  return {
    temps: calculerTempsParcours(contexte),
    niveau: calculerNiveauUtilisateur(contexte),
    ravitaillement: calculerQuantites(contexte),
  };
}

function minutesTotales(resultat: ResultatTempsParcours): number {
  const brut =
    resultat.tempsTotalMinutes ??
    resultat.dureeTotaleMinutes ??
    resultat.trace?.tempsTotalMinutes;
  expect(brut, "durée totale absente du résultat temps").toBeDefined();
  expect(typeof brut).toBe("number");
  return brut as number;
}

describe("CASE-CALC-35 — isolation modification paramètre vmaDefaut", () => {
  it("test_CASE_CALC_35_isolation_modification_parametre_vma_defaut", () => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- P1 : vmaDefaut = 9 km/h ---
    const profilU1P1 = resoudreProfil({ vma: VMA_U1 }, VMA_DEFAUT_P1_KM_H);
    const profilU2P1 = resoudreProfil({ vma: VMA_U2_KM_H }, VMA_DEFAUT_P1_KM_H);
    expect(profilU1P1.vma).toBe(VMA_DEFAUT_P1_KM_H);
    expect(profilU2P1.vma).toBe(VMA_U2_KM_H);

    const u1P1 = executerBundle(contextePour(profilU1P1, VMA_DEFAUT_P1_KM_H));
    const u2P1 = executerBundle(contextePour(profilU2P1, VMA_DEFAUT_P1_KM_H));

    expect(minutesTotales(u1P1.temps)).toBeCloseTo(
      RESULTAT_ATTENDU.u1P1Min,
      2,
    );
    expect(minutesTotales(u2P1.temps)).toBeCloseTo(RESULTAT_ATTENDU.u2Min, 2);

    // --- P2 : vmaDefaut = 10 km/h (même code, seuls les paramètres injectés) ---
    const profilU1P2 = resoudreProfil({ vma: VMA_U1 }, VMA_DEFAUT_P2_KM_H);
    const profilU2P2 = resoudreProfil({ vma: VMA_U2_KM_H }, VMA_DEFAUT_P2_KM_H);
    expect(profilU1P2.vma).toBe(VMA_DEFAUT_P2_KM_H);
    expect(profilU2P2.vma).toBe(VMA_U2_KM_H);

    const u1P2 = executerBundle(contextePour(profilU1P2, VMA_DEFAUT_P2_KM_H));
    const u2P2 = executerBundle(contextePour(profilU2P2, VMA_DEFAUT_P2_KM_H));

    // U1 sans VMA : durée (tempo / heures de passage) et ravitaillement
    // modifiés sans toucher au code (Gherkin Alors + Ce que ce cas protège).
    // Pas d'exigence d'écart de « niveau » : 9 et 10 km/h restent dans le
    // même palier provisoire (Résultat attendu = durées seules).
    expect(minutesTotales(u1P2.temps)).toBeCloseTo(
      RESULTAT_ATTENDU.u1P2Min,
      2,
    );
    expect(minutesTotales(u1P2.temps)).not.toBeCloseTo(
      RESULTAT_ATTENDU.u1P1Min,
      2,
    );
    expect(u1P1.temps).not.toEqual(u1P2.temps);
    expect(u1P1.ravitaillement).not.toEqual(u1P2.ravitaillement);

    // U2 avec VMA : résultats strictement inchangés (Gherkin Et).
    expect(minutesTotales(u2P2.temps)).toBeCloseTo(RESULTAT_ATTENDU.u2Min, 2);
    expect(minutesTotales(u2P2.temps)).toBeCloseTo(
      minutesTotales(u2P1.temps),
      5,
    );
    expect(u2P2.temps).toEqual(u2P1.temps);
    expect(u2P2.niveau).toEqual(u2P1.niveau);
    expect(u2P2.ravitaillement).toEqual(u2P1.ravitaillement);

    // Hors portée : admin / paliers dynamiques (CASE-ADMIN-*, CASE-CALC-08).
  });
});
