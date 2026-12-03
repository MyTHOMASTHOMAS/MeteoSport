/**
 * CASE-CALC-05 — Allure de randonnée vs allure de trail déduite du palier
 * de niveau VMA (SPEC-CALC-01 AC-5, R-20, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : classification pure des paliers → CASE-CALC-06 / 07 ;
 * paliers intermédiaires R-20 → CASE-CALC-36.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `appliquerDefautsProfil`, `calculerTempsParcours` ←
 *   `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-031 + SRV-DOM-033 ; paliers lus en entrée,
 *   déduction mode sans appeler isolément user-level — hors CASE-CALC-06)
 * - types ← SRV-DOM-030 (`signature-server-domain.md`)
 */
import { describe, expect, it } from "vitest";

import {
  appliquerDefautsProfil,
  calculerTempsParcours,
  type ContexteCalcul,
  type ResultatTempsParcours,
} from "../../../src/domain/calc/index.js";

/** Données CASE — tronçon plat commun. */
const LONGUEUR_KM = 5.6;

/** Données CASE — % VMA paramétrés. */
const PCT_RANDONNEE = 50;
const PCT_TRAIL = 70;

/** Données CASE — vmaDefaut pour U_defaut. */
const VMA_DEFAUT_KM_H = 9;

/**
 * Paliers Données : débutant < 11 → randonnee ; confirmé >= 14 → trail.
 * (Classification nominale des libellés → CASE-CALC-06 ; ici seuls les modes.)
 */
const PALIERS_VMA = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 0,
    vmaxExclusive: 11,
    modeAllure: "randonnee" as const,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 14,
    vmaxExclusive: Number.POSITIVE_INFINITY,
    modeAllure: "trail" as const,
  }),
]);

const PARAMETRES = Object.freeze({
  vmaDefaut: VMA_DEFAUT_KM_H,
  pourcentageAllureRandonnee: PCT_RANDONNEE,
  pourcentageAllureTrail: PCT_TRAIL,
  paliersVma: PALIERS_VMA,
  pasArrondiAffichageMinutes: 5,
});

const TRONCON_PLAT = Object.freeze({
  identifiant: "T_plat",
  longueurKm: LONGUEUR_KM,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([500, 500]),
});

/** Résultat attendu calculé à la main. */
const RESULTAT_ATTENDU = Object.freeze({
  u1: Object.freeze({
    vma: 10,
    mode: "randonnee",
    allureKmH: 5.0,
    tempsMin: 67.2,
  }),
  u2: Object.freeze({
    vma: 16,
    mode: "trail",
    allureKmH: 11.2,
    tempsMin: 30.0,
  }),
  uDefaut: Object.freeze({
    mode: "randonnee",
    allureKmH: 4.5,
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

function contextePourProfil(profil: {
  vma: number | null;
}): ContexteCalcul {
  return gelerProfond({
    profil,
    trajet: {
      type: "choisi",
      troncons: [TRONCON_PLAT],
    },
    parametres: PARAMETRES,
    tablesRegles: {
      effortEquivalent: Object.freeze({
        identifiant: "effort-equivalent-provisoire",
        version: "essai-calc-05",
        kmPar100mDenivelePositif: 1,
      }),
    },
  }) as ContexteCalcul;
}

function modeAllureDuResultat(resultat: ResultatTempsParcours): string {
  const mode =
    resultat.modeAllure ??
    resultat.trace?.modeAllure ??
    (resultat as { allure?: { mode?: string } }).allure?.mode;
  expect(mode, "modeAllure absent du résultat").toBeDefined();
  return mode as string;
}

function allureKmHDuResultat(resultat: ResultatTempsParcours): number {
  const allure =
    resultat.allureKmH ??
    resultat.trace?.allureKmH ??
    (resultat as { allure?: { kmH?: number } }).allure?.kmH;
  expect(allure, "allureKmH absente du résultat").toBeDefined();
  return allure as number;
}

describe("CASE-CALC-05 — allure randonnée vs trail selon palier VMA", () => {
  it("test_CASE_CALC_05_allure_randonnee_vs_trail_selon_palier_vma", () => {
    // --- U1 : VMA 10 → palier bas → randonnée 50 % → 67,2 min ---
    const resultatU1 = calculerTempsParcours(
      contextePourProfil({ vma: RESULTAT_ATTENDU.u1.vma }),
    );
    expect(modeAllureDuResultat(resultatU1)).toBe(RESULTAT_ATTENDU.u1.mode);
    expect(allureKmHDuResultat(resultatU1)).toBe(RESULTAT_ATTENDU.u1.allureKmH);
    expect(resultatU1.tempsTotalMinutes).toBe(RESULTAT_ATTENDU.u1.tempsMin);

    // --- U2 : VMA 16 → palier haut → trail 70 % → 30,0 min ---
    const resultatU2 = calculerTempsParcours(
      contextePourProfil({ vma: RESULTAT_ATTENDU.u2.vma }),
    );
    expect(modeAllureDuResultat(resultatU2)).toBe(RESULTAT_ATTENDU.u2.mode);
    expect(allureKmHDuResultat(resultatU2)).toBe(RESULTAT_ATTENDU.u2.allureKmH);
    expect(resultatU2.tempsTotalMinutes).toBe(RESULTAT_ATTENDU.u2.tempsMin);

    // --- U_defaut : VMA null + vmaDefaut 9 → randonnée (jamais trail par défaut) ---
    const profilDefaut = appliquerDefautsProfil(
      gelerProfond({
        profil: { vma: null },
        parametres: PARAMETRES,
      }),
    );
    const resultatDefaut = calculerTempsParcours(
      contextePourProfil({ vma: profilDefaut.vma }),
    );
    expect(modeAllureDuResultat(resultatDefaut)).toBe(
      RESULTAT_ATTENDU.uDefaut.mode,
    );
    expect(allureKmHDuResultat(resultatDefaut)).toBe(
      RESULTAT_ATTENDU.uDefaut.allureKmH,
    );
    expect(modeAllureDuResultat(resultatDefaut)).not.toBe("trail");
  });
});
