/**
 * CASE-CALC-24 — Hors panel / mixte : grille générale + mention
 * « indicatif, sentier non calibré » (SPEC-CALC-06 AC-4, REQ-029, R-19,
 * ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : déclenchement pluie récente pilote vs non pilote → CASE-CALC-26 ;
 * rendu textuel / IA → CASE-CALC-28.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `calculerVerdict` ← `server/src/domain/calc/index.js`
 *   (SRV-DOM-038 → SRV-DOM-037 verdict.engine, signature-server-domain.md)
 * - types `ContexteCalcul` / `ResultatVerdict` ← SRV-DOM-030
 *   calculation-context.types (via index calc/)
 * - niveaux + mention indicative ← SHD-CST-001 / SHD-SCH-007
 *   (`signature-shared.md` : champ explicite « indicatif, sentier non calibré »)
 * - forme de table injectée conforme SRV-DOM-005 (rule-table.types via
 *   domain/rules/index.ts) — grille hors code (ADR-008 pt 5–6)
 */
import { describe, expect, it } from "vitest";

import {
  calculerVerdict,
  type ContexteCalcul,
  type ResultatVerdict,
} from "../../../src/domain/calc/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Vue d'inspection permissive de `ResultatVerdict` : variantes de noms de champs tolérées par le CASE. */
type ResultatVerdictInspecte = ResultatVerdict & {
  readonly itineraireMixteNonCalibre?: unknown;
  readonly mentionsParTroncon?: unknown;
  readonly mixteNonCalibre?: unknown;
};

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Niveaux SHD-CST-001. */
const VERDICT_FAVORABLE = "favorable" as const;
const VERDICT_DEFAVORABLE = "defavorable" as const;
const VERDICT_A_RISQUE = "a_risque" as const;

/** Mention obligatoire (Données / AC-4 / SHD-SCH-007). */
const MENTION_INDICATIF = "indicatif, sentier non calibré";

/** Données — seuil pluie récente grille (non déclenché : 5 < 40). */
const SEUIL_PLUIE_RECENTE_MM = 40;
const CUMUL_PLUIE_48H_MM = 5;

/**
 * Grille générale (y compris pluie récente) — conditions clémentes ici.
 * Seuils alignés CASE-CALC-21/23 pour cohérence R-19.
 */
const GRILLE_GENERALE_VERDICT = Object.freeze({
  identifiant: "grille-generale-verdict-provisoire-R-19",
  version: "essai-calc-24",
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
    Object.freeze({
      donnee: "pluieRecente",
      agregation: "cumul_fenetre",
      operateur: ">=",
      seuil: SEUIL_PLUIE_RECENTE_MM,
      unite: "mm",
      fenetreHeures: 48,
      libelleCondition: "Pluie récente 48 h >= 40 mm",
      resultat: VERDICT_DEFAVORABLE,
      severite: "inconfort",
    }),
  ]),
});

/**
 * Règle propre R-06 de S1 (pilote) — non déclenchée (pluie 0 < 3).
 * Présente pour prouver que NP1 n'en reçoit aucune.
 */
const REGLE_PROPRE_S1_RADIER = Object.freeze({
  identifiant: "radier-submersible-S1",
  sentier: "S1",
  libelle: "radier submersible",
  donnee: "pluie",
  agregation: "valeur_a_heure_passage",
  operateur: ">=",
  seuil: 3,
  unite: "mm/h",
  resultat: VERDICT_A_RISQUE,
  severite: "danger",
});

const METEO_CLEMENTE = Object.freeze({
  temperatureC: 22,
  ventRafalesKmh: 20,
  pluieMmh: 0,
  pluieRecente48hMm: CUMUL_PLUIE_48H_MM,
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

function contexteItineraireA(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: Object.freeze([
        Object.freeze({
          identifiant: "NP1-P1",
          zone: "Zone A",
          sentier: "NP1",
          sens: "aller" as const,
          passage: "aller" as const,
          heurePassage: "08:00",
          ...METEO_CLEMENTE,
        }),
      ]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "NP1",
        etat: "ouvert" as const,
        estPilote: false,
      }),
    ]),
    /** Aucune règle R-06 sur NP1 (hors panel). */
    reglesPropresSentiers: Object.freeze([]),
    criteresSentiersPilotes: Object.freeze([]),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({
        cumul48hMm: CUMUL_PLUIE_48H_MM,
        fenetreHeures: 48,
      }),
    }),
    vigilances: Object.freeze([]),
    tablesRegles: {
      grilleGenerale: GRILLE_GENERALE_VERDICT,
      verdict: GRILLE_GENERALE_VERDICT,
    },
  }) as unknown as ContexteCalcul;
}

