/**
 * CASE-CALC-30 — Repli garanti vers les textes types et hygiène des logs
 * Ollama (SPEC-CALC-07 AC-3, REQ-009, ADR-009, ADR-011 pt 12).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : détail de `controler` → CASE-CALC-31 ;
 * payload JSON Ollama réussi → CASE-CALC-32.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerServiceExplication` ← `server/src/services/calc/explanation.service.js`
 *   (SRV-SVC-026, `signature-server-services.md`)
 * - `creerClientIaLocale` ← `server/src/libs/ai/local-ai-client.lib.js`
 *   (SRV-LIB-025, `signature-server-libs.md`) — vrai HTTP, intercepté msw
 * - `rediger`, type `FaitsExplication` ← `server/src/domain/explanation/index.js`
 *   (SRV-DOM-058 → SRV-DOM-056 ; oracle du texte type exact)
 * - type `Journaliseur` ← `server/src/types/logger.types.js` (SRV-TYP-002)
 * - port IA ← `server/src/types/explanation-ai.types.js` (SRV-TYP-011)
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { delay, http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { creerClientIaLocale } from "../../../src/libs/ai/local-ai-client.lib.js";
import { creerServiceExplication } from "../../../src/services/calc/explanation.service.js";
import {
  rediger,
  type FaitsExplication,
} from "../../../src/domain/explanation/index.js";
import type { Journaliseur } from "../../../src/types/logger.types.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données — URL / modèle Ollama (variables d'env ADR-009). */
const OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const OLLAMA_MODEL = "llama-test-calc-30";
const OLLAMA_GENERATE = `${OLLAMA_BASE_URL}/api/generate`;

/**
 * Données — délai nominal 4000 ms ; raccourci injecté pour F3
 * (CASE : « ou délai injecté raccourci en test »).
 */
const IA_DELAI_ATTENTE_NOMINAL_MS = 4000;
const IA_DELAI_ATTENTE_TEST_MS = 80;
const DELAI_REPONSE_TIMEOUT_MS = IA_DELAI_ATTENTE_TEST_MS + 50;

/** Marqueurs de faits interdits dans les logs de repli (Résultat attendu). */
const NOM_ZONE_FAIT = "Zone A";
const VERDICT_FAIT = "à risque";
const VALEUR_METEO_FAIT = "85 km/h";

type EntreeJournal = {
  niveau: string;
  message: string;
  champs: Record<string, unknown>;
  texteBrut: string;
};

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

function estEnregistrement(v: unknown): v is Record<string, unknown> {
  return v !== null && typeof v === "object" && !Array.isArray(v);
}

/** Journaliseur mémoire (port SRV-TYP-002) — hygiène ADR-011 pt 12. */
function creerJournaliseurMemoire(journal: EntreeJournal[]): Journaliseur {
  const enregistrer =
    (niveau: string) =>
    (
      champsOuMessage: unknown,
      messageEventuel?: string,
      ...reste: unknown[]
    ): void => {
      let champs: Record<string, unknown> = {};
      let message = "";
      if (typeof champsOuMessage === "string") {
        message = champsOuMessage;
      } else if (estEnregistrement(champsOuMessage)) {
        champs = { ...champsOuMessage };
        message =
          typeof messageEventuel === "string"
            ? messageEventuel
            : typeof champs.msg === "string"
              ? champs.msg
              : typeof champs.message === "string"
                ? champs.message
                : "";
      } else if (typeof messageEventuel === "string") {
        message = messageEventuel;
      }
      const texteBrut = [
        message,
        JSON.stringify(champs),
        ...reste.map((v) => String(v)),
      ].join(" ");
      journal.push({ niveau, message, champs, texteBrut });
    };

  return {
    fatal: enregistrer("fatal"),
    error: enregistrer("error"),
    warn: enregistrer("warn"),
    info: enregistrer("info"),
    debug: enregistrer("debug"),
    trace: enregistrer("trace"),
    child: () => creerJournaliseurMemoire(journal),
  } as Journaliseur;
}

/** Faits d'explication (marqueurs contrôlés pour l'hygiène des logs). */
const FAITS: FaitsExplication = gelerProfond({
  verdict: VERDICT_FAIT,
  nomZone: NOM_ZONE_FAIT,
  criteres: Object.freeze([
    Object.freeze({
      nom: "vent",
      zone: NOM_ZONE_FAIT,
      heure: "13:00",
      passage: "retour",
      valeur: VALEUR_METEO_FAIT,
    }),
  ]),
}) as FaitsExplication;

const NOMS_REFERENTIEL = Object.freeze([NOM_ZONE_FAIT]);

/** Compteur HTTP sortants observés via msw (Résultat attendu). */
let compteurHttpSortants = 0;

/** Mode de réponse simulée Ollama pour le scénario courant. */
let modeReponseOllama: "aucun" | "http500" | "timeout" | "infidele" = "aucun";

