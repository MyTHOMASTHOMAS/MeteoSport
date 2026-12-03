/**
 * CASE-CALC-29 — Texte type d'explication de l'itinéraire conseillé
 * (cas limites 4, 8, 9, 10 et confidentialité R-08)
 * (SPEC-CALC-07 AC-2, REQ-009, R-02, R-08, ADR-009, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : sélection métier du trajet conseillé → CASE-TRAIL-* ;
 * isolation payload Ollama → CASE-CALC-32 ;
 * texte type verdict → CASE-CALC-28.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `rediger`, type `FaitsExplication` ← `server/src/domain/explanation/index.js`
 *   (SRV-DOM-058 → SRV-DOM-056 explanation-writer.engine,
 *   gabarits SRV-DOM-055 ; `signature-server-domain.md` ; ADR-009)
 * - enveloppe `{ texte, estGenereParIA }` alignée SHD-SCH-007
 *   (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  rediger,
  type FaitsExplication,
} from "../../../src/domain/explanation/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données interdites A1 — auteur R-08. */
const AUTEUR_INTERDIT = "admin";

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

/**
 * Données — A1 (cas limite 8) : Sentier X fermé par forçage R-08,
 * alternative Sentier Y. `auteur` / `motif` absents des faits.
 */
const FAITS_A1: FaitsExplication = gelerProfond({
  sentiersEvites: Object.freeze([
    Object.freeze({
      nom: "Sentier X",
      raison: "ferme_forcage",
      dateForcage: "2026-06-14",
    }),
  ]),
  conseille: "Sentier Y",
}) as FaitsExplication;

/**
 * Données — A2 (cas limite 4) : aucun itinéraire alternatif.
 */
const FAITS_A2: FaitsExplication = gelerProfond({
  conseille: null,
  motifAbsence: "aucune alternative disponible sans danger",
}) as FaitsExplication;

/**
 * Données — A3 (cas limite 9) : alternative dans un autre secteur.
 */
const FAITS_A3: FaitsExplication = gelerProfond({
  secteurDemande: "Secteur Nord",
  conseille: Object.freeze({
    nom: "Sentier Z",
    secteur: "Secteur Est",
  }),
}) as FaitsExplication;

/**
 * Données — A4 (cas limite 10) : suggestion hors fourchette [8 ; 12] km.
 */
const FAITS_A4: FaitsExplication = gelerProfond({
  modeSuggestion: true,
  fourchetteDemandeeKm: Object.freeze([8, 12]),
  distanceConseilleeKm: 16,
}) as FaitsExplication;

describe("CASE-CALC-29 — texte type itinéraire conseillé", () => {
  it("test_CASE_CALC_29_texte_type_itineraire_conseille", () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // Garde-fou : les faits A1 n'embarquent ni auteur ni motif R-08
    const serialiseA1 = JSON.stringify(FAITS_A1);
    expect(serialiseA1.includes("auteur"), "A1 faits sans clé auteur").toBe(
      false,
    );
    expect(serialiseA1.includes("motif"), "A1 faits sans clé motif").toBe(
      false,
    );
    expect(serialiseA1.includes(AUTEUR_INTERDIT), "A1 faits sans admin").toBe(
      false,
    );

    // --- A1 : sentiers évités + forçage daté, confidentialité R-08 ---
    const resultatA1 = rediger(FAITS_A1) as ResultatTexteType;
    const texteA1 = resultatA1.texte;
    expect(typeof texteA1, "A1 texte string").toBe("string");

    expect(texteA1.includes("Sentier X"), "A1 nomme Sentier X").toBe(true);
    expect(texteA1.includes("Sentier Y"), "A1 nomme Sentier Y").toBe(true);
    expect(texteA1.includes("2026-06-14"), "A1 date forçage").toBe(true);
    expect(
      texteA1.toLowerCase().includes("forçage") ||
        texteA1.toLowerCase().includes("forcage"),
      "A1 mentionne le forçage",
    ).toBe(true);
    expect(
      texteA1.includes(AUTEUR_INTERDIT),
      "A1 n'expose pas l'auteur admin",
    ).toBe(false);

    // --- A2 : aucune alternative disponible ---
    const resultatA2 = rediger(FAITS_A2) as ResultatTexteType;
    const texteA2 = resultatA2.texte;
    expect(typeof texteA2, "A2 texte string").toBe("string");

    expect(
      texteA2.toLowerCase().includes("aucune alternative") ||
        texteA2.toLowerCase().includes("aucun itinéraire alternatif") ||
        texteA2.includes("aucune alternative disponible sans danger"),
      "A2 indique qu'aucun itinéraire alternatif n'est disponible",
    ).toBe(true);
    expect(
      texteA2.includes("Sentier Y") || texteA2.includes("Sentier Z"),
      "A2 n'invente aucune alternative",
    ).toBe(false);

    // --- A3 : secteur différent (Secteur Est ≠ Secteur Nord) ---
    const resultatA3 = rediger(FAITS_A3) as ResultatTexteType;
    const texteA3 = resultatA3.texte;
    expect(typeof texteA3, "A3 texte string").toBe("string");

    expect(texteA3.includes("Sentier Z"), "A3 cite Sentier Z").toBe(true);
    expect(
      texteA3.includes("Secteur Est"),
      "A3 mentionne le secteur différent Secteur Est",
    ).toBe(true);

    // --- A4 : suggestion hors fourchette 8–12 km (16 km) ---
    const resultatA4 = rediger(FAITS_A4) as ResultatTexteType;
    const texteA4 = resultatA4.texte;
    expect(typeof texteA4, "A4 texte string").toBe("string");

    expect(
      texteA4.toLowerCase().includes("suggestion"),
      "A4 mentionne le mode suggestion",
    ).toBe(true);
    expect(
      texteA4.includes("16 km") || texteA4.includes("16km"),
      "A4 cite la distance conseillée 16 km (Résultat attendu)",
    ).toBe(true);
    expect(
      texteA4.includes("8–12 km") ||
        texteA4.includes("8-12 km") ||
        texteA4.includes("[8 ; 12] km") ||
        texteA4.includes("8 ; 12 km") ||
        (texteA4.includes("8") &&
          texteA4.includes("12") &&
          texteA4.toLowerCase().includes("km")),
      "A4 cite la fourchette demandée 8–12 km (Résultat attendu)",
    ).toBe(true);
  });
});