function contexteItineraireB(): ContexteCalcul {
  return gelerProfond({
    trajet: {
      type: "choisi",
      passages: Object.freeze([
        Object.freeze({
          identifiant: "S1-P1",
          zone: "Zone A",
          sentier: "S1",
          sens: "aller" as const,
          passage: "aller" as const,
          heurePassage: "08:00",
          ...METEO_CLEMENTE,
        }),
        Object.freeze({
          identifiant: "NP1-P2",
          zone: "Zone A",
          sentier: "NP1",
          sens: "aller" as const,
          passage: "aller" as const,
          heurePassage: "09:00",
          ...METEO_CLEMENTE,
        }),
      ]),
    },
    etatsSentiers: Object.freeze([
      Object.freeze({
        sentier: "S1",
        etat: "ouvert" as const,
        estPilote: true,
      }),
      Object.freeze({
        sentier: "NP1",
        etat: "ouvert" as const,
        estPilote: false,
      }),
    ]),
    /** Règles propres uniquement sur S1 (pilote). */
    reglesPropresSentiers: Object.freeze([REGLE_PROPRE_S1_RADIER]),
    criteresSentiersPilotes: Object.freeze([REGLE_PROPRE_S1_RADIER]),
    pluieRecenteParZone: Object.freeze({
      "Zone A": Object.freeze({
        cumul48hMm: CUMUL_PLUIE_48H_MM,
        fenetreHeures: 48,
      }),
    }),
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
  if (niveau === "favorable") return VERDICT_FAVORABLE;
  if (niveau === "defavorable") return VERDICT_DEFAVORABLE;
  if (niveau === "a_risque" || niveau.includes("risque"))
    return VERDICT_A_RISQUE;
  return niveau;
}

function texteIntegral(resultat: ResultatVerdict): string {
  return JSON.stringify(resultat);
}

function mentionIndicativePresente(resultat: ResultatVerdict): boolean {
  const champs = [
    resultat.mentionIndicatif,
    resultat.mentionSentierNonCalibre,
    resultat.indicatifSentierNonCalibre,
    resultat.mentions,
    resultat.trace?.mentionIndicatif,
    resultat.trace?.mentions,
  ];
  const texte = texteIntegral(resultat).toLowerCase();
  const mentionNormalisee = MENTION_INDICATIF.toLowerCase();
  /** AC-4 / Données : libellé exact « indicatif, sentier non calibré » (pas un booléen nu). */
  if (texte.includes(mentionNormalisee)) {
    return true;
  }
  if (texte.includes("indicatif") && texte.includes("non calibr")) {
    return true;
  }
  for (const c of champs) {
    if (typeof c === "string") {
      const s = c.toLowerCase();
      if (
        s.includes(mentionNormalisee) ||
        (s.includes("indicatif") && s.includes("non calibr"))
      ) {
        return true;
      }
    }
    if (
      Array.isArray(c) &&
      c.some((m) => {
        const s = String(m).toLowerCase();
        return (
          s.includes(mentionNormalisee) ||
          (s.includes("indicatif") && s.includes("non calibr"))
        );
      })
    ) {
      return true;
    }
  }
  return false;
}

function mentionsParSentier(
  resultat: ResultatVerdictInspecte,
): Record<string, unknown>[] {
  const brut =
    resultat.mentionsParSentier ??
    resultat.mentionsParTroncon ??
    resultat.sentiersNonCalibres ??
    resultat.trace?.mentionsParSentier ??
    resultat.trace?.mentionsParTroncon;
  if (!Array.isArray(brut)) {
    return [];
  }
  return brut as Record<string, unknown>[];
}

function mentionRattacheeANp1(resultat: ResultatVerdict): boolean {
  const parSentier = mentionsParSentier(resultat);
  const surNp1 = parSentier.some((m) => {
    const sentier = enTexte(m.sentier ?? m.nomSentier ?? m.id ?? "");
    const texte = JSON.stringify(m).toLowerCase();
    return (
      sentier === "NP1" &&
      (texte.includes("indicatif") || texte.includes("non calibr"))
    );
  });
  if (surNp1) return true;

  /** Repli : le texte global cite NP1 avec la mention. */
  const texte = texteIntegral(resultat);
  return (
    texte.includes("NP1") &&
    texte.toLowerCase().includes("indicatif") &&
    texte.toLowerCase().includes("non calibr")
  );
}

function estMixteNonCalibre(resultat: ResultatVerdictInspecte): boolean {
  const brut =
    resultat.estMixteNonCalibre ??
    resultat.itineraireMixteNonCalibre ??
    resultat.mixteNonCalibre ??
    resultat.trace?.estMixteNonCalibre;
  if (typeof brut === "boolean") {
    return brut;
  }
  /** Repli : mention globale + présence S1 et NP1. */
  const texte = texteIntegral(resultat);
  return (
    mentionIndicativePresente(resultat) &&
    texte.includes("NP1") &&
    (texte.includes("S1") || texte.toLowerCase().includes("mixte"))
  );
}

function criteresSurSentier(
  resultat: ResultatVerdict,
  sentier: string,
): Record<string, unknown>[] {
  const brut =
    resultat.criteresDeclenches ??
    resultat.criteres ??
    resultat.criteresEnCause ??
    resultat.trace?.criteresDeclenches ??
    resultat.trace?.criteres;
  if (!Array.isArray(brut)) {
    return [];
  }
  return (brut as Record<string, unknown>[]).filter((c) => {
    const s = enTexte(c.sentier ?? c.nomSentier ?? c.sentierConcerne ?? "");
    const texte = JSON.stringify(c);
    return s === sentier || texte.includes(sentier);
  });
}

function aucunCritereReglePropreSurNp1(resultat: ResultatVerdict): boolean {
  const surNp1 = criteresSurSentier(resultat, "NP1");
  return !surNp1.some((c) => {
    const texte = JSON.stringify(c).toLowerCase();
    return (
      texte.includes("radier") ||
      texte.includes("boue") ||
      texte.includes("r-06") ||
      texte.includes("regle_propre") ||
      texte.includes("reglepropre") ||
      Boolean(c.reglePropre) ||
      Boolean(c.estReglePropreSentier)
    );
  });
}

describe("CASE-CALC-24 — hors panel / mixte et mention indicative", () => {
  it("test_CASE_CALC_24_sentiers_non_pilotes_et_mixtes_mention_indicative", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- Itinéraire A : NP1 pur ---
    const resultatA = calculerVerdict(contexteItineraireA());
    expect(verdictDuResultat(resultatA), "itinéraire A").toBe(
      VERDICT_FAVORABLE,
    );
    expect(
      mentionIndicativePresente(resultatA),
      `A : mention « ${MENTION_INDICATIF} » obligatoire`,
    ).toBe(true);
    expect(mentionRattacheeANp1(resultatA), "A : mention rattachée à NP1").toBe(
      true,
    );
    expect(
      aucunCritereReglePropreSurNp1(resultatA),
      "A : aucune règle R-06 sur NP1 (grille générale seule)",
    ).toBe(true);

    // --- Itinéraire B : S1 + NP1 (cas limite 6) ---
    const resultatB = calculerVerdict(contexteItineraireB());
    expect(verdictDuResultat(resultatB), "itinéraire B").toBe(
      VERDICT_FAVORABLE,
    );
    expect(mentionRattacheeANp1(resultatB), "B : mention rattachée à NP1").toBe(
      true,
    );
    expect(
      estMixteNonCalibre(resultatB),
      "B : estMixteNonCalibre = true (nuance le verdict global)",
    ).toBe(true);
    expect(
      mentionIndicativePresente(resultatB),
      `B : mention « ${MENTION_INDICATIF} » sur l'itinéraire mixte`,
    ).toBe(true);
    expect(
      aucunCritereReglePropreSurNp1(resultatB),
      "B : NP1 évalué par grille générale uniquement",
    ).toBe(true);
  });
});
