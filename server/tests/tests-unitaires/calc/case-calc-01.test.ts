/**
 * CASE-CALC-01 — Temps estimé par tronçon, somme du parcours et filet
 * défensif sans altitude (SPEC-CALC-01 AC-1, REQ-005, R-05, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : monotonicité D+ → CASE-CALC-02 ; VMA par défaut → CASE-CALC-03 ;
 * cumul horaire aller/retour → CASE-CALC-04 ; propagation aval → CASE-CALC-39.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerTempsParcours` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-033 travel-time.engine, signature-server-domain.md)
 * - types de contexte ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - `arrondirTempsAffichage` ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md)
 */
import { describe, expect, it } from "vitest";

import { arrondirTempsAffichage } from "@meteosport/shared/utils/display-rounding.utils.js";

import {
  calculerTempsParcours,
  type ContexteCalcul,
  type ResultatTempsParcours,
  type TempsParTroncon,
} from "../../../src/domain/calc/index.js";

/** Données CASE — profil. */
const VMA_RENSEIGNEE_KM_H = 14;

/**
 * Règle d'effort équivalent injectée (CASE « règle … injectée en entrée »).
 * Valeurs provisoires d'allure alignées sur le jeu d'essai de CASE-CALC-02
 * (`allure = 6,0 km/h`, D+ neutre ici) afin d'obtenir les temps bruts de la
 * section Données ; formules exactes R-05 hors portée (CASE-CALC-36).
 */
const REGLE_EFFORT_EQUIVALENT = Object.freeze({
  identifiant: "effort-equivalent-provisoire",
  version: "essai-calc-01",
  referencePublique: "provisoire-attente-recette-R-05",
  allureKmH: 6,
  kmPar100mDenivelePositif: 1,
});

/**
 * Fixtures géométrie dérivées pour produire les temps Données à allure 6 km/h
 * sur plat (D+ = 0) : distance_km = temps_h × 6.
 * Assertions : uniquement les temps 45 / 62 / 33 et la somme 140 — pas les km.
 */
const TRONCON_T1 = Object.freeze({
  identifiant: "T1",
  longueurKm: 4.5,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([800, 800]),
});

const TRONCON_T2 = Object.freeze({
  identifiant: "T2",
  longueurKm: 6.2,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([800, 900]),
});

const TRONCON_T3 = Object.freeze({
  identifiant: "T3",
  longueurKm: 3.3,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: Object.freeze([900, 850]),
});

/** Cas limite 5 — altitudes absentes (null), aucun temps inventé. */
const TRONCON_SANS_ALT = Object.freeze({
  identifiant: "T_sans_alt",
  longueurKm: 4.5,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  altitudes: null,
});

