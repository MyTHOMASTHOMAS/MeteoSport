/**
 * [SRV-LIB-018] Appel HTTP JSON par `fetch` avec délai maximal
 * (`SPEC-ARCH-03`, `SPEC-METEO-01`, `REQ-103`, `ADR-005`, `ADR-011` point 8).
 * Distingue erreur de statut, délai dépassé, réponse illisible et refus pour
 * quota (avec `Retry-After` éventuel). Aucune clé ni corps brut dans les
 * messages. L'horloge injectée sert uniquement au calcul d'une reprise relative.
 *
 * @packageDocumentation
 */
import type { Horloge } from "../../types/clock.types.js";
import type {
  CodeEchecSource,
  EchecSource,
} from "../../types/weather-source.types.js";

/** Options du client HTTP JSON. */
export interface OptionsHttpJson {
  /** Horloge injectée (reprise relative `Retry-After` en secondes). */
  readonly horloge: Horloge;
  /** Délai maximal d'attente d'une réponse, en millisecondes. */
  readonly delaiMaxMs: number;
}

/** Options d'un GET JSON. */
export interface OptionsGetJson {
  /** Identifiant de la source (journal / `EchecSource`). */
  readonly sourceId: string;
  /** En-têtes HTTP additionnels (clé d'API, accept…). */
  readonly headers?: Readonly<Record<string, string>>;
}

/** Client HTTP JSON figé. */
export interface ClientHttpJson {
  /**
   * Effectue un GET et renvoie le JSON parsé.
   *
   * @param url - URL absolue.
   * @param options - Source et en-têtes.
   * @returns Le corps JSON (`unknown`), à valider par l'appelant.
   * @throws {ErreurCollecteSource} En cas de panne, délai, JSON illisible ou quota.
   */
  readonly getJson: (url: string, options: OptionsGetJson) => Promise<unknown>;
}

/**
 * Erreur typée d'une collecte HTTP / source externe (`EchecSource`).
 * Rejetée par promesse ; jamais de pile ni de corps brut dans `message`.
 */
export class ErreurCollecteSource extends Error implements EchecSource {
  /** Nom de la classe. */
  override readonly name = "ErreurCollecteSource";

  /** Issue d'échec. */
  readonly code: CodeEchecSource;

  /** Identifiant de la source. */
  readonly sourceId: string;

  /** Reprise éventuelle après quota. */
  readonly heureReprise?: string;

  /**
   * @param echec - Champs de l'échec typé.
   */
  constructor(echec: EchecSource) {
    super(echec.message);
    this.code = echec.code;
    this.sourceId = echec.sourceId;
    if (echec.heureReprise !== undefined) {
      this.heureReprise = echec.heureReprise;
    }
  }
}

/**
 * Indique si la cause est un abandon (délai dépassé).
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
 * Construit une erreur de collecte.
 *
 * @param sourceId - Source.
 * @param code - Issue.
 * @param message - Message neutre.
 * @param heureReprise - Reprise optionnelle.
 * @returns L'erreur typée.
 */
function echecSource(
  sourceId: string,
  code: CodeEchecSource,
  message: string,
  heureReprise?: string,
): ErreurCollecteSource {
  if (heureReprise === undefined) {
    return new ErreurCollecteSource({ code, sourceId, message });
  }
  return new ErreurCollecteSource({ code, sourceId, message, heureReprise });
}

/**
 * Interprète l'en-tête `Retry-After` (secondes ou date HTTP).
 *
 * @param brut - Valeur de l'en-tête.
 * @param horloge - Horloge pour une durée relative.
 * @returns Instant ISO, ou `undefined` si illisible.
 */
function interpreterRetryAfter(
  brut: string | null,
  horloge: Horloge,
): string | undefined {
  if (brut === null || brut.trim() === "") {
    return undefined;
  }
  const texte = brut.trim();
  if (/^\d+$/u.test(texte)) {
    const secondes = Number.parseInt(texte, 10);
    if (!Number.isFinite(secondes) || secondes < 0) {
      return undefined;
    }
    return new Date(
      horloge.maintenant().getTime() + secondes * 1_000,
    ).toISOString();
  }
  const dateHttp = new Date(texte);
  if (Number.isNaN(dateHttp.getTime())) {
    return undefined;
  }
  return dateHttp.toISOString();
}

