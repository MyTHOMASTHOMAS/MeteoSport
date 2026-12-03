/**
 * [SRV-LIB-025] Client HTTP du serveur d'inférence local Ollama
 * (`SPEC-ARCH-03`, `SPEC-CALC-07`, `ADR-009`). Reçoit l'URL, le modèle et le
 * délai par injection ; valide la réponse JSON en `unknown` via Zod. Aucune
 * donnée personnelle n'est ajoutée : seuls `texteType` et `faits` de la
 * demande sont transmis.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import type {
  ClientIaLocale,
  DemandeReformulation,
} from "../../types/explanation-ai.types.js";

/** Options injectées du client Ollama. */
export interface OptionsClientIaLocale {
  /** URL de base (`OLLAMA_BASE_URL`), sans slash final obligatoire. */
  readonly baseUrl: string;
  /** Identifiant du modèle (`OLLAMA_MODEL`). */
  readonly model: string;
  /** Délai d'attente par défaut (ms), utilisé si `demande.delaiMaxMs` est invalide. */
  readonly delaiAttenteMs: number;
}

/** Schéma de la réponse Ollama `/api/generate`. */
const schemaReponseOllama = z.object({
  response: z.string().min(1),
});

/**
 * Normalise l'URL de base (retire le slash final).
 *
 * @param baseUrl - URL brute.
 * @returns L'URL sans slash final.
 */
function normaliserBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/u, "");
}

/**
 * Construit le prompt de reformulation à partir du texte type et des faits.
 *
 * @param demande - Demande de reformulation.
 * @returns Le prompt envoyé à Ollama.
 */
function construirePrompt(demande: DemandeReformulation): string {
  return [
    "Reformule le texte suivant en langage courant.",
    "N'ajoute ni ne retire aucune information.",
    "Ne mentionne aucune donnée personnelle.",
    "",
    "Texte type :",
    demande.texteType,
    "",
    "Faits :",
    JSON.stringify(demande.faits),
  ].join("\n");
}

/**
 * Indique si l'erreur correspond à un abandon (délai dépassé).
 *
 * @param cause - Erreur capturée.
 * @returns `true` si l'appel a été annulé.
 */
function isAbandon(cause: unknown): boolean {
  return (
    cause instanceof Error &&
    (cause.name === "AbortError" || cause.name === "TimeoutError")
  );
}

/**
 * Appelle Ollama et renvoie le texte reformulé brut.
 *
 * @param url - URL complète `/api/generate`.
 * @param model - Modèle demandé.
 * @param demande - Demande de reformulation.
 * @param delaiMs - Délai maximal d'attente.
 * @returns Le champ `response` de Ollama.
 * @throws {Error} Si le délai est dépassé, si le HTTP échoue ou si le JSON est illisible.
 */
async function appelerOllama(
  url: string,
  model: string,
  demande: DemandeReformulation,
  delaiMs: number,
): Promise<string> {
  const controleur = new AbortController();
  const minuterie = setTimeout(() => {
    controleur.abort();
  }, delaiMs);
  try {
    const reponse = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      signal: controleur.signal,
      body: JSON.stringify({
        model,
        prompt: construirePrompt(demande),
        stream: false,
        options: { temperature: 0 },
      }),
    });
    if (!reponse.ok) {
      throw new Error(`Serveur d'IA locale en erreur HTTP ${reponse.status}.`);
    }
    let brut: unknown;
    try {
      brut = await reponse.json();
    } catch (cause) {
      throw new Error("Réponse du serveur d'IA locale illisible.", { cause });
    }
    const parse = schemaReponseOllama.safeParse(brut);
    if (!parse.success) {
      throw new Error("Réponse du serveur d'IA locale illisible.");
    }
    return parse.data.response;
  } catch (cause) {
    if (isAbandon(cause)) {
      throw new Error("Délai d'attente de l'IA locale dépassé.", { cause });
    }
    throw cause;
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Crée le client d'IA locale (Ollama `/api/generate`).
 *
 * @param options - URL de base, modèle et délai d'attente.
 * @returns Le client figé implémentant `ClientIaLocale`.
 * @throws {RangeError} Si le délai d'attente n'est pas strictement positif.
 */
export function creerClientIaLocale(
  options: OptionsClientIaLocale,
): ClientIaLocale {
  if (!Number.isFinite(options.delaiAttenteMs) || options.delaiAttenteMs <= 0) {
    throw new RangeError(
      "Délai d'attente IA invalide : nombre de millisecondes strictement positif attendu.",
    );
  }

  const urlGenerate = `${normaliserBaseUrl(options.baseUrl)}/api/generate`;

  return Object.freeze({
    reformuler: async (demande: DemandeReformulation): Promise<string> => {
      const delai =
        Number.isFinite(demande.delaiMaxMs) && demande.delaiMaxMs > 0
          ? demande.delaiMaxMs
          : options.delaiAttenteMs;
      return appelerOllama(urlGenerate, options.model, demande, delai);
    },
  });
}