/** Résultat attendu calculé à la main (section Données / Résultat attendu). */
const RESULTAT_ATTENDU = Object.freeze({
  tempsT1Min: 45,
  tempsT2Min: 62,
  tempsT3Min: 33,
  tempsTotalBrutMin: 140,
  tempsTotalAfficheMin: 140,
  avertissementsNominaux: 0,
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

function contexteNominal(): ContexteCalcul {
  return gelerProfond({
    profil: { vma: VMA_RENSEIGNEE_KM_H },
    trajet: {
      type: "choisi",
      troncons: [TRONCON_T1, TRONCON_T2, TRONCON_T3],
    },
    parametres: {
      pasArrondiAffichageMinutes: 5,
    },
    tablesRegles: {
      effortEquivalent: REGLE_EFFORT_EQUIVALENT,
    },
  }) as ContexteCalcul;
}

function contexteSansAltitude(): ContexteCalcul {
  return gelerProfond({
    profil: { vma: VMA_RENSEIGNEE_KM_H },
    trajet: {
      type: "choisi",
      troncons: [TRONCON_T1, TRONCON_SANS_ALT],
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
): number | null {
  const liste = resultat.tempsParTroncon as readonly TempsParTroncon[];
  const trouve = liste.find(
    (troncon) => troncon.identifiant === identifiant,
  );
  expect(
    trouve,
    `tronçon ${identifiant} absent du résultat tempsParTroncon`,
  ).toBeDefined();
  return trouve!.tempsMinutes;
}

function texteSignaux(resultat: ResultatTempsParcours): string {
  const avertissements = resultat.avertissements ?? [];
  const signalements = resultat.signalements ?? [];
  const trace = resultat.trace ?? {};
  const manques = (trace as { manques?: readonly unknown[] }).manques ?? [];
  return JSON.stringify({ avertissements, signalements, manques }).toLowerCase();
}

describe("CASE-CALC-01 — temps par tronçon, somme et filet altitude", () => {
  it("test_CASE_CALC_01_temps_par_troncon_somme_et_filet_altitude", () => {
    // --- Cas nominal : 3 tronçons avec altitudes, VMA renseignée ---
    const resultatNominal = calculerTempsParcours(contexteNominal());

    expect(tempsMinutesDuTroncon(resultatNominal, "T1")).toBe(
      RESULTAT_ATTENDU.tempsT1Min,
    );
    expect(tempsMinutesDuTroncon(resultatNominal, "T2")).toBe(
      RESULTAT_ATTENDU.tempsT2Min,
    );
    expect(tempsMinutesDuTroncon(resultatNominal, "T3")).toBe(
      RESULTAT_ATTENDU.tempsT3Min,
    );

    const sommeBrute =
      RESULTAT_ATTENDU.tempsT1Min +
      RESULTAT_ATTENDU.tempsT2Min +
      RESULTAT_ATTENDU.tempsT3Min;
    expect(sommeBrute).toBe(RESULTAT_ATTENDU.tempsTotalBrutMin);
    expect(resultatNominal.tempsTotalMinutes).toBe(
      RESULTAT_ATTENDU.tempsTotalBrutMin,
    );
    expect(resultatNominal.tempsTotalMinutes).toBe(
      (tempsMinutesDuTroncon(resultatNominal, "T1") as number) +
        (tempsMinutesDuTroncon(resultatNominal, "T2") as number) +
        (tempsMinutesDuTroncon(resultatNominal, "T3") as number),
    );

    // Arrondi d'affichage par pas de 5 min uniquement (calcul interne exact).
    expect(arrondirTempsAffichage(resultatNominal.tempsTotalMinutes!)).toBe(
      RESULTAT_ATTENDU.tempsTotalAfficheMin,
    );

    const avertissements = resultatNominal.avertissements ?? [];
    expect(avertissements.length).toBe(RESULTAT_ATTENDU.avertissementsNominaux);

    const signauxNominaux = texteSignaux(resultatNominal);
    expect(signauxNominaux.includes("défaut") || signauxNominaux.includes("defaut")).toBe(
      false,
    );
    expect(signauxNominaux.includes("altitude")).toBe(false);

    // --- Cas limite 5 : tronçon sans altitude ---
    const resultatSansAlt = calculerTempsParcours(contexteSansAltitude());

    expect(tempsMinutesDuTroncon(resultatSansAlt, "T_sans_alt")).toBeNull();
    expect(resultatSansAlt.tempsTotalMinutes).toBeNull();

    const signauxManque = texteSignaux(resultatSansAlt);
    expect(
      signauxManque.includes("altitude") ||
        signauxManque.includes("non_calculable") ||
        signauxManque.includes("non calculable") ||
        signauxManque.includes("manquant"),
      "le manque d'altitude doit être signalé explicitement aux calculs en aval",
    ).toBe(true);

    // Aucune altitude inventée pour T_sans_alt (reste null / non fournie).
    const tronconSansAlt = resultatSansAlt.tempsParTroncon.find(
      (t) => t.identifiant === "T_sans_alt",
    );
    expect(tronconSansAlt).toBeDefined();
    expect(
      (tronconSansAlt as TempsParTroncon & { altitudesInventees?: unknown })
        .altitudesInventees,
    ).toBeUndefined();
    expect(tronconSansAlt!.tempsMinutes).toBeNull();
  });
});
