/**
 * CASE-CALC-17 — Prévision absente ou périmée par zone : calcul conservé
 * sur zones disponibles, aucune condition inventée, message nominatif
 * (SPEC-CALC-04 AC-4, R-07, REQ-103, SPEC-METEO-06, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : verdict incomplet → CASE-CALC-27 ;
 * température manquante ravitaillement → CASE-CALC-37 ;
 * 4 seuils / dédup → CASE-CALC-14 / 16.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerEquipement` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-035 equipment.engine, signature-server-domain.md ;
 *   candidat confirmé CASE-ARCH-27)
 * - types ← SRV-DOM-030 calculation-context.types (via index calc/)
 * - type `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001,
 *   signature-server-fondations.md) — instant figé injecté (ADR-011 pt 6)
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6)
 */
import { describe, expect, it } from "vitest";

import type { Horloge } from "../../../src/types/clock.types.js";
import {
  calculerEquipement,
  type ContexteCalcul,
  type ResultatEquipement,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données CASE — Horloge.maintenant() figée. */
const INSTANT_ISO = "2026-06-15T06:00:00.000+04:00";
const INSTANT = Object.freeze(new Date(INSTANT_ISO));

/** Collecte Zone 1 fraîche (1 h avant l'horloge). */
const COLLECTE_ZONE1_ISO = "2026-06-15T05:00:00.000+04:00";

/** Cas B — collecte trop ancienne (8 h > 6 h). */
const COLLECTE_PERIMEE_ISO = "2026-06-14T22:00:00.000+04:00";

/** Fraîcheur max 360 min (6 h) — SPEC-ARCH-05 / Données. */
const AGE_MAX_PREVISION_MIN = 360;

const HORLOGE: Horloge = {
  maintenant: () => new Date(INSTANT.getTime()),
};

/**
 * Grille REQ-012 (pluie) — Données implicites via équipements attendus.
 */
const GRILLE_EQUIPEMENT = Object.freeze({
  identifiant: "equipement-provisoire-REQ-012",
  version: "essai-calc-17",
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

const AJOUTS_ZONE1 = Object.freeze(["Veste imperméable", "Protection de sac"]);

const SOUS_CAS = Object.freeze([
  Object.freeze({
    id: "A_prevision_null",
    zone2: Object.freeze({
      pluieMmh: null,
      dateCollecte: null,
      etatFraicheur: "indisponible" as const,
    }),
  }),
  Object.freeze({
    id: "B_prevision_perimee",
    zone2: Object.freeze({
      /**
       * Valeur brute présente mais périmée (8 h > 6 h) — ne doit pas
       * déclencher d'ajout imputé à Zone 2 (R-07).
       */
      pluieMmh: 5.0,
      dateCollecte: COLLECTE_PERIMEE_ISO,
      etatFraicheur: "perimee" as const,
    }),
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

function contextePourZone2(zone2: {
  readonly pluieMmh: number | null;
  readonly dateCollecte: string | null;
  readonly etatFraicheur: "indisponible" | "perimee";
}): ContexteCalcul {
  return gelerProfond({
    instant: HORLOGE.maintenant(),
    trajet: {
      type: "choisi",
      passages: [
        Object.freeze({
          identifiant: "P1",
          zone: "Zone 1",
          sens: "aller" as const,
          heurePassage: "08:00",
          pluieMmh: 1.5,
          dateCollecte: COLLECTE_ZONE1_ISO,
          etatFraicheur: "courante" as const,
        }),
        Object.freeze({
          identifiant: "P2",
          zone: "Zone 2",
          sens: "aller" as const,
          heurePassage: "10:00",
          pluieMmh: zone2.pluieMmh,
          dateCollecte: zone2.dateCollecte,
          etatFraicheur: zone2.etatFraicheur,
        }),
      ],
    },
    parametres: {
      ageMaxPrevisionMinutes: AGE_MAX_PREVISION_MIN,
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

function texteMessages(resultat: ResultatEquipement): string {
  const parties = [
    resultat.message,
    resultat.messagePrevision,
    ...(resultat.avertissements ?? []),
    ...(resultat.signalements ?? []),
    ...(resultat.messages ?? []),
    ...(resultat.zonesSansPrevision ?? []),
    ...(resultat.trace?.avertissements ?? []),
    ...(resultat.trace?.manques ?? []),
    ...(resultat.trace?.messages ?? []),
    ...(resultat.trace?.zonesSansPrevision ?? []),
  ];
  return JSON.stringify(parties);
}

function conditionInventeeZone2(resultat: ResultatEquipement): unknown {
  const trace = resultat.trace as
    | {
        conditionsInventees?: Record<string, unknown>;
        passages?: readonly {
          zone?: string;
          conditionInventee?: unknown;
          pluieInventee?: unknown;
        }[];
      }
    | undefined;
  const parZone = trace?.conditionsInventees?.["Zone 2"];
  const passageZ2 = trace?.passages?.find((p) => p.zone === "Zone 2");
  return (
    parZone ??
    passageZ2?.conditionInventee ??
    passageZ2?.pluieInventee ??
    (resultat as { conditionInventeeZone2?: unknown }).conditionInventeeZone2
  );
}

describe("CASE-CALC-17 — équipement prévision absente ou périmée par zone", () => {
  it("test_CASE_CALC_17_equipement_prevision_absente_ou_perimee_par_zone", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    for (const sousCas of SOUS_CAS) {
      const resultat = calculerEquipement(contextePourZone2(sousCas.zone2));
      const articles = articlesDuResultat(resultat);
      const noms = articles.map((a) => a.nom);

      // Alors : liste de base + équipements déclenchés sur Zone 1
      for (const base of LISTE_BASE) {
        expect(noms, `[${sousCas.id}] base manquante « ${base} »`).toContain(
          base,
        );
      }
      for (const ajout of AJOUTS_ZONE1) {
        expect(
          noms,
          `[${sousCas.id}] ajout Zone 1 manquant « ${ajout} »`,
        ).toContain(ajout);

        const article = articles.find((a) => a.nom === ajout);
        expect(article, `[${sousCas.id}] article « ${ajout} »`).toBeDefined();
        const motif = (article as ArticleLu).motifsTexte;
        expect(motif, `[${sousCas.id}] motif « ${ajout} »`).toMatch(
          /Zone\s*1/i,
        );
        expect(
          motif,
          `[${sousCas.id}] motif « ${ajout} » sans 08:00`,
        ).toContain("08:00");
        // Zone 1 non polluée : pas d'imputation à Zone 2
        expect(
          motif,
          `[${sousCas.id}] motif « ${ajout} » ne doit pas citer Zone 2`,
        ).not.toMatch(/Zone\s*2/i);
      }

      // Et : aucun ajout météo imputé à Zone 2 (0 condition inventée)
      const ajoutsImputesZone2 = articles.filter(
        (a) =>
          !a.estBase &&
          !LISTE_BASE.includes(a.nom) &&
          /Zone\s*2/i.test(a.motifsTexte),
      );
      expect(
        ajoutsImputesZone2,
        `[${sousCas.id}] ajouts imputés à Zone 2 (attendu : 0)`,
      ).toHaveLength(0);
      expect(
        conditionInventeeZone2(resultat),
        `[${sousCas.id}] condition inventée pour Zone 2`,
      ).toBeFalsy();

      // Et : message explicite SPEC-METEO-06 nomme Zone 2 (absente / périmée)
      const messages = texteMessages(resultat);
      expect(
        messages.length,
        `[${sousCas.id}] message d'information absent`,
      ).toBeGreaterThan(2);
      expect(messages, `[${sousCas.id}] message doit nommer Zone 2`).toMatch(
        /Zone\s*2/i,
      );
      expect(
        messages.toLowerCase(),
        `[${sousCas.id}] message doit signaler prévision absente ou périmée`,
      ).toMatch(/absen|indisponib|p[eé]rim|manqu|fra[iî]cheur|pr[eé]vision/);
    }
  });
});
