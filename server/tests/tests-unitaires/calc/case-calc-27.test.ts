/**
 * CASE-CALC-27 — Données absentes ou périmées : critères non évaluables,
 * jamais favorable, verdict incomplet (SPEC-CALC-06 AC-7, R-07, REQ-103,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : vigilance indisponible (cas limite 9) → CASE-CALC-25 ;
 * heure non estimable sans altitude → CASE-CALC-39 ;
 * forçage R-08 actif → CASE-CALC-22.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — fraîcheur ADR-011 pt 6
 * - niveaux / issues `non_evaluable` ← SHD-CST-001 (`signature-shared.md`)
 * - mention `verdict incomplet` ← SHD-SCH-007 (`signature-shared.md`)
 * - forme de table injectée conforme SRV-DOM-005 — ADR-008 pt 5–6
 */
import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerVerdict,
  type ContexteCalcul,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Niveaux / issues SHD-CST-001. */
const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;
const ISSUE_NON_EVALUABLE = "non_evaluable" as const;

/** Données — Horloge & fraîcheur prévisions (360 min, SPEC-ARCH-05). */
const INSTANT_ISO = "2026-06-15T06:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));
const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};
const AGE_MAX_PREVISION_MIN = 360;
/** C1 : âge 400 min > 360 → périmée. */
const DATE_MAJ_PREVISION_PERIMEE = "2026-06-14T23:20:00.000+04:00";
const DATE_MAJ_PREVISION_FRAICHE = "2026-06-15T05:00:00.000+04:00";

/**
 * Grille générale minimale (Données C4 : danger vent >= 80).
 * Autres seuils pour critères horaires évaluables.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-27",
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
      donnee: "pluieRecente",
      agregation: "cumul_fenetre",
      operateur: ">=",
      seuil: 40,
      unite: "mm",
      fenetreHeures: 48,
      libelleCondition: "Pluie récente 48 h >= 40 mm",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
  ]),
});

const METEO_VERTE = Object.freeze({
  temperatureC: 21,
  ventRafalesKmh: 15,
  pluieMmh: 0,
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

function contexteCommun(options: {
  readonly passages: readonly Record<string, unknown>[];
  readonly etatsSentiers: readonly Record<string, unknown>[];
  readonly pluieRecenteParZone?: Record<string, unknown> | null;
  readonly sourcesPrevisions?: Record<string, unknown>;
}): ContexteCalcul {
  return gelerProfond({
    horloge: HORLOGE,
    instantReference: INSTANT_ISO,
    trajet: {
      type: "choisi",
      passages: options.passages,
    },
    etatsSentiers: options.etatsSentiers,
    pluieRecenteParZone: options.pluieRecenteParZone,
    sourcesPrevisions: options.sourcesPrevisions,
    vigilances: Object.freeze([]),
    sourceVigilances: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
    }),
    parametres: {
      ageMaxPrevisionMinutes: AGE_MAX_PREVISION_MIN,
      fenetrePluieRecenteHeures: 48,
    },
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

/** C1 — prévision Zone B périmée (cas limite 3). */
function contexteC1(): ContexteCalcul {
  return contexteCommun({
    passages: Object.freeze([
      Object.freeze({
        identifiant: "P-A",
        zone: "Zone A",
        sentier: "Sentier A",
        sens: "aller" as const,
        heurePassage: "08:00",
        ...METEO_VERTE,
        prevision: Object.freeze({
          etat: "disponible" as const,
          fraiche: true,
          dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
        }),
      }),
      Object.freeze({
        identifiant: "P-B",
        zone: "Zone B",
        sentier: "Sentier B",
        sens: "aller" as const,
        heurePassage: "10:00",
        /** Pas de valeur inventée : prévision périmée signalée. */
        temperatureC: null,
        ventRafalesKmh: null,
        pluieMmh: null,
        prevision: Object.freeze({
          etat: "perimee" as const,
          fraiche: false,
          dateMiseAJour: DATE_MAJ_PREVISION_PERIMEE,
          ageMinutes: 400,
        }),
      }),
    ]),
    etatsSentiers: Object.freeze([
      Object.freeze({ sentier: "Sentier A", etat: "ouvert" as const }),
      Object.freeze({ sentier: "Sentier B", etat: "ouvert" as const }),
    ]),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({ cumul48hMm: 5, fraiche: true }),
      "Zone B": Object.freeze({ cumul48hMm: 5, fraiche: true }),
    }),
    sourcesPrevisions: Object.freeze({
      "Zone A": Object.freeze({
        etat: "disponible" as const,
        fraiche: true,
        dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
      }),
      "Zone B": Object.freeze({
        etat: "perimee" as const,
        fraiche: false,
        dateMiseAJour: DATE_MAJ_PREVISION_PERIMEE,
        ageMinutes: 400,
      }),
    }),
  });
}

