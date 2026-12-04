/**
 * CASE-CALC-33 — Reproductibilité absolue des calculs et invariance à
 * l'horloge système, à l'ordre d'entrée et à IA_ACTIVE (SPEC-CALC-08 AC-1,
 * REQ-107, R-05, ADR-008, ADR-011 ; cas limite 1).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : points d'eau → CASE-CALC-18 ; textes types → CASE-CALC-28 ;
 * jeux JSON → CASE-CALC-34 ; sensibilité paramètre → CASE-CALC-35.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerTempsParcours`, `calculerNiveauUtilisateur`, `calculerQuantites`,
 *   `calculerEquipement`, `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-033 / 032 / 034 / 035 / 037 ; types SRV-DOM-030 ;
 *   signature-server-domain.md)
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — `now` injecté ADR-011 pt 6
 * - arrondis d'affichage ← `@meteosport/shared/utils/display-rounding.utils.js`
 *   (SHD-UTL-002, signature-shared.md) — temps 5 min, eau 0,25 L, kcal 100
 * - forme de tables injectées conforme SRV-DOM-005 / SRV-CFG-005
 *   (ADR-008 pt 5–6) — hors code
 * - tri canonique interne des moteurs (SRV-UTL-002) : non importé ici ;
 *   prouvé par deepEqual après permutation des collections
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  arrondirEauAffichage,
  arrondirEnergieAffichage,
  arrondirTempsAffichage,
} from "@meteosport/shared/utils/display-rounding.utils.js";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerEquipement,
  calculerNiveauUtilisateur,
  calculerQuantites,
  calculerTempsParcours,
  calculerVerdict,
  type ContexteCalcul,
  type ResultatEquipement,
  type ResultatNiveauUtilisateur,
  type ResultatQuantites,
  type ResultatTempsParcours,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";

/** Vue d'inspection permissive de `ResultatQuantites` : variantes de noms de champs tolérées par le CASE. */
type ResultatQuantitesInspecte = ResultatQuantites & {
  readonly quantiteCaloriesKcal?: unknown;
  readonly quantiteEauLitres?: unknown;
};

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données CASE — `now` injecté (Horloge), identique E1 / E2. */
const NOW_INJECTE_ISO = "2026-06-15T06:00:00.000+04:00";
const NOW_INJECTE = Object.freeze(new Date(NOW_INJECTE_ISO));

/** Données CASE — instants système distincts (vi.setSystemTime). */
const T_SYSTEME_1_ISO = "2026-06-15T07:00:00.000Z";
const T_SYSTEME_2_ISO = "2026-12-01T18:30:00.000Z";

/** Heure de départ saisie (entrée explicite, pas l'horloge système). */
const HEURE_DEPART_ISO = "2026-06-15T06:00:00.000+04:00";

const HORLOGE: Horloge = {
  maintenant: () => new Date(NOW_INJECTE.getTime()),
};

/** Profil et paramètres provisoires du jeu d'essai (périmètre 01–04 + 06). */
const PROFIL = Object.freeze({
  vma: 14,
  poidsKg: 70,
});

const PALIERS_VMA = Object.freeze([
  Object.freeze({
    identifiant: "debutant",
    vminInclusive: 0,
    vmaxExclusive: 11,
  }),
  Object.freeze({
    identifiant: "intermediaire",
    vminInclusive: 11,
    vmaxExclusive: 14,
  }),
  Object.freeze({
    identifiant: "confirme",
    vminInclusive: 14,
    vmaxExclusive: 24,
  }),
]);

const REGLE_EFFORT_EQUIVALENT = Object.freeze({
  identifiant: "effort-equivalent-provisoire",
  version: "essai-calc-33",
  referencePublique: "provisoire-attente-recette-R-05",
  allureKmH: 6,
  kmPar100mDenivelePositif: 1,
  pourcentageVmaTrail: 60,
});

const REGLE_RAVITAILLEMENT = Object.freeze({
  identifiant: "ravitaillement-provisoire",
  version: "essai-calc-33",
  referencePublique: "provisoire-attente-recette-R-05",
  eauBaseLitresParHeure: 0.5,
  caloriesBaseParHeure: 400,
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
  coefficientsThermiquesEau: Object.freeze([
    Object.freeze({ temperatureMinC: 0, temperatureMaxC: 25, coefficient: 1 }),
    Object.freeze({
      temperatureMinC: 25,
      temperatureMaxC: 32,
      coefficient: 1.2,
    }),
    Object.freeze({
      temperatureMinC: 32,
      temperatureMaxC: 50,
      coefficient: 1.5,
    }),
  ]),
});

