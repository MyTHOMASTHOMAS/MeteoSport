/**
 * [WEB-LIB-002] Connecteur HTTP `fetch` brut vers l'API (`SPEC-ARCH-03` AC-4,
 * `SPEC-ARCH-06` AC-2, `ADR-006`).
 * Seul module de `web/src/libs/` autorisé à appeler `fetch`.
 *
 * @packageDocumentation
 */

/** Méthodes HTTP supportées par le transport client. */
export type MethodeHttp = "GET" | "POST" | "PUT" | "DELETE" | "PATCH";

/** Format de lecture attendu pour la réponse HTTP. */
export type FormatReponseTransport = "json" | "blob";

/** Paramètres d'exécution d'une requête `fetch` brute. */
export interface OptionsTransportHttp {
  /** URL cible relative (ex. `/api/session`). */
  readonly url: string;
  /** Méthode HTTP. */
  readonly methode: MethodeHttp;
  /** Corps JSON à sérialiser, si présent. */
  readonly corps?: unknown;
  /** Délai maximal en millisecondes avant abandon (`AbortController`). */
  readonly delaiMaxMs: number;
  /** Format de lecture de la réponse. */
  readonly formatReponse: FormatReponseTransport;
}

/** Résultat brut normalisé retourné par le transport `fetch`. */
export type ResultatTransportHttp =
  | {
      readonly type: "reponse_json";
      readonly statut: number;
      readonly donnees: unknown;
    }
  | {
      readonly type: "reponse_blob";
      readonly statut: number;
      readonly contenu: Blob;
      readonly nomFichier: string | null;
    }
  | {
      readonly type: "delai_depasse";
    }
  | {
      readonly type: "erreur_reseau";
    };

/**
 * Extrait un nom de fichier éventuel depuis l'en-tête `Content-Disposition`.
 *
 * @param enTete - Valeur brute de l'en-tête `Content-Disposition`.
 * @returns Nom de fichier extrait ou `null`.
 */
function extraireNomFichier(enTete: string | null): string | null {
  if (enTete === null || enTete.length === 0) {
    return null;
  }
  const correspondanceUtf8 = /filename\*=UTF-8''([^;]+)/iu.exec(enTete);
  if (correspondanceUtf8?.[1] !== undefined) {
    return decodeURIComponent(correspondanceUtf8[1].trim());
  }
  const correspondanceStandard = /filename="?([^";]+)"?/iu.exec(enTete);
  if (correspondanceStandard?.[1] !== undefined) {
    return correspondanceStandard[1].trim();
  }
  return null;
}

/**
 * Parse prudemment le corps texte d'une réponse en JSON (`undefined` si vide,
 * ou `null` si la réponse n'est pas du JSON valide, ex. page HTML Nginx 502).
 *
 * @param reponse - Réponse `fetch` reçue.
 * @returns Valeur JSON décodée, `undefined` ou `null`.
 */
async function lireCorpsJsonPrudent(reponse: Response): Promise<unknown> {
  const texte = await reponse.text();
  if (texte.trim().length === 0) {
    return undefined;
  }
  try {
    return JSON.parse(texte) as unknown;
  } catch {
    return null;
  }
}

/**
 * Exécute un appel `fetch` de même origine (`credentials: "same-origin"`) avec
 * gestion de délai d'attente et distinction entre réponse HTTP et coupure réseau.
 *
 * @param options - Paramètres complets de la requête.
 * @returns Résultat brut du transport.
 */
export async function executerRequeteTransport(
  options: OptionsTransportHttp,
): Promise<ResultatTransportHttp> {
  const controleur = new AbortController();
  const minuterie = setTimeout(() => {
    controleur.abort();
  }, options.delaiMaxMs);

  const enTetes: Record<string, string> = {};
  let body: string | undefined;

  if (options.corps !== undefined) {
    enTetes["Content-Type"] = "application/json";
    body = JSON.stringify(options.corps);
  }

  try {
    const reponse = await fetch(options.url, {
      method: options.methode,
      credentials: "same-origin",
      headers: enTetes,
      body,
      signal: controleur.signal,
    });

    if (options.formatReponse === "blob" && reponse.ok) {
      const contenu = await reponse.blob();
      const nomFichier = extraireNomFichier(
        reponse.headers.get("content-disposition"),
      );
      return {
        type: "reponse_blob",
        statut: reponse.status,
        contenu,
        nomFichier,
      };
    }

    const donnees = await lireCorpsJsonPrudent(reponse);
    return {
      type: "reponse_json",
      statut: reponse.status,
      donnees,
    };
  } catch (erreur: unknown) {
    if (erreur instanceof DOMException && erreur.name === "AbortError") {
      return { type: "delai_depasse" };
    }
    return { type: "erreur_reseau" };
  } finally {
    clearTimeout(minuterie);
  }
}
