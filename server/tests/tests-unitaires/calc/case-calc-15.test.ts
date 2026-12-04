/**
 * CASE-CALC-15 — Couverture aller/retour (seuil au retour seul) et heure
 * de passage non estimable (SPEC-CALC-04 AC-2, REQ-012, R-03, ADR-003,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : déduplication multi-passages → CASE-CALC-16 ;
 * prévision absente/périmée R-07 → CASE-CALC-17 ;
 * 4 familles de seuils → CASE-CALC-14.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerEquipement` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-035 equipment.engine, signature-server-domain.md ;
 *   candidat confirmé CASE-ARCH-27)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6)
 */
import { describe, expect, it } from "vitest";

import {
  calculerEquipement,
  type ContexteCalcul,
  type ResultatEquipement,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Vue d'inspection permissive de `ResultatEquipement` : variantes de noms de champs tolérées par le CASE. */
type ResultatEquipementInspecte = ResultatEquipement & {
  readonly heuresPassees?: unknown;
};

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/**
 * Grille REQ-012 (Données) : seuil pluie >= 0,5 mm/h → Veste imperméable,
 * Protection de sac. Liste de base provisoire (même grille SPEC-CALC-04).
 */
const GRILLE_EQUIPEMENT = Object.freeze({
  identifiant: "equipement-provisoire-REQ-012",
  version: "essai-calc-15",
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
      donnee: "pluie",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 0.5,
      unite: "mm/h",
      libelleCondition: "Pluie >= 0,5 mm/h",
      article: "Protection de sac",
    }),
  ]),
});

const LISTE_BASE = Object.freeze([
  "Chaussures adaptées",
  "Réserve d'eau",
  "Trousse de secours",
]);

const AJOUTS_PLUIE = Object.freeze(["Veste imperméable", "Protection de sac"]);

/**
 * Parcours A — cas limite 3 (Données) : pluie uniquement au retour Zone 1.
 * Aller calme (0 mm/h) ; retour 13:00 pluie 3,0 mm/h.
 */
const PASSAGES_PARCOURS_A = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    zone: "Zone 1",
    sens: "aller" as const,
    heurePassage: "07:00",
    pluieMmh: 0,
    ventRafalesKmh: 15,
    altitudes: Object.freeze([800, 900]),
  }),
  Object.freeze({
    identifiant: "P2",
    zone: "Zone 2",
    sens: "aller" as const,
    heurePassage: "09:00",
    pluieMmh: 0,
    ventRafalesKmh: 20,
    altitudes: Object.freeze([900, 1100]),
  }),
  Object.freeze({
    identifiant: "P1",
    zone: "Zone 1",
    sens: "retour" as const,
    heurePassage: "13:00",
    pluieMmh: 3.0,
    ventRafalesKmh: 15,
    altitudes: Object.freeze([900, 800]),
  }),
]);

/**
 * Parcours B — cas limite 6 (Données) : T2 sans altitude → heure Zone 2 null.
 * Données météo Zone 2 présentes mais non exploitables sans heure.
 */
const PASSAGES_PARCOURS_B = Object.freeze([
  Object.freeze({
    identifiant: "T1",
    zone: "Zone 1",
    sens: "aller" as const,
    heurePassage: "07:00",
    pluieMmh: 0,
    altitudes: Object.freeze([800, 900]),
  }),
  Object.freeze({
    identifiant: "T2",
    zone: "Zone 2",
    sens: "aller" as const,
    /** Heure non estimable (altitude absente en amont). */
    heurePassage: null,
    pluieMmh: 2.5,
    ventRafalesKmh: 40,
    altitudes: null,
  }),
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

function contexteEquipement(
  passages: readonly Record<string, unknown>[],
): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages,
    },
    tablesRegles: {
      equipement: GRILLE_EQUIPEMENT,
    },
  }) as unknown as ContexteCalcul;
}

type ArticleLu = {
  nom: string;
  motifsTexte: string;
  estBase: boolean;
};