const GRILLE_EQUIPEMENT = Object.freeze({
  identifiant: "equipement-provisoire-REQ-012",
  version: "essai-calc-33",
  referencePublique: "provisoire-attente-recette-REQ-012",
  listeBase: Object.freeze([
    "Chaussures adaptées",
    "Réserve d'eau",
    "Trousse de secours",
  ]),
  lignes: Object.freeze([
    Object.freeze({
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 0.5,
      unite: "mm/h",
      libelleCondition: "Pluie >= 0,5 mm/h",
      article: "Veste imperméable",
    }),
    Object.freeze({
      donnee: "indiceUv",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 6,
      unite: "",
      libelleCondition: "UV >= 6",
      article: "Lunettes de soleil",
    }),
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 60,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 60 km/h",
      article: "Coupe-vent",
    }),
  ]),
});

const GRILLE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-33",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 45,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 45 km/h",
      resultat: "defavorable",
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 80,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 80 km/h",
      resultat: "a_risque",
      severite: "danger",
    }),
    Object.freeze({
      donnee: "temperature",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 28,
      unite: "°C",
      libelleCondition: "Température élevée >= 28 °C",
      resultat: "defavorable",
      severite: "inconfort",
    }),
  ]),
});

/**
 * Critères / règles nommées (ordre nominal E1 ; inversé pour E2 —
 * Données CASE « Prévisions et critères inversés »).
 */
const CRITERES_NOMINAUX = Object.freeze([
  Object.freeze({
    identifiant: "critere-vent-A",
    donnee: "ventRafales",
    agregation: "valeur_a_heure_passage",
    operateur: ">=",
    seuil: 45,
    unite: "km/h",
    libelleCondition: "Vent en rafales >= 45 km/h",
    resultat: "defavorable",
    severite: "inconfort",
  }),
  Object.freeze({
    identifiant: "critere-temp-B",
    donnee: "temperature",
    agregation: "valeur_a_heure_passage",
    operateur: ">=",
    seuil: 28,
    unite: "°C",
    libelleCondition: "Température élevée >= 28 °C",
    resultat: "defavorable",
    severite: "inconfort",
  }),
]);

/** Prévisions par zone (ordre nominal E1 ; inversé pour E2). */
const PREVISIONS_NOMINALES = Object.freeze([
  Object.freeze({
    identifiant: "prev-zone-A",
    zone: "Zone A",
    dateProducteur: "2026-06-15T05:00:00.000+04:00",
    temperatureC: 24,
    ventRafalesKmh: 50,
    pluieMmh: 0.8,
    indiceUv: 7,
  }),
  Object.freeze({
    identifiant: "prev-zone-B",
    zone: "Zone B",
    dateProducteur: "2026-06-15T05:00:00.000+04:00",
    temperatureC: 22,
    ventRafalesKmh: 20,
    pluieMmh: 0,
    indiceUv: 5,
  }),
]);

const TRONCONS = Object.freeze([
  Object.freeze({
    identifiant: "T1",
    zone: "Zone A",
    sentier: "Sentier Pilote Nord",
    sens: "aller" as const,
    longueurKm: 4.5,
    denivelePositifM: 100,
    deniveleNegatifM: 0,
    altitudes: Object.freeze([800, 900]),
  }),
  Object.freeze({
    identifiant: "T2",
    zone: "Zone B",
    sentier: "Sentier Pilote Nord",
    sens: "aller" as const,
    longueurKm: 3.0,
    denivelePositifM: 0,
    deniveleNegatifM: 50,
    altitudes: Object.freeze([900, 850]),
  }),
]);

const PASSAGES = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    zone: "Zone A",
    sentier: "Sentier Pilote Nord",
    sens: "aller" as const,
    heurePassage: "06:45",
    temperatureC: 24,
    ventRafalesKmh: 50,
    pluieMmh: 0.8,
    indiceUv: 7,
  }),
  Object.freeze({
    identifiant: "P2",
    zone: "Zone B",
    sentier: "Sentier Pilote Nord",
    sens: "aller" as const,
    heurePassage: "07:15",
    temperatureC: 22,
    ventRafalesKmh: 20,
    pluieMmh: 0,
    indiceUv: 5,
  }),
]);

