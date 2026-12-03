/**
 * CASE-CALC-31 — Contrôleur mécanique de fidélité
 * `controler(texte, faits, nomsReferentiel)` (SPEC-CALC-07 AC-4, REQ-009,
 * R-05, ADR-009, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : branchement HTTP msw Ollama → CASE-CALC-30 / CASE-CALC-32 ;
 * rédaction exacte des textes types → CASE-CALC-28 / CASE-CALC-29.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `controler`, `rediger`, type `FaitsExplication`
 *   ← `server/src/domain/explanation/index.js`
 *   (SRV-DOM-058 → SRV-DOM-057 fidelity-check, SRV-DOM-056 writer ;
 *   `signature-server-domain.md` ; ADR-009)
 * - `creerServiceExplication` ← `server/src/services/calc/explanation.service.js`
 *   (SRV-SVC-026) — basculement repli lorsque `conforme === false`
 * - port client IA ← `server/src/types/explanation-ai.types.js` (SRV-TYP-011)
 * - mention « texte rédigé automatiquement » / `estGenereParIA` : SHD-SCH-007
 */
import { describe, expect, it } from "vitest";

import {
  controler,
  rediger,
  type FaitsExplication,
} from "../../../src/domain/explanation/index.js";
import { creerServiceExplication } from "../../../src/services/calc/explanation.service.js";
import type { ClientIaLocale } from "../../../src/types/explanation-ai.types.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Mention discrète ADR-009 / Résultat attendu T1. */
const MENTION_TEXTE_AUTO = "texte rédigé automatiquement";

/** Mention obligatoire cas limite 5. */
const MENTION_INDICATIF = "indicatif, sentier non calibré";

type ResultatControle =
  | { readonly conforme: true }
  | { readonly conforme: false; readonly motif: string };

type ResultatExplication = {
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

/** Données — faits de référence. */
const FAITS: FaitsExplication = gelerProfond({
  verdict: "à risque",
  zone: "Zone A",
  critere: "vent 85 km/h",
  heure: "13:00",
  passage: "retour",
  sentier: "S1",
  mentionNonCalibre: true,
  eauLitres: 3.0,
}) as FaitsExplication;

/** Données — référentiel de noms (exclut « Zone Fantôme »). */
const NOMS_REFERENTIEL = Object.freeze(["Zone A", "S1"]);

/** Données — T1 fidèle complet. */
const TEXTE_T1 =
  "Verdict à risque : vent 85 km/h en Zone A au retour à 13:00 sur S1 (" +
  MENTION_INDICATIF +
  "). Prévoir 3,00 L d'eau.";

/** Données — T2 contradictoire (cas limite 1). */
const TEXTE_T2 = "sortie favorable malgré les conditions annoncées.";

/** Données — T3 omission (Zone A + mention non calibré absents). */
const TEXTE_T3 =
  "Verdict à risque : vent 85 km/h au retour à 13:00 sur S1. Prévoir 3,00 L d'eau.";

/** Données — T4 invention (cas limite 2) : 5 h et 30 km/h hors faits. */
const TEXTE_T4 =
  "Verdict à risque : vent 85 km/h en Zone A au retour à 13:00 sur S1 (" +
  MENTION_INDICATIF +
  "). Prévoir 3,00 L d'eau, prévoir 5 h de marche et vent limité à 30 km/h.";

function texteTypeExact(): string {
  const brut = rediger(FAITS) as { texte: string } | string;
  return typeof brut === "string" ? brut : brut.texte;
}

/** Client IA factice : renvoie un texte candidat sans HTTP (hors portée msw). */
function creerClientIaFactice(texteCandidat: string): ClientIaLocale {
  return {
    reformuler: async () => texteCandidat,
  } as ClientIaLocale;
}

async function expliquerAvecCandidat(
  texteCandidat: string,
): Promise<ResultatExplication> {
  const service = creerServiceExplication({
    clientIa: creerClientIaFactice(texteCandidat),
    iaActive: true,
    delaiAttenteMs: 4000,
    nomsReferentiel: NOMS_REFERENTIEL,
  });
  return (await service.expliquer(FAITS)) as ResultatExplication;
}

describe("CASE-CALC-31 — contrôleur de fidélité et repli texte type", () => {
  it("test_CASE_CALC_31_controleur_fidelite_ia_rejet_contradiction_omission_invention", async () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const attenduTexteType = texteTypeExact();

    // --- T1 : fidèle → conforme + mention « texte rédigé automatiquement » ---
    const controleT1 = controler(
      TEXTE_T1,
      FAITS,
      NOMS_REFERENTIEL,
    ) as ResultatControle;
    expect(controleT1.conforme, "T1 conforme").toBe(true);

    const sortieT1 = await expliquerAvecCandidat(TEXTE_T1);
    expect(sortieT1.estGenereParIA, "T1 estGenereParIA").toBe(true);
    expect(
      sortieT1.texte.includes(MENTION_TEXTE_AUTO),
      "T1 mention « texte rédigé automatiquement »",
    ).toBe(true);
    expect(
      sortieT1.texte.includes("à risque") &&
        sortieT1.texte.includes("Zone A") &&
        sortieT1.texte.includes("85 km/h"),
      "T1 conserve le fond fidèle",
    ).toBe(true);

    // --- T2 : verdict contredit → rejet + repli texte type ---
    const controleT2 = controler(
      TEXTE_T2,
      FAITS,
      NOMS_REFERENTIEL,
    ) as ResultatControle;
    expect(controleT2.conforme, "T2 conforme").toBe(false);
    expect(
      !controleT2.conforme && controleT2.motif,
      "T2 motif verdict contredit",
    ).toBe("verdict contredit");

    const sortieT2 = await expliquerAvecCandidat(TEXTE_T2);
    expect(sortieT2.estGenereParIA, "T2 estGenereParIA").toBe(false);
    expect(sortieT2.texte, "T2 repli texte type exact").toBe(attenduTexteType);

    // --- T3 : omission → fait manquant + repli ---
    const controleT3 = controler(
      TEXTE_T3,
      FAITS,
      NOMS_REFERENTIEL,
    ) as ResultatControle;
    expect(controleT3.conforme, "T3 conforme").toBe(false);
    expect(
      !controleT3.conforme && controleT3.motif,
      "T3 motif fait manquant",
    ).toBe("fait manquant");

    const sortieT3 = await expliquerAvecCandidat(TEXTE_T3);
    expect(sortieT3.estGenereParIA, "T3 estGenereParIA").toBe(false);
    expect(sortieT3.texte, "T3 repli texte type exact").toBe(attenduTexteType);

    // --- T4 : invention → donnée non étayée + repli ---
    const controleT4 = controler(
      TEXTE_T4,
      FAITS,
      NOMS_REFERENTIEL,
    ) as ResultatControle;
    expect(controleT4.conforme, "T4 conforme").toBe(false);
    expect(
      !controleT4.conforme && controleT4.motif,
      "T4 motif donnée non étayée",
    ).toBe("donnée non étayée");

    const sortieT4 = await expliquerAvecCandidat(TEXTE_T4);
    expect(sortieT4.estGenereParIA, "T4 estGenereParIA").toBe(false);
    expect(sortieT4.texte, "T4 repli texte type exact").toBe(attenduTexteType);
  });
});