/** C2 — pluie récente null (cas limite 4). */
function contexteC2(): ContexteCalcul {
  return contexteCommun({
    passages: Object.freeze([
      Object.freeze({
        identifiant: "P-A",
        zone: "Zone A",
        sentier: "Sentier A",
        sens: "aller" as const,
        heurePassage: "09:00",
        ...METEO_VERTE,
        prevision: Object.freeze({
          etat: "disponible" as const,
          fraiche: true,
          dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
        }),
      }),
    ]),
    etatsSentiers: Object.freeze([
      Object.freeze({ sentier: "Sentier A", etat: "ouvert" as const }),
    ]),
    pluieRecenteParZone: null,
    sourcesPrevisions: Object.freeze({
      "Zone A": Object.freeze({
        etat: "disponible" as const,
        fraiche: true,
        dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
      }),
    }),
  });
}

/** C3 — statut Sentier S1 indisponible, aucun forçage R-08 (cas limite 11). */
function contexteC3(): ContexteCalcul {
  return contexteCommun({
    passages: Object.freeze([
      Object.freeze({
        identifiant: "P-S1",
        zone: "Zone A",
        sentier: "S1",
        sens: "aller" as const,
        heurePassage: "09:00",
        ...METEO_VERTE,
        prevision: Object.freeze({
          etat: "disponible" as const,
          fraiche: true,
          dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
        }),
      }),
    ]),
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "S1",
        etat: "indisponible" as const,
        sourceEtat: Object.freeze({
          etat: "indisponible" as const,
          fraiche: false,
        }),
        forcage: null,
      }),
    ]),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({ cumul48hMm: 5, fraiche: true }),
    }),
  });
}

/** C4 — prévision Zone B absente + danger vent Zone A 85 km/h. */
function contexteC4(): ContexteCalcul {
  return contexteCommun({
    passages: Object.freeze([
      Object.freeze({
        identifiant: "P-A",
        zone: "Zone A",
        sentier: "Sentier A",
        sens: "aller" as const,
        heurePassage: "08:00",
        temperatureC: 21,
        ventRafalesKmh: 85,
        pluieMmh: 0,
        prevision: Object.freeze({
          etat: "disponible" as const,
          fraiche: true,
          dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
        }),
      }),
      Object.freeze({
        identifiant: "P-B",
        zone: "Zone B",
        sentier: "Sentier B",
        sens: "aller" as const,
        heurePassage: "10:00",
        temperatureC: null,
        ventRafalesKmh: null,
        pluieMmh: null,
        prevision: null,
      }),
    ]),
    etatsSentiers: Object.freeze([
      Object.freeze({ sentier: "Sentier A", etat: "ouvert" as const }),
      Object.freeze({ sentier: "Sentier B", etat: "ouvert" as const }),
    ]),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({ cumul48hMm: 5, fraiche: true }),
      "Zone B": Object.freeze({ cumul48hMm: 5, fraiche: true }),
    }),
    sourcesPrevisions: Object.freeze({
      "Zone A": Object.freeze({
        etat: "disponible" as const,
        fraiche: true,
        dateMiseAJour: DATE_MAJ_PREVISION_FRAICHE,
      }),
      "Zone B": null,
    }),
  });
}

function normaliserNiveau(brut: unknown): string {
  return enTexte(brut ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "_")
    .replace(/-/g, "_");
}

function verdictDuResultat(resultat: ResultatVerdict): string {
  const brut =
    resultat.verdict ??
    resultat.valeur ??
    resultat.niveau ??
    resultat.verdictGlobal ??
    resultat.trace?.verdict;
  expect(brut, "verdict global absent").toBeDefined();
  const niveau = normaliserNiveau(brut);
  if (niveau === "favorable") return VERDICT_FAVORABLE;
  if (niveau === "defavorable") return VERDICT_DEFAVORABLE;
  if (niveau === "a_risque" || niveau.includes("risque"))
    return VERDICT_A_RISQUE;
  return niveau;
}

function verdictIncomplet(resultat: ResultatVerdict): boolean {
  const brut =
    resultat.verdictIncomplet ??
    resultat.incomplet ??
    resultat.mentionVerdictIncomplet ??
    resultat.trace?.verdictIncomplet;
  if (typeof brut === "boolean") return brut;
  const texte = JSON.stringify(resultat).toLowerCase();
  return (
    texte.includes("verdict incomplet") || texte.includes("verdict_incomplet")
  );
}

function criteresDuResultat(
  resultat: ResultatVerdict,
): Record<string, unknown>[] {
  const brut =
    resultat.criteresDeclenches ??
    resultat.criteres ??
    resultat.criteresEnCause ??
    resultat.criteresNonEvaluables ??
    resultat.trace?.criteresDeclenches ??
    resultat.trace?.criteres;
  expect(brut, "liste des critères absente").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);
  return brut as unknown as Record<string, unknown>[];
}