const gardeReseauMsw = setupServer(
  http.post(OLLAMA_GENERATE, async () => {
    compteurHttpSortants += 1;
    if (modeReponseOllama === "http500") {
      return new HttpResponse("Internal Server Error", { status: 500 });
    }
    if (modeReponseOllama === "timeout") {
      await delay(DELAI_REPONSE_TIMEOUT_MS);
      return HttpResponse.json(
        Object.freeze({
          model: OLLAMA_MODEL,
          response: `Reformulation fidèle : ${VERDICT_FAIT} sur ${NOM_ZONE_FAIT}`,
          done: true,
        }),
      );
    }
    if (modeReponseOllama === "infidele") {
      return HttpResponse.json(
        Object.freeze({
          model: OLLAMA_MODEL,
          // Données F4 : « favorable » au lieu de « à risque »
          response: "Verdict favorable, sortie recommandée.",
          done: true,
        }),
      );
    }
    return new HttpResponse("mode msw non prévu", { status: 599 });
  }),
  http.all(`${OLLAMA_BASE_URL}/*`, () => {
    compteurHttpSortants += 1;
    return new HttpResponse("requête Ollama non prévue", { status: 599 });
  }),
);

function texteTypeExact(): string {
  const brut = rediger(FAITS) as { texte: string } | string;
  return typeof brut === "string" ? brut : brut.texte;
}

function creerService(options: {
  iaActive: boolean;
  delaiAttenteMs: number;
  journal: EntreeJournal[];
}) {
  const journaliseur = creerJournaliseurMemoire(options.journal);
  const clientIa = creerClientIaLocale({
    baseUrl: OLLAMA_BASE_URL,
    model: OLLAMA_MODEL,
    delaiAttenteMs: options.delaiAttenteMs,
  });
  return creerServiceExplication({
    clientIa,
    journaliseur,
    iaActive: options.iaActive,
    delaiAttenteMs: options.delaiAttenteMs,
    ollamaBaseUrl: OLLAMA_BASE_URL,
    ollamaModel: OLLAMA_MODEL,
    nomsReferentiel: NOMS_REFERENTIEL,
  });
}

function journalContientFaits(journal: EntreeJournal[]): boolean {
  const corpus = journal.map((e) => e.texteBrut).join("\n");
  return (
    corpus.includes(NOM_ZONE_FAIT) ||
    corpus.includes(VERDICT_FAIT) ||
    corpus.includes(VALEUR_METEO_FAIT) ||
    corpus.includes("nomZone") ||
    /85\s*km\/h/i.test(corpus)
  );
}

function logsRepli(journal: EntreeJournal[]): EntreeJournal[] {
  return journal.filter((e) => {
    const t = e.texteBrut.toLowerCase();
    return (
      t.includes("repli") ||
      t.includes("timeout") ||
      t.includes("500") ||
      t.includes("fidelity_rejected") ||
      t.includes("http 500")
    );
  });
}

beforeAll(() => {
  gardeReseauMsw.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  gardeReseauMsw.resetHandlers();
  compteurHttpSortants = 0;
  modeReponseOllama = "aucun";
});

afterAll(() => {
  gardeReseauMsw.close();
});

