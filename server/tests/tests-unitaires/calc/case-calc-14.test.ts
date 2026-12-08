/**
 * CASE-CALC-14 — Équipement adapté aux seuils météo (pluie, soleil, froid,
 * vent) et socle de base fixe (SPEC-CALC-04 AC-1, REQ-012, R-03, ADR-003,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : couverture aller/retour + heure non estimable → CASE-CALC-15 ;
 * déduplication multi-zones → CASE-CALC-16 ;
 * prévision absente/périmée → CASE-CALC-17.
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

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/**
 * Grille REQ-012 paramétrée (Données CASE — provisoire avant validation
 * client dans tdd/docs/regles-calcul.md). Une ligne = un article (ADR-008 pt 6).
 */
const GRILLE_EQUIPEMENT = Object.freeze({
  identifiant: "equipement-provisoire-REQ-012",
  version: "essai-calc-14",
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
      donnee: "indiceUv",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 6,
      unite: "",
      libelleCondition: "UV >= 6",
      article: "Crème solaire",
    }),
    Object.freeze({
      donnee: "indiceUv",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 6,
      unite: "",
      libelleCondition: "UV >= 6",
      article: "Casquette",
    }),
    Object.freeze({
      donnee: "temperature",
      agregation: "valeur_a_heure_passage",
      operateur: "<=",
      seuil: 8,
      unite: "°C",
      libelleCondition: "Température <= 8 °C",
      article: "Couche thermique chaude",
    }),
    Object.freeze({
      donnee: "temperature",
      agregation: "valeur_a_heure_passage",
      operateur: "<=",
      seuil: 8,
      unite: "°C",
      libelleCondition: "Température <= 8 °C",
      article: "Gants",
    }),
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: 50,
      unite: "km/h",
      libelleCondition: "Vent >= 50 km/h",
      article: "Coupe-vent",
    }),
  ]),
});

/** Parcours A — 4 conditions déclenchantes (Données). */
const PASSAGES_PARCOURS_A = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    zone: "Crête Bébour",
    sens: "aller" as const,
    heurePassage: "08:00",
    temperatureC: 7,
    ventRafalesKmh: 55,
    pluieMmh: 0,
    indiceUv: 3,
  }),
  Object.freeze({
    identifiant: "P2",
    zone: "Piton Bleu",
    sens: "aller" as const,
    heurePassage: "10:00",
    temperatureC: 18,
    ventRafalesKmh: 20,
    pluieMmh: 2.0,
    indiceUv: 7,
  }),
]);

/** Parcours B — cas limite 4, neutre (Données). */
const PASSAGES_PARCOURS_B = Object.freeze([
  Object.freeze({
    identifiant: "P1",
    zone: "Plaine calme",
    sens: "aller" as const,
    heurePassage: "09:00",
    temperatureC: 16,
    ventRafalesKmh: 15,
    pluieMmh: 0,
    indiceUv: 4,
  }),
]);

/** Résultat attendu — liste de base (3 éléments). */
const LISTE_BASE = Object.freeze([
  "Chaussures adaptées",
  "Réserve d'eau",
  "Trousse de secours",
]);

/** Résultat attendu — ajouts météo Parcours A. */
const AJOUTS_METEO_A = Object.freeze([
  "Couche thermique chaude",
  "Gants",
  "Coupe-vent",
  "Veste imperméable",
  "Protection de sac",
  "Lunettes de soleil",
  "Crème solaire",
  "Casquette",
]);

