/**
 * CASE-CALC-21 — Verdict à trois valeurs, gravité maximale et double
 * verdict choisi / conseillé (SPEC-CALC-06 AC-1, REQ-029, R-02, R-19,
 * ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : motifs zone/heure/forçage R-08 → CASE-CALC-22 ;
 * règles sentiers pilotes → CASE-CALC-23 ;
 * incomplétude donnée / heure → CASE-CALC-27, CASE-CALC-39.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 *   calculation-context.types (via index calc/)
 * - niveaux `favorable` / `defavorable` / `a_risque` ← SHD-CST-001
 *   (`signature-shared.md` verdict.constants) — valeurs littérales alignées
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6)
 * - états de sentiers passés en entrée (trail/ SRV-DOM-046 hors import DAG ;
 *   signature-server-domain.md § garantie d'acyclicité)
 */
import { describe, expect, it } from "vitest";

import {
  calculerVerdict,
  type ContexteCalcul,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Niveaux SHD-CST-001 (signature-shared.md). */
const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/**
 * Grille générale paramétrée (Données CASE — R-19, provisoire avant
 * validation client). Inconfort → défavorable ; danger → à risque.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-21",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 45,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 45 km/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 80,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 80 km/h",
      resultat: VERDICT_A_RISQUE,
      severite: "danger",
    }),
    Object.freeze({
      donnee: "temperature",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 28,
      unite: "°C",
      libelleCondition: "Température élevée >= 28 °C",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "temperature",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 34,
      unite: "°C",
      libelleCondition: "Température élevée >= 34 °C",
      resultat: VERDICT_A_RISQUE,
      severite: "danger",
    }),
    Object.freeze({
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 2,
      unite: "mm/h",
      libelleCondition: "Pluie horaire >= 2 mm/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 10,
      unite: "mm/h",
      libelleCondition: "Pluie horaire >= 10 mm/h",
      resultat: VERDICT_A_RISQUE,
      severite: "danger",
    }),
  ]),
});

type PassageMeteo = {
  readonly identifiant: string;
  readonly zone: string;
  readonly sentier: string;
  readonly sens: "aller" | "retour";
  readonly heurePassage: string;
  readonly temperatureC: number;
  readonly ventRafalesKmh: number;
  readonly pluieMmh: number;
};

type EtatSentier = {
  readonly sentier: string;
  readonly etat: "ouvert" | "ferme";
};

/** S1 — tous critères sous seuils d'inconfort, sentiers ouverts. */
const PASSAGES_S1 = Object.freeze([
  Object.freeze({
    identifiant: "S1-P1",
    zone: "Zone calme",
    sentier: "Sentier Vert",
    sens: "aller" as const,
    heurePassage: "09:00",
    temperatureC: 22,
    ventRafalesKmh: 20,
    pluieMmh: 0,
  }),
]);

const ETATS_S1 = Object.freeze([
  Object.freeze({ sentier: "Sentier Vert", etat: "ouvert" as const }),
]);

/** S2 — vent inconfort 50 km/h Zone A, reste vert. */
const PASSAGES_S2 = Object.freeze([
  Object.freeze({
    identifiant: "S2-P1",
    zone: "Zone A",
    sentier: "Sentier A",
    sens: "aller" as const,
    heurePassage: "10:00",
    temperatureC: 22,
    ventRafalesKmh: 50,
    pluieMmh: 0,
  }),
]);

const ETATS_S2 = Object.freeze([
  Object.freeze({ sentier: "Sentier A", etat: "ouvert" as const }),
]);

/**
 * S3 choisi (cas limite 7) — Aller inconfort 50 km/h + Sommet danger 85 km/h.
 */
const PASSAGES_S3_CHOISI = Object.freeze([
  Object.freeze({
    identifiant: "S3-Aller",
    zone: "Zone A",
    sentier: "Sentier Aller",
    sens: "aller" as const,
    heurePassage: "08:00",
    temperatureC: 22,
    ventRafalesKmh: 50,
    pluieMmh: 0,
  }),
  Object.freeze({
    identifiant: "S3-Sommet",
    zone: "Zone B",
    sentier: "Sentier Sommet",
    sens: "aller" as const,
    heurePassage: "11:00",
    temperatureC: 20,
    ventRafalesKmh: 85,
    pluieMmh: 0,
  }),
]);

const ETATS_S3_CHOISI = Object.freeze([
  Object.freeze({ sentier: "Sentier Aller", etat: "ouvert" as const }),
  Object.freeze({ sentier: "Sentier Sommet", etat: "ouvert" as const }),
]);

/** S3 conseillé — variante abritée, inconfort chaleur 29 °C. */
const PASSAGES_S3_CONSEILLE = Object.freeze([
  Object.freeze({
    identifiant: "S3-Var",
    zone: "Variante abritée",
    sentier: "Sentier Abrite",
    sens: "aller" as const,
    heurePassage: "09:00",
    temperatureC: 29,
    ventRafalesKmh: 25,
    pluieMmh: 0,
  }),
]);

const ETATS_S3_CONSEILLE = Object.freeze([
  Object.freeze({ sentier: "Sentier Abrite", etat: "ouvert" as const }),
]);

/**
 * S4 choisi (cas limite 8) — météo verte, Sentier X fermé R-02.
 */
const PASSAGES_S4_CHOISI = Object.freeze([
  Object.freeze({
    identifiant: "S4-P1",
    zone: "Zone X",
    sentier: "Sentier X",
    sens: "aller" as const,
    heurePassage: "09:00",
    temperatureC: 20,
    ventRafalesKmh: 15,
    pluieMmh: 0,
  }),
]);

const ETATS_S4_CHOISI = Object.freeze([
  Object.freeze({ sentier: "Sentier X", etat: "ferme" as const }),
]);

/** S4 conseillé — variante ouverte, météo verte. */
const PASSAGES_S4_CONSEILLE = Object.freeze([
  Object.freeze({
    identifiant: "S4-Var",
    zone: "Variante ouverte",
    sentier: "Sentier Ouvert",
    sens: "aller" as const,
    heurePassage: "09:00",
    temperatureC: 20,
    ventRafalesKmh: 15,
    pluieMmh: 0,
  }),
]);

const ETATS_S4_CONSEILLE = Object.freeze([
  Object.freeze({ sentier: "Sentier Ouvert", etat: "ouvert" as const }),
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

function contexteVerdict(options: {
  readonly typeTrajet: "choisi" | "conseille";
  readonly passages: readonly PassageMeteo[];
  readonly etatsSentiers: readonly EtatSentier[];
}): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: options.typeTrajet,
      passages: options.passages,
    },
    /** États fournis en entrée (pas d'import trail/ — Double DAG). */
    etatsSentiers: options.etatsSentiers,
    /** Pas de vigilance majeure dans ce CASE. */
    vigilances: Object.freeze([]),
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

function normaliserVerdict(brut: unknown): string {
  expect(brut, "verdict absent du résultat").toBeDefined();
  const texte = String(brut)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");

  if (texte === "favorable") {
    return VERDICT_FAVORABLE;
  }
  if (texte === "defavorable") {
    return VERDICT_DEFAVORABLE;
  }
  if (texte === "a_risque" || texte === "arisque" || texte.includes("risque")) {
    return VERDICT_A_RISQUE;
  }
  return texte;
}

function verdictDuResultat(resultat: ResultatVerdict): string {
  const brut =
    resultat.verdict ??
    resultat.valeur ??
    resultat.niveau ??
    resultat.verdictGlobal ??
    resultat.trace?.verdict;
  return normaliserVerdict(brut);
}

describe("CASE-CALC-21 — verdict trois valeurs, max sévérité, double verdict", () => {
  it("test_CASE_CALC_21_verdict_trois_valeurs_max_severite_et_double_verdict", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- S1 : aucun seuil franchi → favorable ---
    const resultatS1 = calculerVerdict(
      contexteVerdict({
        typeTrajet: "choisi",
        passages: PASSAGES_S1,
        etatsSentiers: ETATS_S1,
      }),
    );
    expect(verdictDuResultat(resultatS1), "S1").toBe(VERDICT_FAVORABLE);

    // --- S2 : vent inconfort 50 >= 45 → défavorable ---
    const resultatS2 = calculerVerdict(
      contexteVerdict({
        typeTrajet: "choisi",
        passages: PASSAGES_S2,
        etatsSentiers: ETATS_S2,
      }),
    );
    expect(verdictDuResultat(resultatS2), "S2").toBe(VERDICT_DEFAVORABLE);

    // --- S3 choisi : max(inconfort, danger) = danger → à risque ---
    const resultatS3Choisi = calculerVerdict(
      contexteVerdict({
        typeTrajet: "choisi",
        passages: PASSAGES_S3_CHOISI,
        etatsSentiers: ETATS_S3_CHOISI,
      }),
    );
    expect(verdictDuResultat(resultatS3Choisi), "S3 choisi").toBe(
      VERDICT_A_RISQUE,
    );

    // --- S3 conseillé (cas limite 7) : chaleur 29 >= 28 → défavorable ---
    const resultatS3Conseille = calculerVerdict(
      contexteVerdict({
        typeTrajet: "conseille",
        passages: PASSAGES_S3_CONSEILLE,
        etatsSentiers: ETATS_S3_CONSEILLE,
      }),
    );
    expect(verdictDuResultat(resultatS3Conseille), "S3 conseillé").toBe(
      VERDICT_DEFAVORABLE,
    );

    // Séparation stricte choisi / conseillé (cas limite 7)
    expect(
      verdictDuResultat(resultatS3Choisi),
      "S3 : choisi et conseillé doivent différer",
    ).not.toBe(verdictDuResultat(resultatS3Conseille));

    // --- S4 choisi (cas limite 8) : sentier fermé R-02 → à risque ---
    const resultatS4Choisi = calculerVerdict(
      contexteVerdict({
        typeTrajet: "choisi",
        passages: PASSAGES_S4_CHOISI,
        etatsSentiers: ETATS_S4_CHOISI,
      }),
    );
    expect(verdictDuResultat(resultatS4Choisi), "S4 choisi").toBe(
      VERDICT_A_RISQUE,
    );

    // --- S4 conseillé : variante ouverte, météo verte → favorable ---
    const resultatS4Conseille = calculerVerdict(
      contexteVerdict({
        typeTrajet: "conseille",
        passages: PASSAGES_S4_CONSEILLE,
        etatsSentiers: ETATS_S4_CONSEILLE,
      }),
    );
    expect(verdictDuResultat(resultatS4Conseille), "S4 conseillé").toBe(
      VERDICT_FAVORABLE,
    );

    // Séparation stricte choisi / conseillé aussi sur S4
    expect(
      verdictDuResultat(resultatS4Choisi),
      "S4 : choisi et conseillé doivent différer",
    ).not.toBe(verdictDuResultat(resultatS4Conseille));
  });
});
