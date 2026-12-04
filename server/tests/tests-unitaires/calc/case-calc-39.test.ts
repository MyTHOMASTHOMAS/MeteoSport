/**
 * CASE-CALC-39 — Heure de passage non estimable (tronçon sans altitude) :
 * critères horaires non évaluables et verdict incomplet (SPEC-CALC-06 AC-8,
 * SPEC-CALC-01 cas limite 5 / SPEC-CALC-06 cas limite 10, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : source externe absente/périmée R-07 → CASE-CALC-27 ;
 * détection initiale sans altitude (moteur temps) → CASE-CALC-01 ;
 * ravitaillement / équipement → CASE-CALC-09, CASE-CALC-15.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 *   calculation-context.types (via index calc/)
 * - niveaux / `non_evaluable` ← SHD-CST-001 (`signature-shared.md`)
 * - mention `verdict incomplet` ← SHD-SCH-007 (`signature-shared.md`)
 * - forme de table injectée conforme SRV-DOM-005 — ADR-008 pt 5–6
 * - heures / altitudes passées en entrée (temps SRV-DOM-033 hors portée ;
 *   pas d'invention d'heure ici)
 */
import { describe, expect, it } from "vitest";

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

/** Météo verte T1 / Zone A (Données) — sources fraîches. */
const METEO_VERTE = Object.freeze({
  temperatureC: 21,
  ventRafalesKmh: 15,
  pluieMmh: 0,
});

const DATE_MAJ_FRAICHE = "2026-06-15T05:00:00.000+04:00";

/** Grille minimale pour critères horaires (évaluables seulement avec heure). */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-39",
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
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 2,
      unite: "mm/h",
      libelleCondition: "Pluie horaire >= 2 mm/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
  ]),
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

/**
 * T1 : altitude présente, heure 07:30 Zone A.
 * T2 : altitude = null → heurePassage null (non estimable) Zone B.
 */
function passages(options: {
  readonly meteoT2: Record<string, unknown> | null;
}): readonly Record<string, unknown>[] {
  return Object.freeze([
    Object.freeze({
      identifiant: "T1",
      troncon: "T1",
      zone: "Zone A",
      sentier: "S1",
      sens: "aller" as const,
      heurePassage: "07:30",
      altitudes: Object.freeze([800, 900]),
      altitude: 850,
      ...METEO_VERTE,
      prevision: Object.freeze({
        etat: "disponible" as const,
        fraiche: true,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
    }),
    Object.freeze({
      identifiant: "T2",
      troncon: "T2",
      zone: "Zone B",
      sentier: "S2",
      sens: "aller" as const,
      /** Non estimable — jamais extrapolée (Données). */
      heurePassage: null,
      altitudes: null,
      altitude: null,
      /** Pas de condition horaire inventée malgré sources fraîches. */
      ...(options.meteoT2 ?? {
        temperatureC: null,
        ventRafalesKmh: null,
        pluieMmh: null,
      }),
      heurePassageNonEstimable: true,
      motifHeureNonEstimable: "altitude_absente",
      prevision: Object.freeze({
        etat: "disponible" as const,
        fraiche: true,
        dateMiseAJour: DATE_MAJ_FRAICHE,
      }),
    }),
  ]);
}

function contexteSousCasA(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: passages({ meteoT2: null }),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({ sentier: "S1", etat: "ouvert" as const }),
      Object.freeze({ sentier: "S2", etat: "ouvert" as const }),
    ]),
    vigilances: Object.freeze([]),
    sourceVigilances: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_FRAICHE,
    }),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({ cumul48hMm: 5, fraiche: true }),
      "Zone B": Object.freeze({ cumul48hMm: 5, fraiche: true }),
    }),
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

/** Sous-cas B : S1 fermé R-02 + même filet altitude. */
function contexteSousCasB(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: passages({ meteoT2: null }),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "S1",
        etat: "ferme" as const,
        motifFermeture: "R-02",
      }),
      Object.freeze({ sentier: "S2", etat: "ouvert" as const }),
    ]),
    vigilances: Object.freeze([]),
    sourceVigilances: Object.freeze({
      etat: "disponible" as const,
      fraiche: true,
      dateMiseAJour: DATE_MAJ_FRAICHE,
    }),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({ cumul48hMm: 5, fraiche: true }),
      "Zone B": Object.freeze({ cumul48hMm: 5, fraiche: true }),
    }),
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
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
    texte.includes("non évaluable") ||
    texte.includes("non_evaluable") ||
    texte.includes("non-evaluable")
  );
}