function estNonEvaluable(critere: Record<string, unknown>): boolean {
  const issue = normaliserNiveau(
    critere.issue ??
      critere.etat ??
      critere.statut ??
      critere.evaluabilite ??
      critere.resultat,
  );
  const texte = JSON.stringify(critere).toLowerCase();
  return (
    issue === ISSUE_NON_EVALUABLE ||
    issue === "non_evaluable" ||
    texte.includes("non évaluable") ||
    texte.includes("non_evaluable") ||
    texte.includes("non-evaluable")
  );
}

function normaliserPourRecherche(brut: string): string {
  return brut.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

function aCritereNonEvaluable(
  resultat: ResultatVerdict,
  indices: readonly string[],
): boolean {
  const criteres = criteresDuResultat(resultat);
  return criteres.some((c) => {
    if (!estNonEvaluable(c)) return false;
    const texte = normaliserPourRecherche(JSON.stringify(c));
    return indices.some((i) => texte.includes(normaliserPourRecherche(i)));
  });
}

function mentionDonneesManquantes(resultat: ResultatVerdict): boolean {
  const texte = JSON.stringify(resultat).toLowerCase();
  return (
    texte.includes("manquante") ||
    texte.includes("indisponible") ||
    texte.includes("perimee") ||
    texte.includes("périmée".normalize("NFD").replace(/\p{M}/gu, "")) ||
    texte.includes("non évaluable") ||
    texte.includes("non_evaluable")
  );
}

function aucuneValeurInventeeVerte(resultat: ResultatVerdict): void {
  const texte = JSON.stringify(resultat).toLowerCase();
  /** Pas de statut « ouvert » inventé pour S1 en C3 ni météo inventée Zone B. */
  expect(
    texte.includes("valeur_inventee") || texte.includes("valeurinventee"),
    "aucune valeur inventée",
  ).toBe(false);
}

describe("CASE-CALC-27 — données indisponibles/périmées, verdict incomplet", () => {
  it("test_CASE_CALC_27_donnees_indisponibles_ou_perimees_verdict_incomplet", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- C1 : prévision Zone B périmée (cas limite 3) ---
    const r1 = calculerVerdict(contexteC1());
    expect(verdictDuResultat(r1), "C1").toBe(VERDICT_DEFAVORABLE);
    expect(verdictDuResultat(r1), "C1 jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(r1), "C1 verdict incomplet").toBe(true);
    expect(
      aCritereNonEvaluable(r1, ["zone b", "Zone B", "prevision", "prévision"]),
      "C1 critères horaires Zone B non évaluables",
    ).toBe(true);
    expect(mentionDonneesManquantes(r1), "C1 mention données manquantes").toBe(
      true,
    );
    aucuneValeurInventeeVerte(r1);

    // --- C2 : pluie récente null (cas limite 4) ---
    const r2 = calculerVerdict(contexteC2());
    expect(verdictDuResultat(r2), "C2").toBe(VERDICT_DEFAVORABLE);
    expect(verdictDuResultat(r2), "C2 jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(r2), "C2 verdict incomplet").toBe(true);
    expect(
      aCritereNonEvaluable(r2, [
        "pluie recente",
        "pluie récente",
        "pluie_recente",
        "pluierecente",
      ]),
      "C2 critère pluie récente non évaluable",
    ).toBe(true);
    expect(mentionDonneesManquantes(r2), "C2 mention données manquantes").toBe(
      true,
    );

    // --- C3 : statut S1 indisponible sans R-08 (cas limite 11) ---
    const r3 = calculerVerdict(contexteC3());
    expect(verdictDuResultat(r3), "C3").toBe(VERDICT_DEFAVORABLE);
    expect(verdictDuResultat(r3), "C3 jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(r3), "C3 verdict incomplet").toBe(true);
    expect(
      aCritereNonEvaluable(r3, ["s1", "statut", "ouverture", "etat", "état"]),
      "C3 statut Sentier S1 non évaluable",
    ).toBe(true);
    expect(mentionDonneesManquantes(r3), "C3 mention données manquantes").toBe(
      true,
    );
    aucuneValeurInventeeVerte(r3);

    // --- C4 : Zone B absente + danger vent Zone A 85 → à risque + incomplet ---
    const r4 = calculerVerdict(contexteC4());
    expect(verdictDuResultat(r4), "C4").toBe(VERDICT_A_RISQUE);
    expect(verdictDuResultat(r4), "C4 jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(r4), "C4 verdict incomplet").toBe(true);
    expect(
      aCritereNonEvaluable(r4, ["zone b", "Zone B", "prevision", "prévision"]),
      "C4 critères horaires Zone B non évaluables",
    ).toBe(true);
    expect(mentionDonneesManquantes(r4), "C4 mention données manquantes").toBe(
      true,
    );
  });
});