const VIGILANCES = Object.freeze([]);

const ETATS_SENTIERS = Object.freeze([
  Object.freeze({
    sentier: "Sentier Pilote Nord",
    etat: "ouvert" as const,
    estPilote: true,
  }),
]);

const PARAMETRES = Object.freeze({
  vmaParDefautKmH: 10,
  pasArrondiAffichageMinutes: 5,
  pasArrondiEauL: 0.25,
  pasArrondiCaloriesKcal: 100,
  pourcentageVmaTrail: 60,
  allureRandonneeKmH: 4,
});

type PipelineCalcul = {
  readonly temps: ResultatTempsParcours;
  readonly niveau: ResultatNiveauUtilisateur;
  readonly ravitaillement: ResultatQuantites;
  readonly equipement: ResultatEquipement;
  readonly verdict: ResultatVerdict;
};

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

function inverserCollection<T>(items: readonly T[]): readonly T[] {
  return Object.freeze([...items].reverse());
}

/**
 * Contexte complet du périmètre SPEC-CALC-01..04 + 06.
 * `iaActive` est passé pour prouver l'indépendance (cas limite 1) —
 * les moteurs purs ne doivent pas s'en servir.
 */
function contextePipeline(options: {
  readonly iaActive: boolean;
  readonly previsions: readonly (typeof PREVISIONS_NOMINALES)[number][];
  readonly criteres: readonly (typeof CRITERES_NOMINAUX)[number][];
}): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instantReference: NOW_INJECTE_ISO,
    now: NOW_INJECTE_ISO,
    heureDepart: HEURE_DEPART_ISO,
    iaActive: options.iaActive,
    profil: PROFIL,
    trajet: {
      type: "choisi",
      troncons: TRONCONS,
      passages: PASSAGES,
    },
    previsions: options.previsions,
    criteres: options.criteres,
    criteresSentiersPilotes: options.criteres,
    vigilances: VIGILANCES,
    etatsSentiers: ETATS_SENTIERS,
    parametres: PARAMETRES,
    tablesRegles: {
      effortEquivalent: REGLE_EFFORT_EQUIVALENT,
      paliersVma: PALIERS_VMA,
      ravitaillement: REGLE_RAVITAILLEMENT,
      equipement: GRILLE_EQUIPEMENT,
      grilleGenerale: GRILLE_VERDICT,
      verdict: GRILLE_VERDICT,
    },
  });
}

/**
 * Pipeline pur du périmètre AC-1 (hors points d'eau / textes types).
 * Chaque moteur reçoit le même contexte figé (ADR-008 pt 2).
 */
function executerPipeline(contexte: ContexteCalcul): PipelineCalcul {
  return {
    temps: calculerTempsParcours(contexte),
    niveau: calculerNiveauUtilisateur(contexte),
    ravitaillement: calculerQuantites(contexte),
    equipement: calculerEquipement(contexte),
    verdict: calculerVerdict(contexte),
  };
}

function minutesBrutes(resultat: ResultatTempsParcours): number | null {
  const brut =
    resultat.tempsTotalMinutes ??
    resultat.dureeTotaleMinutes ??
    resultat.trace?.tempsTotalMinutes;
  return brut === undefined ? null : brut;
}

function eauBrute(resultat: ResultatQuantitesInspecte): number | null {
  const brut =
    resultat.eauLitres ??
    resultat.eau ??
    resultat.quantiteEauLitres ??
    resultat.trace?.eauLitres;
  return brut === undefined ? null : (brut as number | null);
}

function caloriesBrutes(resultat: ResultatQuantitesInspecte): number | null {
  const brut =
    resultat.caloriesKcal ??
    resultat.calories ??
    resultat.nourritureKcal ??
    resultat.quantiteCaloriesKcal ??
    resultat.trace?.caloriesKcal;
  return brut === undefined ? null : (brut as number | null);
}