/**
 * Classe un statut HTTP non OK.
 *
 * @param statut - Code HTTP.
 * @param sourceId - Source.
 * @param retryAfter - En-tête brut éventuel.
 * @param horloge - Horloge.
 * @returns L'erreur typée.
 */
function erreurStatutHttp(
  statut: number,
  sourceId: string,
  retryAfter: string | null,
  horloge: Horloge,
): ErreurCollecteSource {
  if (statut === 429) {
    return echecSource(
      sourceId,
      "quota_refuse",
      "Quota de la source refusé.",
      interpreterRetryAfter(retryAfter, horloge),
    );
  }
  return echecSource(
    sourceId,
    "source_en_erreur",
    "La source a répondu par une erreur HTTP.",
  );
}

/**
 * Lit et parse le corps JSON d'une réponse OK.
 *
 * @param reponse - Réponse fetch.
 * @param sourceId - Source.
 * @returns Le JSON parsé.
 * @throws {ErreurCollecteSource} Si le corps n'est pas un JSON lisible.
 */
async function lireJsonOk(
  reponse: Response,
  sourceId: string,
): Promise<unknown> {
  let texte: string;
  try {
    texte = await reponse.text();
  } catch {
    throw echecSource(
      sourceId,
      "reponse_illisible",
      "Réponse de la source illisible.",
    );
  }
  try {
    return JSON.parse(texte) as unknown;
  } catch {
    throw echecSource(
      sourceId,
      "reponse_illisible",
      "Réponse de la source illisible.",
    );
  }
}

/**
 * Exécute le GET avec délai maximal.
 *
 * @param url - URL.
 * @param options - Source et en-têtes.
 * @param delaiMaxMs - Délai.
 * @param horloge - Horloge.
 * @returns JSON parsé.
 * @throws {ErreurCollecteSource} Selon l'échec rencontré.
 */
async function executerGetJson(
  url: string,
  options: OptionsGetJson,
  delaiMaxMs: number,
  horloge: Horloge,
): Promise<unknown> {
  const controleur = new AbortController();
  const minuterie = setTimeout(() => {
    controleur.abort();
  }, delaiMaxMs);

  try {
    let reponse: Response;
    try {
      reponse = await fetch(url, {
        method: "GET",
        headers: { accept: "application/json", ...options.headers },
        signal: controleur.signal,
      });
    } catch (cause) {
      if (isAbandon(cause)) {
        throw echecSource(
          options.sourceId,
          "delai_depasse",
          "Délai d'attente de la source dépassé.",
        );
      }
      throw echecSource(
        options.sourceId,
        "source_en_erreur",
        "Connexion à la source interrompue.",
      );
    }

    if (!reponse.ok) {
      throw erreurStatutHttp(
        reponse.status,
        options.sourceId,
        reponse.headers.get("Retry-After"),
        horloge,
      );
    }

    return lireJsonOk(reponse, options.sourceId);
  } finally {
    clearTimeout(minuterie);
  }
}

/**
 * Crée le client HTTP JSON (délai maximal, erreurs typées).
 *
 * @param options - Horloge et délai maximal.
 * @returns Le client figé.
 * @throws {RangeError} Si le délai n'est pas strictement positif.
 */
export function creerHttpJson(options: OptionsHttpJson): ClientHttpJson {
  if (!Number.isFinite(options.delaiMaxMs) || options.delaiMaxMs <= 0) {
    throw new RangeError(
      "Délai HTTP invalide : nombre de millisecondes strictement positif attendu.",
    );
  }

  const { horloge, delaiMaxMs } = options;

  return Object.freeze({
    getJson: (url: string, getOptions: OptionsGetJson): Promise<unknown> =>
      executerGetJson(url, getOptions, delaiMaxMs, horloge),
  });
}
