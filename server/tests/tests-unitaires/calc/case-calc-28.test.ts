/**
 * CASE-CALC-28 — Texte type d'explication du verdict (fidélité, ordre,
 * nuances) (SPEC-CALC-07 AC-1, REQ-009, ADR-009, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : texte type itinéraire conseillé → CASE-CALC-29 ;
 * option IA / controler → CASE-CALC-30 à CASE-CALC-32.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `rediger`, type `FaitsExplication` ← `server/src/domain/explanation/index.js`
 *   (SRV-DOM-058 → SRV-DOM-056 explanation-writer.engine,
 *   gabarits SRV-DOM-055, faits SRV-DOM-054 ; `signature-server-domain.md`)
 * - forme d'explication (texte + `estGenereParIA`) alignée SHD-SCH-007
 *   (`signature-shared.md` assessment.schema)
 * - libellés de verdict en français dans les faits / le texte (ADR-009) —
 *   distincts des codes `a_risque` / `defavorable` de SHD-CST-001
 */
import { describe, expect, it } from "vitest";

import {
  rediger,
  type FaitsExplication,
} from "../../../src/domain/explanation/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Mention obligatoire cas limite 5 / AC-1. */
const MENTION_INDICATIF = "indicatif, sentier non calibré";

/** Mention obligatoire cas limite 3 / AC-1. */
const MENTION_INCOMPLET = "verdict incomplet";

/** Enveloppe retournée par le rédacteur de textes types (SHD-SCH-007). */
type ResultatTexteType = {
  readonly texte: string;
  readonly estGenereParIA: boolean;
};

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

/** Données — V1 : à risque, vigilance orange C2 avant vent Zone A retour. */
const FAITS_V1: FaitsExplication = gelerProfond({
  verdict: "à risque",
  vigilances: Object.freeze([
    Object.freeze({ commune: "C2", niveau: "orange" }),
  ]),
  criteres: Object.freeze([
    Object.freeze({
      nom: "vent",
      zone: "Zone A",
      heure: "13:00",
      passage: "retour",
      valeur: "85 km/h",
    }),
  ]),
}) as FaitsExplication;

/** Données — V2 : défavorable + verdict incomplet (prévision Zone B). */
const FAITS_V2: FaitsExplication = gelerProfond({
  verdict: "défavorable",
  incomplet: true,
  donneesManquantes: Object.freeze(["prévision Zone B"]),
}) as FaitsExplication;

/** Données — V3 : favorable sur sentier non pilote NP1. */
const FAITS_V3: FaitsExplication = gelerProfond({
  verdict: "favorable",
  sentiersNonPilotes: Object.freeze(["NP1"]),
}) as FaitsExplication;

/** Données — V4 : favorable complet, sans alerte ni critère. */
const FAITS_V4: FaitsExplication = gelerProfond({
  verdict: "favorable",
  criteres: Object.freeze([]),
  incomplet: false,
  sentiersNonPilotes: Object.freeze([]),
}) as FaitsExplication;

describe("CASE-CALC-28 — texte type d'explication du verdict", () => {
  it("test_CASE_CALC_28_texte_type_explication_verdict", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // --- V1 : vigilance orange C2 en tête avant vent Zone A (13:00, retour) ---
    const resultatV1 = rediger(FAITS_V1) as ResultatTexteType;
    const texteV1 = resultatV1.texte;
    expect(typeof texteV1, "V1 texte string").toBe("string");
    expect(resultatV1.estGenereParIA, "V1 estGenereParIA").toBe(false);

    expect(texteV1.includes("à risque"), "V1 reprend « à risque »").toBe(true);
    expect(texteV1.includes("C2"), "V1 cite C2").toBe(true);
    expect(texteV1.includes("Zone A"), "V1 cite Zone A").toBe(true);
    expect(texteV1.includes("13:00"), "V1 cite 13:00").toBe(true);
    expect(texteV1.includes("retour"), "V1 cite retour").toBe(true);
    expect(
      texteV1.indexOf("orange"),
      "V1 : « orange » présent (vigilance)",
    ).toBeGreaterThanOrEqual(0);
    expect(
      texteV1.indexOf("orange") < texteV1.indexOf("Zone A"),
      "V1 : vigilance orange avant vent Zone A (ordre ADR-009)",
    ).toBe(true);

    // --- V2 : défavorable + verdict incomplet + Zone B ---
    const resultatV2 = rediger(FAITS_V2) as ResultatTexteType;
    const texteV2 = resultatV2.texte;
    expect(typeof texteV2, "V2 texte string").toBe("string");
    expect(resultatV2.estGenereParIA, "V2 estGenereParIA").toBe(false);

    expect(texteV2.includes("défavorable"), "V2 reprend « défavorable »").toBe(
      true,
    );
    expect(
      texteV2.includes(MENTION_INCOMPLET),
      "V2 inclut « verdict incomplet »",
    ).toBe(true);
    expect(texteV2.includes("Zone B"), "V2 nomme Zone B manquante").toBe(true);

    // --- V3 : favorable + indicatif, sentier non calibré (NP1) ---
    const resultatV3 = rediger(FAITS_V3) as ResultatTexteType;
    const texteV3 = resultatV3.texte;
    expect(typeof texteV3, "V3 texte string").toBe("string");
    expect(resultatV3.estGenereParIA, "V3 estGenereParIA").toBe(false);

    expect(texteV3.includes("favorable"), "V3 reprend « favorable »").toBe(
      true,
    );
    expect(texteV3.includes("NP1"), "V3 cite NP1").toBe(true);
    expect(
      texteV3.includes(MENTION_INDICATIF),
      "V3 inclut « indicatif, sentier non calibré »",
    ).toBe(true);

    // --- V4 : favorable bref, zéro faux critère ---
    const resultatV4 = rediger(FAITS_V4) as ResultatTexteType;
    const texteV4 = resultatV4.texte;
    expect(typeof texteV4, "V4 texte string").toBe("string");
    expect(resultatV4.estGenereParIA, "V4 estGenereParIA").toBe(false);

    expect(texteV4.includes("favorable"), "V4 reprend « favorable »").toBe(
      true,
    );
    expect(
      texteV4.length < texteV1.length,
      "V4 formulation concise (plus brève que V1 détaillé)",
    ).toBe(true);
    expect(texteV4.includes("orange"), "V4 sans vigilance inventée").toBe(
      false,
    );
    expect(texteV4.includes("vent"), "V4 sans critère vent inventé").toBe(
      false,
    );
    expect(texteV4.includes("Zone A"), "V4 sans Zone A inventée").toBe(false);
    expect(
      texteV4.includes(MENTION_INCOMPLET),
      "V4 sans « verdict incomplet »",
    ).toBe(false);
    expect(
      texteV4.includes(MENTION_INDICATIF),
      "V4 sans mention non calibré",
    ).toBe(false);
  });
});
