/**
 * CASE-CALC-23 — Règles propres sentiers pilotes + grille générale cumulées
 * (SPEC-CALC-06 AC-3, REQ-029, R-06, R-19, ADR-003, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : hors panel / mixte → CASE-CALC-24 ;
 * pluie récente 48 h → CASE-CALC-26.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 *   calculation-context.types (via index calc/)
 * - niveaux `defavorable` / `a_risque` ← SHD-CST-001
 *   (`signature-shared.md` verdict.constants) — valeurs littérales alignées
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6)
 * - critères propres du sentier pilote passés en entrée (référentiel /
 *   trail hors import DAG ; signature-server-domain.md § acyclicité)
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

/** Niveaux SHD-CST-001 (signature-shared.md). */
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/** Données — grille générale pluie. */
const SEUIL_PLUIE_INCONFORT_MMH = 2;
const SEUIL_PLUIE_DANGER_MMH = 10;

/** Données — règle propre S2 radier submersible. */
const SEUIL_RADIER_MMH = 3;
const PLUIE_ZONE_C_MMH = 4.0;

/**
 * Grille générale (Données) : inconfort pluie ≥ 2 → défavorable ;
 * danger pluie ≥ 10 → à risque.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-23",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: SEUIL_PLUIE_INCONFORT_MMH,
      unite: "mm/h",
      libelleCondition: "Pluie horaire >= 2 mm/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
    Object.freeze({
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: SEUIL_PLUIE_DANGER_MMH,
      unite: "mm/h",
      libelleCondition: "Pluie horaire >= 10 mm/h",
      resultat: VERDICT_A_RISQUE,
      severite: "danger",
    }),
  ]),
});

/**
 * Règle propre R-06 du sentier pilote S2 (Données) :
 * radier submersible — pluie >= 3 mm/h → à risque.
 */
const REGLE_PROPRE_S2_RADIER = Object.freeze({
  identifiant: "radier-submersible-S2",
  sentier: "S2",
  libelle: "radier submersible",
  donnee: "pluie",
  agregation: "valeur_a_heure_passage",
  operateur: ">=",
  seuil: SEUIL_RADIER_MMH,
  unite: "mm/h",
  resultat: VERDICT_A_RISQUE,
  severite: "danger",
});

/** Passage S2 / Zone C à 09:00 (Données). */
const PASSAGE_S2 = Object.freeze({
  identifiant: "S2-P1",
  zone: "Zone C",
  sentier: "S2",
  sens: "aller" as const,
  passage: "aller" as const,
  heurePassage: "09:00",
  temperatureC: 21,
  ventRafalesKmh: 15,
  pluieMmh: PLUIE_ZONE_C_MMH,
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

function contexteVerdict(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: Object.freeze([PASSAGE_S2]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "S2",
        etat: "ouvert" as const,
        estPilote: true,
      }),
    ]),
    /** Critères / règles propres du panel pilote injectés (R-06). */
    reglesPropresSentiers: Object.freeze([REGLE_PROPRE_S2_RADIER]),
    criteresSentiersPilotes: Object.freeze([REGLE_PROPRE_S2_RADIER]),
    vigilances: Object.freeze([]),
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
  if (niveau === "favorable") return "favorable";
  if (niveau === "defavorable") return VERDICT_DEFAVORABLE;
  if (niveau === "a_risque" || niveau.includes("risque"))
    return VERDICT_A_RISQUE;
  return niveau;
}

type CritereLu = {
  libelle: string;
  zone: string;
  sentier: string;
  heure: string;
  passage: string;
  niveau: string;
  brut: Record<string, unknown>;
};