describe("CASE-CALC-33 — reproductibilité absolue et invariance IA_ACTIVE", () => {
  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);
    vi.useFakeTimers({ toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("test_CASE_CALC_33_reproductibilite_absolue_et_invariance_ia", () => {
    // --- Exécution E1 : T1, ordre nominal, IA_ACTIVE = false ---
    vi.setSystemTime(new Date(T_SYSTEME_1_ISO));
    expect(HORLOGE.maintenant().toISOString()).toBe(
      new Date(NOW_INJECTE_ISO).toISOString(),
    );
    expect(new Date().toISOString()).toBe(
      new Date(T_SYSTEME_1_ISO).toISOString(),
    );

    const contexteE1 = contextePipeline({
      iaActive: false,
      previsions: PREVISIONS_NOMINALES,
      criteres: CRITERES_NOMINAUX,
    });
    const e1 = executerPipeline(contexteE1);

    // --- Exécution E2 : T2 ≠ T1, collections inversées, IA_ACTIVE = true ---
    vi.setSystemTime(new Date(T_SYSTEME_2_ISO));
    expect(HORLOGE.maintenant().toISOString()).toBe(
      new Date(NOW_INJECTE_ISO).toISOString(),
    );
    expect(new Date().toISOString()).toBe(
      new Date(T_SYSTEME_2_ISO).toISOString(),
    );
    expect(new Date().toISOString()).not.toBe(
      new Date(T_SYSTEME_1_ISO).toISOString(),
    );

    const contexteE2 = contextePipeline({
      iaActive: true,
      previsions: inverserCollection(PREVISIONS_NOMINALES),
      criteres: inverserCollection(CRITERES_NOMINAUX),
    });
    const e2 = executerPipeline(contexteE2);

    // Ordre d'entrée bien distinct (préconditions du scénario).
    expect(
      (
        contexteE1.previsions as
          readonly { readonly identifiant?: string }[] | undefined
      )?.[0]?.identifiant,
    ).toBe("prev-zone-A");
    expect(
      (
        contexteE2.previsions as
          readonly { readonly identifiant?: string }[] | undefined
      )?.[0]?.identifiant,
    ).toBe("prev-zone-B");
    expect(
      (
        contexteE1.criteres as
          readonly { readonly identifiant?: string }[] | undefined
      )?.[0]?.identifiant,
    ).toBe("critere-vent-A");
    expect(
      (
        contexteE2.criteres as
          readonly { readonly identifiant?: string }[] | undefined
      )?.[0]?.identifiant,
    ).toBe("critere-temp-B");
    expect(contexteE1.iaActive).toBe(false);
    expect(contexteE2.iaActive).toBe(true);

    // --- Résultat attendu : deepEqual champ par champ (périmètre 01–04 + 06) ---
    expect(e1.temps).toEqual(e2.temps);
    expect(e1.niveau).toEqual(e2.niveau);
    expect(e1.ravitaillement).toEqual(e2.ravitaillement);
    expect(e1.equipement).toEqual(e2.equipement);
    expect(e1.verdict).toEqual(e2.verdict);

    // Grandeurs brutes + arrondis d'affichage (SHD-UTL-002) strictement égaux.
    const minutesE1 = minutesBrutes(e1.temps);
    const minutesE2 = minutesBrutes(e2.temps);
    expect(minutesE1).toEqual(minutesE2);
    if (typeof minutesE1 === "number" && typeof minutesE2 === "number") {
      expect(arrondirTempsAffichage(minutesE1)).toEqual(
        arrondirTempsAffichage(minutesE2),
      );
    }

    const eauE1 = eauBrute(e1.ravitaillement);
    const eauE2 = eauBrute(e2.ravitaillement);
    expect(eauE1).toEqual(eauE2);
    if (typeof eauE1 === "number" && typeof eauE2 === "number") {
      expect(arrondirEauAffichage(eauE1)).toEqual(arrondirEauAffichage(eauE2));
    }

    const kcalE1 = caloriesBrutes(e1.ravitaillement);
    const kcalE2 = caloriesBrutes(e2.ravitaillement);
    expect(kcalE1).toEqual(kcalE2);
    if (typeof kcalE1 === "number" && typeof kcalE2 === "number") {
      expect(arrondirEnergieAffichage(kcalE1)).toEqual(
        arrondirEnergieAffichage(kcalE2),
      );
    }

    // Aucune assertion sur points d'eau (CASE-CALC-18) ni textes types (CASE-CALC-28).
  });
});