function articlesDuResultat(resultat: ResultatEquipement): ArticleLu[] {
  const brut =
    resultat.equipements ??
    resultat.articles ??
    resultat.liste ??
    resultat.trace?.equipements;
  expect(brut, "liste d'équipement absente du résultat").toBeDefined();
  expect(Array.isArray(brut)).toBe(true);

  return (brut as unknown as readonly Record<string, unknown>[]).map((item) => {
    const nom = enTexte(
      item.nom ?? item.libelle ?? item.article ?? item.designation ?? "",
    );
    expect(nom.length, "article sans nom").toBeGreaterThan(0);

    const motifsBruts =
      item.motifs ?? item.motif ?? item.raisons ?? item.justifications;
    let motifsTexte = "";
    if (typeof motifsBruts === "string") {
      motifsTexte = motifsBruts;
    } else if (Array.isArray(motifsBruts)) {
      motifsTexte = motifsBruts
        .map((m) =>
          typeof m === "string"
            ? m
            : [
                (m as Record<string, unknown>).condition,
                (m as Record<string, unknown>).libelleCondition,
                (m as Record<string, unknown>).zone,
                (m as Record<string, unknown>).sens ??
                  (m as Record<string, unknown>).passage,
                (m as Record<string, unknown>).heure ??
                  (m as Record<string, unknown>).heurePassage,
                (m as Record<string, unknown>).valeurObservee ??
                  (m as Record<string, unknown>).valeur,
              ]
                .filter((v) => v !== undefined && v !== null)
                .map(enTexte)
                .join(" "),
        )
        .join(" | ");
    } else if (motifsBruts && typeof motifsBruts === "object") {
      const m = motifsBruts as Record<string, unknown>;
      motifsTexte = [
        m.condition,
        m.libelleCondition,
        m.zone,
        m.sens ?? m.passage,
        m.heure ?? m.heurePassage,
        m.valeurObservee ?? m.valeur,
      ]
        .filter((v) => v !== undefined && v !== null)
        .map(enTexte)
        .join(" ");
    }

    const estBase = Boolean(
      item.estBase ?? item.base ?? item.depuisListeBase ?? false,
    );

    return { nom, motifsTexte, estBase };
  });
}

function nomsArticles(articles: readonly ArticleLu[]): string[] {
  return articles.map((a) => a.nom);
}

function articleNomme(articles: readonly ArticleLu[], nom: string): ArticleLu {
  const trouve = articles.find((a) => a.nom === nom);
  expect(trouve, `article « ${nom} » absent`).toBeDefined();
  return trouve as ArticleLu;
}

/**
 * Avertissements / portions non évaluables (cas limite 6).
 */
function textesSignalement(resultat: ResultatEquipement): string {
  const candidats: unknown[] = [
    resultat.avertissements,
    resultat.messages,
    resultat.signalements,
    resultat.portionsNonEvaluables,
    resultat.zonesNonEvaluables,
    resultat.trace?.avertissements,
    resultat.trace?.portionsNonEvaluables,
  ];

  const morceaux: string[] = [];
  for (const c of candidats) {
    if (typeof c === "string") {
      morceaux.push(c);
    } else if (Array.isArray(c)) {
      for (const el of c) {
        if (typeof el === "string") {
          morceaux.push(el);
        } else if (el && typeof el === "object") {
          morceaux.push(
            [
              (el as Record<string, unknown>).message,
              (el as Record<string, unknown>).motif,
              (el as Record<string, unknown>).zone,
              (el as Record<string, unknown>).libelle,
            ]
              .filter((v) => v !== undefined && v !== null)
              .map(enTexte)
              .join(" "),
          );
        }
      }
    }
  }
  return morceaux.join(" | ");
}