function criteresDuResultat(resultat: ResultatVerdict): CritereLu[] {
  const brut =
    resultat.criteresDeclenches ??
    resultat.criteres ??
    resultat.criteresEnCause ??
    resultat.problemes ??
    resultat.trace?.criteresDeclenches ??
    resultat.trace?.criteres;
  expect(brut, "liste des critères déclenchés absente").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);

  return (brut as readonly Record<string, unknown>[]).map((item) => {
    const libelle = enTexte(
      item.libelle ??
        item.nom ??
        item.critere ??
        item.type ??
        item.donnee ??
        item.regle ??
        "",
    );
    return {
      libelle,
      zone: enTexte(item.zone ?? item.secteur ?? ""),
      sentier: enTexte(
        item.sentier ?? item.nomSentier ?? item.sentierConcerne ?? "",
      ),
      heure: enTexte(
        item.heure ?? item.heurePassage ?? item.heureDeclenchement ?? "",
      ),
      passage: enTexte(item.passage ?? item.sens ?? item.sensPassage ?? "")
        .toLowerCase()
        .trim(),
      niveau: normaliserNiveau(
        item.niveau ?? item.verdict ?? item.resultat ?? item.severite,
      ),
      brut: item,
    };
  });
}

function critereGrillePluie(criteres: readonly CritereLu[]): CritereLu {
  const trouve = criteres.find((c) => {
    const cle = `${c.libelle} ${JSON.stringify(c.brut)}`.toLowerCase();
    const estRadier = cle.includes("radier");
    const estPluieGrille =
      (cle.includes("pluie") || cle.includes("grille")) && !estRadier;
    const estDefavorable =
      c.niveau === VERDICT_DEFAVORABLE || c.niveau.includes("inconfort");
    return estPluieGrille || (estDefavorable && !estRadier);
  });
  expect(
    trouve,
    "critère grille générale pluie (défavorable) absent",
  ).toBeDefined();
  return trouve as CritereLu;
}

function critereRadierS2(criteres: readonly CritereLu[]): CritereLu {
  const trouve = criteres.find((c) => {
    const cle =
      `${c.libelle} ${c.sentier} ${JSON.stringify(c.brut)}`.toLowerCase();
    return (
      cle.includes("radier") ||
      (c.sentier === "S2" &&
        (c.niveau === VERDICT_A_RISQUE || cle.includes("submersible")))
    );
  });
  expect(
    trouve,
    "critère règle propre « radier submersible » S2 absent",
  ).toBeDefined();
  return trouve as CritereLu;
}

describe("CASE-CALC-23 — règles propres pilotes et grille générale cumulées", () => {
  it("test_CASE_CALC_23_regles_propres_sentiers_pilotes_et_grille_generale", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const resultat = calculerVerdict(contexteVerdict());
    const criteres = criteresDuResultat(resultat);

    // Alors : grille générale déclenche l'inconfort pluie (4,0 ∈ [2, 10))
    const grille = critereGrillePluie(criteres);
    expect(
      grille.niveau === VERDICT_DEFAVORABLE ||
        grille.niveau.includes("inconfort") ||
        grille.niveau.includes("defavorable"),
      "critère grille = défavorable",
    ).toBe(true);

    // Et : règle propre S2 déclenche radier submersible (4,0 >= 3)
    // à Zone C / 09:00 / aller (Résultat attendu — asserts stricts)
    const radier = critereRadierS2(criteres);
    expect(
      radier.libelle.toLowerCase().includes("radier") ||
        JSON.stringify(radier.brut).toLowerCase().includes("radier"),
      "libellé radier submersible",
    ).toBe(true);
    expect(
      radier.sentier === "S2" || JSON.stringify(radier.brut).includes("S2"),
      "sentier S2",
    ).toBe(true);
    expect(radier.zone, "zone du radier").toBe("Zone C");
    expect(radier.heure, "heure du radier").toMatch(/09:00/);
    expect(radier.passage, "passage du radier").toBe("aller");
    expect(
      radier.niveau === VERDICT_A_RISQUE || radier.niveau.includes("risque"),
      "critère radier = à risque",
    ).toBe(true);

    // Cumul : les deux critères coexistent (la règle pilote n'écrase pas la grille)
    expect(
      criteres.length,
      "grille + radier au minimum",
    ).toBeGreaterThanOrEqual(2);
    expect(
      grille !== radier,
      "critère grille et critère radier doivent être distincts",
    ).toBe(true);

    // Et : verdict global = max(défavorable, à risque) = à risque
    expect(verdictDuResultat(resultat), "verdict global").toBe(
      VERDICT_A_RISQUE,
    );
  });
});