describe("CASE-CALC-30 — repli déterministe IA et hygiène des logs", () => {
  it("test_CASE_CALC_30_repli_deterministe_ia_desactivee_timeout_erreur_et_logs", async () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    const attenduTexteType = texteTypeExact();

    // --- F1 : IA_ACTIVE=false → 0 HTTP, log unique démarrage, texte type ---
    modeReponseOllama = "aucun";
    const journalF1: EntreeJournal[] = [];
    const serviceF1 = creerService({
      iaActive: false,
      delaiAttenteMs: IA_DELAI_ATTENTE_NOMINAL_MS,
      journal: journalF1,
    });

    const logsDesactivation = journalF1.filter((e) => {
      const t = e.texteBrut.toLowerCase();
      return (
        (t.includes("ia") || t.includes("ollama")) &&
        (t.includes("désactiv") ||
          t.includes("desactiv") ||
          t.includes("inactive") ||
          t.includes("disabled") ||
          t.includes("active=false") ||
          t.includes("ia_active"))
      );
    });
    expect(
      logsDesactivation.length,
      "F1 : 1 seul log au démarrage (IA désactivée)",
    ).toBe(1);

    compteurHttpSortants = 0;
    const resultatF1a = (await serviceF1.expliquer(
      FAITS,
    )) as ResultatExplication;
    const resultatF1b = (await serviceF1.expliquer(
      FAITS,
    )) as ResultatExplication;

    expect(compteurHttpSortants, "F1 : 0 requête Ollama").toBe(0);
    expect(resultatF1a.estGenereParIA, "F1a estGenereParIA").toBe(false);
    expect(resultatF1a.texte, "F1a texte type exact").toBe(attenduTexteType);
    expect(resultatF1b.texte, "F1b texte type exact").toBe(attenduTexteType);
    expect(
      journalF1.filter((e) => {
        const t = e.texteBrut.toLowerCase();
        return (
          (t.includes("ia") || t.includes("ollama")) &&
          (t.includes("désactiv") ||
            t.includes("desactiv") ||
            t.includes("inactive") ||
            t.includes("disabled") ||
            t.includes("active=false") ||
            t.includes("ia_active"))
        );
      }).length,
      "F1 : toujours un seul log de désactivation après requêtes",
    ).toBe(1);

    // --- F2 : HTTP 500 → 1 appel, repli texte type, log sans faits ---
    modeReponseOllama = "http500";
    compteurHttpSortants = 0;
    const journalF2: EntreeJournal[] = [];
    const serviceF2 = creerService({
      iaActive: true,
      delaiAttenteMs: IA_DELAI_ATTENTE_NOMINAL_MS,
      journal: journalF2,
    });
    const debutF2 = Date.now();
    const resultatF2 = (await serviceF2.expliquer(
      FAITS,
    )) as ResultatExplication;
    const dureeF2 = Date.now() - debutF2;

    expect(compteurHttpSortants, "F2 : 1 requête HTTP").toBe(1);
    expect(resultatF2.estGenereParIA, "F2 estGenereParIA").toBe(false);
    expect(resultatF2.texte, "F2 texte type exact").toBe(attenduTexteType);
    expect(
      dureeF2 <= IA_DELAI_ATTENTE_NOMINAL_MS + 500,
      "F2 : pas de blocage au-delà du délai",
    ).toBe(true);

    const repliF2 = logsRepli(journalF2);
    expect(repliF2.length, "F2 : log de repli présent").toBeGreaterThan(0);
    expect(
      repliF2.some(
        (e) =>
          e.texteBrut.includes("500") ||
          e.texteBrut.toLowerCase().includes("http 500"),
      ),
      "F2 : cause technique HTTP 500",
    ).toBe(true);
    expect(
      journalContientFaits(repliF2),
      "F2 : logs de repli sans contenu des faits",
    ).toBe(false);

    // --- F3 : timeout > délai (délai raccourci en test) ---
    modeReponseOllama = "timeout";
    compteurHttpSortants = 0;
    const journalF3: EntreeJournal[] = [];
    const serviceF3 = creerService({
      iaActive: true,
      delaiAttenteMs: IA_DELAI_ATTENTE_TEST_MS,
      journal: journalF3,
    });
    const debutF3 = Date.now();
    const resultatF3 = (await serviceF3.expliquer(
      FAITS,
    )) as ResultatExplication;
    const dureeF3 = Date.now() - debutF3;

    expect(compteurHttpSortants, "F3 : 1 requête HTTP").toBe(1);
    expect(resultatF3.estGenereParIA, "F3 estGenereParIA").toBe(false);
    expect(resultatF3.texte, "F3 texte type exact").toBe(attenduTexteType);
    expect(
      dureeF3 <= IA_DELAI_ATTENTE_TEST_MS + 500,
      "F3 : respect du budget IA_DELAI_ATTENTE",
    ).toBe(true);

    const repliF3 = logsRepli(journalF3);
    expect(repliF3.length, "F3 : log de repli présent").toBeGreaterThan(0);
    expect(
      repliF3.some((e) => e.texteBrut.toLowerCase().includes("timeout")),
      "F3 : cause technique timeout",
    ).toBe(true);
    expect(
      journalContientFaits(repliF3),
      "F3 : logs de repli sans contenu des faits",
    ).toBe(false);

    // --- F4 : réponse infidèle (favorable ≠ à risque) → fidelity_rejected ---
    modeReponseOllama = "infidele";
    compteurHttpSortants = 0;
    const journalF4: EntreeJournal[] = [];
    const serviceF4 = creerService({
      iaActive: true,
      delaiAttenteMs: IA_DELAI_ATTENTE_NOMINAL_MS,
      journal: journalF4,
    });
    const resultatF4 = (await serviceF4.expliquer(
      FAITS,
    )) as ResultatExplication;

    expect(compteurHttpSortants, "F4 : 1 requête HTTP").toBe(1);
    expect(resultatF4.estGenereParIA, "F4 estGenereParIA").toBe(false);
    expect(resultatF4.texte, "F4 texte type exact").toBe(attenduTexteType);

    const repliF4 = logsRepli(journalF4);
    expect(repliF4.length, "F4 : log de repli présent").toBeGreaterThan(0);
    expect(
      repliF4.some((e) => e.texteBrut.includes("fidelity_rejected")),
      "F4 : cause technique fidelity_rejected (Résultat attendu)",
    ).toBe(true);
    expect(
      journalContientFaits(repliF4),
      "F4 : logs de repli sans contenu des faits",
    ).toBe(false);
  });
});