function heuresInventeesZone2(resultat: ResultatEquipementInspecte): unknown[] {
  const trace = resultat.trace;
  const passagesEvalues =
    resultat.passagesEvalues ??
    resultat.heuresPassees ??
    trace?.passagesEvalues ??
    trace?.heuresInventees ??
    [];
  if (!Array.isArray(passagesEvalues)) {
    return [];
  }
  return passagesEvalues.filter((p) => {
    if (!p || typeof p !== "object") {
      return false;
    }
    const zone = enTexte(
      (p as Record<string, unknown>).zone ??
        (p as Record<string, unknown>).nomZone ??
        "",
    );
    const heure =
      (p as Record<string, unknown>).heure ??
      (p as Record<string, unknown>).heurePassage;
    return zone.includes("Zone 2") && heure !== null && heure !== undefined;
  });
}

describe("CASE-CALC-15 — couverture aller/retour et heure non estimable", () => {
  it("test_CASE_CALC_15_couverture_aller_retour_et_heure_non_estimable", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- Parcours A : cas limite 3 (seuil pluie au retour seul) ---
    const resultatA = calculerEquipement(
      contexteEquipement(PASSAGES_PARCOURS_A),
    );
    const articlesA = articlesDuResultat(resultatA);
    const nomsA = nomsArticles(articlesA);

    // Alors : Veste imperméable + Protection de sac recommandées
    for (const ajout of AJOUTS_PLUIE) {
      expect(nomsA, `ajout pluie manquant « ${ajout} »`).toContain(ajout);
    }

    // Et : motif pointe Zone 1, retour, 13:00 et 3,0 mm/h
    for (const ajout of AJOUTS_PLUIE) {
      const article = articleNomme(articlesA, ajout);
      const motif = article.motifsTexte;
      expect(motif, `motif vide pour « ${ajout} »`).toMatch(/Zone\s*1/i);
      expect(
        motif.toLowerCase(),
        `motif « ${ajout} » sans mention retour`,
      ).toMatch(/retour/);
      expect(motif, `motif « ${ajout} » sans 13:00`).toContain("13:00");
      expect(motif, `motif « ${ajout} » sans valeur 3,0 mm/h`).toMatch(
        /3([.,]0)?/,
      );
      // Pas de déclenchement imputé à l'aller calme (07:00 / Zone 2 09:00)
      expect(motif, `motif « ${ajout} » ne doit pas citer 07:00`).not.toContain(
        "07:00",
      );
      expect(motif, `motif « ${ajout} » ne doit pas citer 09:00`).not.toContain(
        "09:00",
      );
    }

    // --- Parcours B : cas limite 6 (heure Zone 2 non estimable) ---
    const resultatB = calculerEquipement(
      contexteEquipement(PASSAGES_PARCOURS_B),
    );
    const articlesB = articlesDuResultat(resultatB);
    const nomsB = nomsArticles(articlesB);

    // Alors : liste de base conservée ; pas d'ajout pluie (Zone 1 calme, Zone 2 non évaluée)
    for (const base of LISTE_BASE) {
      expect(nomsB, `base manquante « ${base} »`).toContain(base);
    }
    for (const ajout of AJOUTS_PLUIE) {
      expect(
        nomsB,
        `ajout météo indû « ${ajout} » alors que Zone 2 n'est pas évaluable`,
      ).not.toContain(ajout);
    }

    // Et : aucune heure inventée pour Zone 2
    expect(
      heuresInventeesZone2(resultatB),
      "heure inventée pour Zone 2 (cas limite 6)",
    ).toHaveLength(0);

    // Et : avertissement explicite signalant la portion non évaluable (Zone 2)
    const signalement = textesSignalement(resultatB);
    expect(
      signalement.length,
      "avertissement / drapeau portion non évaluable absent",
    ).toBeGreaterThan(0);
    expect(signalement, "signalement doit nommer Zone 2").toMatch(/Zone\s*2/i);
    expect(
      signalement.toLowerCase(),
      "signalement doit indiquer non évaluable / équipement météo non évalué",
    ).toMatch(/non\s*évalu|non\s*estim|équipement|horaire|passage/);
  });
});