function criteresHorairesZoneBNonEvaluables(
  resultat: ResultatVerdict,
): boolean {
  const criteres = criteresDuResultat(resultat);
  const surZoneBOuT2 = criteres.filter((c) => {
    const texte = JSON.stringify(c).toLowerCase();
    return (
      texte.includes("zone b") ||
      texte.includes("t2") ||
      (texte.includes("horaire") && texte.includes("b"))
    );
  });
  expect(
    surZoneBOuT2.length,
    "au moins un critère horaire T2 / Zone B attendu",
  ).toBeGreaterThan(0);
  return surZoneBOuT2.every((c) => estNonEvaluable(c));
}

function heurePassageT2(resultat: ResultatVerdict): unknown {
  const passages =
    resultat.heuresPassage ??
    resultat.passages ??
    resultat.troncons ??
    resultat.trace?.heuresPassage ??
    resultat.trace?.passages;
  if (Array.isArray(passages)) {
    const t2 = passages.find((p) => {
      const o = p as Record<string, unknown>;
      const id = enTexte(o.identifiant ?? o.troncon ?? o.id ?? "");
      const zone = enTexte(o.zone ?? "");
      return id === "T2" || zone === "Zone B";
    }) as Record<string, unknown> | undefined;
    if (t2) {
      return t2.heurePassage ?? t2.heure ?? null;
    }
  }
  /** Repli : champ dédié. */
  const dedie =
    (resultat as { heurePassageT2?: unknown }).heurePassageT2 ??
    (resultat as { trace?: { heurePassageT2?: unknown } }).trace
      ?.heurePassageT2;
  return dedie === undefined ? null : dedie;
}

function aucuneHeureInventeeZoneB(resultat: ResultatVerdict): void {
  const heure = heurePassageT2(resultat);
  expect(
    heure === null || heure === undefined || heure === "",
    "heure T2 / Zone B doit rester null (jamais extrapolée)",
  ).toBe(true);

  const texte = JSON.stringify(resultat).toLowerCase();
  /** Pas d'heure inventée type HH:MM rattachée à une évaluation horaire Zone B déclenchée. */
  const criteres = criteresDuResultat(resultat);
  for (const c of criteres) {
    const t = JSON.stringify(c).toLowerCase();
    if (!(t.includes("zone b") || t.includes('"t2"'))) continue;
    if (estNonEvaluable(c)) continue;
    const heureCritere = c.heure ?? c.heurePassage;
    expect(
      heureCritere === null ||
        heureCritere === undefined ||
        heureCritere === "",
      "pas d'heure inventée sur critère Zone B / T2",
    ).toBe(true);
  }

  expect(
    texte.includes("heure_inventee") || texte.includes("heureinventee"),
    "aucune heure inventée",
  ).toBe(false);
}

describe("CASE-CALC-39 — heure non estimable, critères non évaluables, verdict incomplet", () => {
  it("test_CASE_CALC_39_heure_passage_non_estimable_criteres_non_evaluables_et_verdict_incomplet", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- Sous-cas A : sans autre danger → défavorable + incomplet ---
    const resultatA = calculerVerdict(contexteSousCasA());
    aucuneHeureInventeeZoneB(resultatA);
    expect(
      criteresHorairesZoneBNonEvaluables(resultatA),
      "A : critères horaires T2 / Zone B non évaluables",
    ).toBe(true);
    expect(verdictDuResultat(resultatA), "A verdict").toBe(VERDICT_DEFAVORABLE);
    expect(verdictDuResultat(resultatA), "A jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(resultatA), "A verdict incomplet").toBe(true);

    // --- Sous-cas B : S1 fermé R-02 → à risque + incomplet ---
    const resultatB = calculerVerdict(contexteSousCasB());
    aucuneHeureInventeeZoneB(resultatB);
    expect(
      criteresHorairesZoneBNonEvaluables(resultatB),
      "B : critères horaires T2 / Zone B non évaluables",
    ).toBe(true);
    expect(verdictDuResultat(resultatB), "B verdict").toBe(VERDICT_A_RISQUE);
    expect(verdictDuResultat(resultatB), "B jamais favorable").not.toBe(
      VERDICT_FAVORABLE,
    );
    expect(verdictIncomplet(resultatB), "B verdict incomplet").toBe(true);

    /** Résultat attendu : à risque motivé par S1 fermé R-02. */
    const texteB = JSON.stringify(resultatB).toLowerCase();
    const criteresB = criteresDuResultat(resultatB);
    const fermetureS1 = criteresB.some((c) => {
      const t = JSON.stringify(c).toLowerCase();
      return (
        (t.includes("s1") || t.includes("ferme") || t.includes("fermeture")) &&
        (t.includes("r-02") || t.includes("r_02") || t.includes("ferme"))
      );
    });
    expect(
      fermetureS1 ||
        (texteB.includes("s1") &&
          (texteB.includes("r-02") || texteB.includes("ferme"))),
      "B : présence S1 fermé R-02 (danger qui relève à « à risque »)",
    ).toBe(true);
  });
});
