/**
 * CASE-CALC-22 — Motifs détaillés des critères déclenchés, aller/retour
 * et confidentialité R-08 (SPEC-CALC-06 AC-2, REQ-029, R-02, R-08,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : hiérarchie des valeurs de verdict → CASE-CALC-21 ;
 * textes types / IA → CASE-CALC-28, CASE-CALC-32.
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
 * - états / forçages passés en entrée (trail/ SRV-DOM-046, admin/
 *   SRV-DOM-023 hors import DAG ; signature-server-domain.md)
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

/** Niveaux SHD-CST-001 (signature-shared.md) — utilisés pour lire les critères. */
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/** Données CASE — seuil d'inconfort vent (aligné CASE-CALC-21 / R-19). */
const SEUIL_VENT_INCONFORT_KMH = 45;

/**
 * Grille générale minimale (Données : vent >= 45 → défavorable).
 * Seul le critère vent est exercé ici ; hiérarchie globale hors portée.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-22",
  referencePublique: "provisoire-attente-recette-R-19",
  lignes: Object.freeze([
    Object.freeze({
      donnee: "ventRafales",
      agregation: "valeur_a_heure_passage",
      operateur: ">=",
      seuil: SEUIL_VENT_INCONFORT_KMH,
      unite: "km/h",
      libelleCondition: "Vent en rafales >= 45 km/h",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
  ]),
});

/** Données — Zone A aller vert / retour inconfort ; Sentier B forcé fermé. */
const AUTEUR_INTERNE_R08 = "admin_ivan";
const MOTIF_INTERNE_R08 = "Éboulement secteur Nord - enquête interne";
const DATE_FORCAGE_R08 = "2026-06-14";

const PASSAGES = Object.freeze([
  Object.freeze({
    identifiant: "P-aller",
    zone: "Zone A",
    sentier: "Sentier A",
    sens: "aller" as const,
    passage: "aller" as const,
    heurePassage: "08:00",
    temperatureC: 22,
    ventRafalesKmh: 20,
    pluieMmh: 0,
  }),
  /** Sentier B fait partie du parcours (Gherkin / forçage R-08). */
  Object.freeze({
    identifiant: "P-sentier-B",
    sentier: "Sentier B",
    sens: "aller" as const,
    passage: "aller" as const,
    heurePassage: "11:00",
    temperatureC: 22,
    ventRafalesKmh: 20,
    pluieMmh: 0,
  }),
  Object.freeze({
    identifiant: "P-retour",
    zone: "Zone A",
    sentier: "Sentier A",
    sens: "retour" as const,
    passage: "retour" as const,
    /** 14:00 heure locale UTC+4 (Données). */
    heurePassage: "14:00",
    fuseau: "Indian/Reunion",
    temperatureC: 22,
    ventRafalesKmh: 55,
    pluieMmh: 0,
  }),
]);