/** Motifs exemplaires du Résultat attendu (condition, zone, heure). */
const MOTIFS_EXEMPLES_A = Object.freeze([
  Object.freeze({
    article: "Couche thermique chaude",
    conditionFragments: Object.freeze(["Température", "8"]),
    valeur: "7",
    zone: "Crête Bébour",
    heure: "08:00",
  }),
  Object.freeze({
    article: "Coupe-vent",
    conditionFragments: Object.freeze(["Vent", "50"]),
    valeur: "55",
    zone: "Crête Bébour",
    heure: "08:00",
  }),
  Object.freeze({
    article: "Veste imperméable",
    conditionFragments: Object.freeze(["Pluie", "0,5"]),
    valeur: "2",
    zone: "Piton Bleu",
    heure: "10:00",
  }),
  Object.freeze({
    article: "Crème solaire",
    conditionFragments: Object.freeze(["UV", "6"]),
    valeur: "7",
    zone: "Piton Bleu",
    heure: "10:00",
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
  passages: readonly {
    readonly identifiant: string;
    readonly zone: string;
    readonly sens: "aller" | "retour";
    readonly heurePassage: string;
    readonly temperatureC: number;
    readonly ventRafalesKmh: number;
    readonly pluieMmh: number;
    readonly indiceUv: number;
  }[],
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

describe("CASE-CALC-14 — seuils météo équipement et liste de base", () => {
  it("test_CASE_CALC_14_equipement_seuils_meteo_et_liste_de_base", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- Parcours A : 4 conditions déclenchantes ---
    const resultatA = calculerEquipement(
      contexteEquipement(PASSAGES_PARCOURS_A),
    );
    const articlesA = articlesDuResultat(resultatA);
    const nomsA = nomsArticles(articlesA);

    // Alors : liste de base + chaque équipement ajouté
    for (const base of LISTE_BASE) {
      expect(nomsA, `base manquante « ${base} »`).toContain(base);
    }
    for (const ajout of AJOUTS_METEO_A) {
      expect(nomsA, `ajout météo manquant « ${ajout} »`).toContain(ajout);
    }

    // Et : chaque ajout porte un motif (condition, zone, heure)
    for (const ajout of AJOUTS_METEO_A) {
      const article = articleNomme(articlesA, ajout);
      expect(
        article.motifsTexte.length,
        `motif vide pour « ${ajout} »`,
      ).toBeGreaterThan(0);
      expect(article.estBase, `« ${ajout} » ne doit pas être marqué base`).toBe(
        false,
      );
    }

    for (const exemple of MOTIFS_EXEMPLES_A) {
      const article = articleNomme(articlesA, exemple.article);
      const texte = article.motifsTexte;
      for (const fragment of exemple.conditionFragments) {
        expect(
          texte,
          `motif « ${exemple.article} » sans fragment condition « ${fragment} »`,
        ).toContain(fragment);
      }
      expect(
        texte,
        `motif « ${exemple.article} » sans valeur observée « ${exemple.valeur} »`,
      ).toContain(exemple.valeur);
      expect(
        texte,
        `motif « ${exemple.article} » sans zone « ${exemple.zone} »`,
      ).toContain(exemple.zone);
      expect(
        texte,
        `motif « ${exemple.article} » sans heure « ${exemple.heure} »`,
      ).toContain(exemple.heure);
    }

    // --- Parcours B : cas limite 4 (neutre) ---
    const resultatB = calculerEquipement(
      contexteEquipement(PASSAGES_PARCOURS_B),
    );
    const articlesB = articlesDuResultat(resultatB);
    const nomsB = nomsArticles(articlesB);

    // Alors : uniquement les 3 éléments de la liste de base
    expect(nomsB).toHaveLength(LISTE_BASE.length);
    for (const base of LISTE_BASE) {
      expect(nomsB).toContain(base);
    }

    // Et : aucun ajout météo, motifs vides
    for (const ajout of AJOUTS_METEO_A) {
      expect(
        nomsB,
        `ajout météo indû « ${ajout} » sur cas limite 4`,
      ).not.toContain(ajout);
    }
    for (const article of articlesB) {
      expect(
        article.motifsTexte.trim(),
        `motif météo non vide pour « ${article.nom} » (cas limite 4)`,
      ).toBe("");
    }
  });
});
