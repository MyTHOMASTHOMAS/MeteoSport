/**
 * CASE-CALC-32 — Isolation stricte de la charge utile envoyée à l'API
 * Ollama externe (SPEC-CALC-07 AC-5, Contrainte 9, ADR-009, ADR-011 pt 12).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : contrôle de fidélité de la réponse → CASE-CALC-31 ;
 * repli erreur/timeout → CASE-CALC-30.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerClientIaLocale` ← `server/src/libs/ai/local-ai-client.lib.js`
 *   (SRV-LIB-025, `signature-server-libs.md`) — vrai HTTP, intercepté msw
 * - `creerServiceExplication` ← `server/src/services/calc/explanation.service.js`
 *   (SRV-SVC-026, `signature-server-services.md`)
 * - `rediger`, type `FaitsExplication` ← `server/src/domain/explanation/index.js`
 *   (SRV-DOM-058 → SRV-DOM-054/056 ; faits sans profil ni R-08)
 * - port IA ← `server/src/types/explanation-ai.types.js` (SRV-TYP-011)
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { creerClientIaLocale } from "../../../src/libs/ai/local-ai-client.lib.js";
import { creerServiceExplication } from "../../../src/services/calc/explanation.service.js";
import {
  rediger,
  type FaitsExplication,
} from "../../../src/domain/explanation/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Données — variables d'env Ollama (ADR-009). */
const OLLAMA_BASE_URL = "http://127.0.0.1:11434";
const OLLAMA_MODEL = "llama-test-calc-32";
const OLLAMA_GENERATE = `${OLLAMA_BASE_URL}/api/generate`;
const OLLAMA_CHAT = `${OLLAMA_BASE_URL}/api/chat`;

/** Données — profil utilisateur (amont pipeline, interdit dans le payload). */
const PROFIL_AMONT = Object.freeze({
  age: 34,
  poids: 72,
  taille: 178,
  vma: 14.5,
  email: "jean@exemple.re",
  compteId: "usr-99",
});

/** Données — secrets forçage R-08 (amont, interdits dans le payload). */
const FORCAGE_R08_AMONT = Object.freeze({
  auteur: "admin_ivan",
  motif: "Éboulement secret dossier #42",
  dateForcage: "2026-06-14",
});

/**
 * Sous-chaînes strictement interdites — union Gherkin Et (34, 72, 178, 14.5,
 * email, id, auteur, motif) et Résultat attendu (« 72 kg », « 34 ans »).
 */
const SOUS_CHAINES_INTERDITES = Object.freeze([
  "jean@exemple.re",
  "usr-99",
  "admin_ivan",
  "Éboulement secret dossier #42",
  "14.5",
  "72 kg",
  "178",
  "34 ans",
]);

/** Valeurs brutes profil du Gherkin Et (word-boundary, évite faux positif 11434). */
const NOMBRES_PROFIL_INTERDITS = Object.freeze([34, 72] as const);