const ETATS_SENTIERS = Object.freeze([
  Object.freeze({
    sentier: "Sentier A",
    etat: "ouvert" as const,
  }),
  Object.freeze({
    sentier: "Sentier B",
    etat: "ferme" as const,
    /** Forçage R-08 : métadonnées admin en entrée, interdites en sortie. */
    forcage: Object.freeze({
      estForcageAdmin: true,
      dateForcage: DATE_FORCAGE_R08,
      auteur: AUTEUR_INTERNE_R08,
      motif: MOTIF_INTERNE_R08,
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

function contexteVerdict(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: PASSAGES,
    },
    etatsSentiers: ETATS_SENTIERS,
    vigilances: Object.freeze([]),
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

type CritereLu = {
  libelle: string;
  zone: string;
  sentier: string;
  heure: string;
  passage: string;
  niveau: string;
  estForcageAdmin: boolean | undefined;
  dateForcage: string;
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
        "",
    );
    const zone = enTexte(item.zone ?? item.secteur ?? "");
    const sentier = enTexte(
      item.sentier ?? item.nomSentier ?? item.sentierConcerne ?? "",
    );
    const heure = enTexte(
      item.heure ?? item.heurePassage ?? item.heureDeclenchement ?? "",
    );
    const passage = enTexte(item.passage ?? item.sens ?? item.sensPassage ?? "")
      .toLowerCase()
      .trim();
    const niveau = enTexte(
      item.niveau ?? item.verdict ?? item.resultat ?? item.severite ?? "",
    )
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/-/g, "_");

    const estForcageAdmin =
      item.estForcageAdmin !== undefined
        ? Boolean(item.estForcageAdmin)
        : item.forcageAdmin !== undefined
          ? Boolean(item.forcageAdmin)
          : item.estForcage !== undefined
            ? Boolean(item.estForcage)
            : undefined;

    const dateForcage = enTexte(
      item.dateForcage ??
        item.dateDuForcage ??
        (item.forcage as Record<string, unknown> | undefined)?.date ??
        (item.forcage as Record<string, unknown> | undefined)?.dateForcage ??
        "",
    );

    return {
      libelle,
      zone,
      sentier,
      heure,
      passage,
      niveau,
      estForcageAdmin,
      dateForcage,
      brut: item,
    };
  });
}

function texteIntegralResultat(resultat: ResultatVerdict): string {
  return JSON.stringify(resultat);
}

function critereVent(criteres: readonly CritereLu[]): CritereLu {
  const vent = criteres.find((c) => {
    const cle =
      `${c.libelle} ${c.zone} ${JSON.stringify(c.brut)}`.toLowerCase();
    return (
      cle.includes("vent") ||
      (c.zone === "Zone A" &&
        (c.passage === "retour" || c.heure.includes("14:00")))
    );
  });
  expect(vent, "critère vent déclenché absent").toBeDefined();
  return vent as CritereLu;
}

function critereSentierB(criteres: readonly CritereLu[]): CritereLu {
  const ferme = criteres.find((c) => {
    const cle =
      `${c.libelle} ${c.sentier} ${JSON.stringify(c.brut)}`.toLowerCase();
    return (
      cle.includes("sentier b") ||
      c.sentier === "Sentier B" ||
      cle.includes("fermeture") ||
      cle.includes("ferme")
    );
  });
  expect(ferme, "critère fermeture Sentier B absent").toBeDefined();
  return ferme as CritereLu;
}

describe("CASE-CALC-22 — critères déclenchés aller/retour et confidentialité R-08", () => {
  it("test_CASE_CALC_22_criteres_declenches_aller_retour_et_confidentialite_r08", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const resultat = calculerVerdict(contexteVerdict());
    const criteres = criteresDuResultat(resultat);

    // Alors : critère vent — Zone A, 14:00, passage retour (cas limite 2)
    const vent = critereVent(criteres);
    expect(vent.zone, "zone du critère vent").toBe("Zone A");
    expect(vent.heure, "heure du critère vent").toMatch(/14:00/);
    expect(vent.passage, "passage du critère vent").toBe("retour");
    // Niveau du critère (Résultat attendu) — pas la hiérarchie globale (CASE-CALC-21)
    if (vent.niveau.length > 0) {
      expect(
        vent.niveau === VERDICT_DEFAVORABLE ||
          vent.niveau.includes("inconfort"),
        "critère vent = défavorable",
      ).toBe(true);
    }

    // Et : critère fermeture Sentier B — forçage + date (cas limite 8)
    const fermeture = critereSentierB(criteres);
    expect(
      fermeture.sentier === "Sentier B" ||
        JSON.stringify(fermeture.brut).includes("Sentier B"),
      "sentier = Sentier B",
    ).toBe(true);
    expect(fermeture.estForcageAdmin, "estForcageAdmin doit être true").toBe(
      true,
    );
    expect(fermeture.dateForcage, "dateForcage").toBe(DATE_FORCAGE_R08);
    if (fermeture.niveau.length > 0) {
      expect(
        fermeture.niveau === VERDICT_A_RISQUE ||
          fermeture.niveau.includes("risque"),
        "critère sentier = à risque",
      ).toBe(true);
    }

    // Et : ni auteur ni motif internes R-08 dans le résultat
    const texte = texteIntegralResultat(resultat);
    expect(
      texte.includes(AUTEUR_INTERNE_R08),
      `auteur interne « ${AUTEUR_INTERNE_R08} » ne doit pas apparaître`,
    ).toBe(false);
    expect(
      texte.includes(MOTIF_INTERNE_R08),
      `motif interne R-08 ne doit pas apparaître`,
    ).toBe(false);
    expect(
      texte.includes("enquête interne"),
      "fragment du motif interne ne doit pas apparaître",
    ).toBe(false);

    // Champs auteur / motif absents sur le critère sentier lui-même
    expect(
      fermeture.brut.auteur ??
        fermeture.brut.auteurForcage ??
        (fermeture.brut.forcage as Record<string, unknown> | undefined)?.auteur,
      "auteur ne doit pas être exposé sur le critère",
    ).toBeUndefined();
    expect(
      fermeture.brut.motif ??
        fermeture.brut.motifForcage ??
        (fermeture.brut.forcage as Record<string, unknown> | undefined)?.motif,
      "motif ne doit pas être exposé sur le critère",
    ).toBeUndefined();

    // Présence des deux critères attendus (sans assert sur le verdict global)
    expect(criteres.length, "au moins vent + fermeture").toBeGreaterThanOrEqual(
      2,
    );
  });
});
