/**
 * CASE-CALC-16 — Déduplication des équipements et agrégation des motifs
 * multi-zones / multi-passages (SPEC-CALC-04 AC-3, REQ-012, cas limite 1,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : 4 familles de seuils → CASE-CALC-14 ;
 * prévision absente/périmée → CASE-CALC-17 ;
 * déclenchement retour seul → CASE-CALC-15.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerEquipement` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-035 equipment.engine, signature-server-domain.md ;
 *   candidat confirmé CASE-ARCH-27)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6, 8 équipement)
 */
import { describe, expect, it } from "vitest";

import {
  calculerEquipement,
  type ContexteCalcul,
  type ResultatEquipement,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/**
 * Grille injectée (Données) : seuil pluie >= 0,5 mm/h → Veste imperméable,
 * Protection de sac. Une ligne = un article (ADR-008 pt 6).
 */
const GRILLE_EQUIPEMENT = Object.freeze({
  identifiant: "equipement-provisoire-REQ-012",
  version: "essai-calc-16",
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

/**
 * Trois passages déclenchants (Données) — pluie > 0,5 mm/h partout.
 */
const PASSAGES = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    zone: "Zone A",
    sens: "aller" as const,
    heurePassage: "08:00",
    pluieMmh: 1.2,
  }),
  Object.freeze({
    identifiant: "P2",
    zone: "Zone B",
    sens: "aller" as const,
    heurePassage: "10:00",
    pluieMmh: 2.5,
  }),
  Object.freeze({
    identifiant: "P1",
    zone: "Zone A",
    sens: "retour" as const,
    heurePassage: "13:00",
    pluieMmh: 0.8,
  }),
]);

/** Résultat attendu — unicité + 3 déclenchements dans le motif. */
const ARTICLES_PLUIE = Object.freeze([
  "Veste imperméable",
  "Protection de sac",
]);

const DECLENCHEMENTS_ATTENDUS = Object.freeze([
  Object.freeze({ zone: "Zone A", heure: "08:00" }),
  Object.freeze({ zone: "Zone B", heure: "10:00" }),
  Object.freeze({ zone: "Zone A", heure: "13:00" }),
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

function contexteEquipement(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: PASSAGES,
    },
    tablesRegles: {
      equipement: GRILLE_EQUIPEMENT,
    },
  }) as unknown as ContexteCalcul;
}

type ArticleLu = {
  nom: string;
  motifsTexte: string;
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

    return { nom, motifsTexte };
  });
}

function occurrences(noms: readonly string[], cible: string): number {
  return noms.filter((n) => n === cible).length;
}

describe("CASE-CALC-16 — déduplication équipements et agrégation motifs", () => {
  it("test_CASE_CALC_16_deduplication_equipements_et_agregation_motifs", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const resultat = calculerEquipement(contexteEquipement());
    const articles = articlesDuResultat(resultat);
    const noms = articles.map((a) => a.nom);

    // Alors : chaque article pluie n'apparaît qu'une seule fois (jamais 3)
    for (const article of ARTICLES_PLUIE) {
      expect(
        occurrences(noms, article),
        `« ${article} » doit apparaître exactement 1 fois (cas limite 1)`,
      ).toBe(1);
    }

    // Et : unicité globale des identifiants d'équipement dans la liste
    expect(new Set(noms).size, "doublons d'identifiants dans la liste").toBe(
      noms.length,
    );

    // Et : motif agrégé contient les 3 déclenchements
    for (const article of ARTICLES_PLUIE) {
      const trouve = articles.find((a) => a.nom === article);
      expect(trouve, `article « ${article} » absent`).toBeDefined();
      const motif = (trouve as ArticleLu).motifsTexte;
      expect(
        motif.length,
        `motif agrégé vide pour « ${article} »`,
      ).toBeGreaterThan(0);

      for (const declenchement of DECLENCHEMENTS_ATTENDUS) {
        expect(
          motif,
          `motif « ${article} » sans zone « ${declenchement.zone} » pour ${declenchement.heure}`,
        ).toContain(declenchement.zone);
        expect(
          motif,
          `motif « ${article} » sans heure « ${declenchement.heure} »`,
        ).toContain(declenchement.heure);
      }

      // Les trois créneaux distincts sont bien tous présents
      expect(motif).toContain("08:00");
      expect(motif).toContain("10:00");
      expect(motif).toContain("13:00");
      expect(motif).toContain("Zone A");
      expect(motif).toContain("Zone B");
    }
  });
});