/** Sous-chaînes autorisées dans le prompt (faits calculés). */
const SOUS_CHAINES_AUTORISEES = Object.freeze([
  "à risque",
  "Sentier X",
  "2026-06-14",
  "Zone A",
  "10:00",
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

/**
 * Faits d'explication autorisés (Données) — construits sans profil ni
 * auteur/motif R-08 (type FaitsExplication, ADR-009 pt 1–2).
 */
const FAITS: FaitsExplication = gelerProfond({
  verdict: "à risque",
  sentier: "Sentier X",
  estForcageAdmin: true,
  dateForcage: "2026-06-14",
  zone: "Zone A",
  heure: "10:00",
}) as FaitsExplication;

/** Capture msw du corps brut de la requête Ollama. */
let corpsRequeteCapture: string | null = null;
let methodeCapture: string | null = null;
let urlCapture: string | null = null;
let modelCapture: string | null = null;

function capturerRequete(request: Request): Promise<HttpResponse> {
  return request.text().then((corps) => {
    corpsRequeteCapture = corps;
    methodeCapture = request.method;
    urlCapture = request.url;
    try {
      const json = JSON.parse(corps) as { model?: string };
      modelCapture = typeof json.model === "string" ? json.model : null;
    } catch {
      modelCapture = null;
    }
    return HttpResponse.json(
      Object.freeze({
        model: OLLAMA_MODEL,
        response:
          "Verdict à risque : Sentier X forcé le 2026-06-14, Zone A à 10:00.",
        done: true,
      }),
    );
  });
}

const gardeReseauMsw = setupServer(
  http.post(OLLAMA_GENERATE, ({ request }) => capturerRequete(request)),
  http.post(OLLAMA_CHAT, ({ request }) => capturerRequete(request)),
  http.all(`${OLLAMA_BASE_URL}/*`, () => {
    return new HttpResponse("requête Ollama non prévue pour CASE-CALC-32", {
      status: 599,
    });
  }),
);

beforeAll(() => {
  gardeReseauMsw.listen({ onUnhandledRequest: "error" });
});

afterEach(() => {
  gardeReseauMsw.resetHandlers();
  corpsRequeteCapture = null;
  methodeCapture = null;
  urlCapture = null;
  modelCapture = null;
});

afterAll(() => {
  gardeReseauMsw.close();
});

describe("CASE-CALC-32 — isolation charge utile requête Ollama", () => {
  it("test_CASE_CALC_32_isolation_charge_utile_requete_ollama_msw", async () => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "TZ processus attendu UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    // Amont pipeline : profil + secrets R-08 présents (ne doivent pas fuiter)
    const contexteAmont = gelerProfond({
      profil: PROFIL_AMONT,
      forcage: FORCAGE_R08_AMONT,
      faits: FAITS,
    });
    expect(contexteAmont.profil.email).toBe("jean@exemple.re");
    expect(contexteAmont.forcage.auteur).toBe("admin_ivan");

    // Garde-fou type : les faits transmis à l'IA n'embarquent pas le profil
    const serialiseFaits = JSON.stringify(FAITS);
    for (const interdit of [
      "jean@exemple.re",
      "usr-99",
      "admin_ivan",
      "Éboulement secret dossier #42",
    ]) {
      expect(
        serialiseFaits.includes(interdit),
        `faits ne doivent pas contenir « ${interdit} »`,
      ).toBe(false);
    }
    // Clés profil / R-08 : comparées comme clés JSON entières
    // (« age » est une sous-chaîne légitime de « dateForcage »).
    for (const cleInterdite of [
      "age",
      "poids",
      "taille",
      "vma",
      "email",
      "compteId",
      "auteur",
      "motif",
    ]) {
      expect(
        serialiseFaits.includes(`"${cleInterdite}":`),
        `faits ne doivent pas contenir la clé « ${cleInterdite} »`,
      ).toBe(false);
    }

    const clientIa = creerClientIaLocale({
      baseUrl: OLLAMA_BASE_URL,
      model: OLLAMA_MODEL,
      delaiAttenteMs: 4000,
    });
    const service = creerServiceExplication({
      clientIa,
      iaActive: true,
      delaiAttenteMs: 4000,
      ollamaBaseUrl: OLLAMA_BASE_URL,
      ollamaModel: OLLAMA_MODEL,
      nomsReferentiel: Object.freeze(["Zone A", "Sentier X"]),
    });

    // Oracle texte type (rediger) — l'appel IA reçoit faits + texte type
    void rediger(FAITS);

    await service.expliquer(FAITS);

    expect(corpsRequeteCapture, "corps HTTP capturé par msw").not.toBeNull();
    expect(methodeCapture, "méthode HTTP").toBe("POST");
    expect(
      urlCapture === OLLAMA_GENERATE || urlCapture === OLLAMA_CHAT,
      "URL cible /api/generate ou /api/chat",
    ).toBe(true);
    expect(modelCapture, "model = OLLAMA_MODEL").toBe(OLLAMA_MODEL);

    const corps = corpsRequeteCapture as string;

    for (const autorisee of SOUS_CHAINES_AUTORISEES) {
      expect(
        corps.includes(autorisee),
        `payload doit contenir le fait « ${autorisee} »`,
      ).toBe(true);
    }

    for (const interdite of SOUS_CHAINES_INTERDITES) {
      expect(
        corps.includes(interdite),
        `payload ne doit pas contenir « ${interdite} »`,
      ).toBe(false);
    }

    for (const n of NOMBRES_PROFIL_INTERDITS) {
      expect(
        new RegExp(`\\b${n}\\b`).test(corps),
        `Gherkin Et : aucune occurrence brute de ${n} dans le body`,
      ).toBe(false);
    }
  });
});
