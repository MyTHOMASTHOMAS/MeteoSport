/**
 * Client de test de l'API (`ADR-011` point 2) : enveloppe `fetch`, conserve
 * les cookies renvoyés par l'API (dont le cookie de session) et les renvoie
 * aux requêtes suivantes. Un client = un appareil : deux clients sur le même
 * compte simulent deux appareils.
 */

/** Client HTTP de test lié à une adresse d'application démarrée. */
export interface ClientTest {
  /** Exécute une requête sur `adresse + chemin` avec les cookies conservés. */
  readonly fetch: (chemin: string, init?: RequestInit) => Promise<Response>;
  /** Cookies conservés (nom → valeur). */
  readonly cookies: Map<string, string>;
  /** Copie des cookies conservés. */
  readonly lireCookies: () => Record<string, string>;
}

/**
 * Indique si un en-tête `Set-Cookie` supprime le cookie (`Max-Age=0` ou date
 * d'expiration passée).
 *
 * @param attributs - Attributs qui suivent `nom=valeur`.
 * @returns `true` si le cookie est retiré.
 */
function estSuppression(attributs: readonly string[]): boolean {
  return attributs.some((attribut) => {
    const [nomBrut, valeurBrute = ""] = attribut.split("=");
    const nom = (nomBrut ?? "").trim().toLowerCase();
    if (nom === "max-age") {
      return Number(valeurBrute.trim()) <= 0;
    }
    if (nom === "expires") {
      const date = Date.parse(valeurBrute.trim());
      return !Number.isNaN(date) && date <= Date.now();
    }
    return false;
  });
}

/**
 * Met à jour les cookies conservés depuis les en-têtes `Set-Cookie`.
 *
 * @param cookies - Cookies conservés.
 * @param reponse - Réponse HTTP reçue.
 */
function memoriserCookies(
  cookies: Map<string, string>,
  reponse: Response,
): void {
  for (const enTete of reponse.headers.getSetCookie()) {
    const [paire = "", ...attributs] = enTete.split(";");
    const separateur = paire.indexOf("=");
    if (separateur <= 0) {
      continue;
    }
    const nom = paire.slice(0, separateur).trim();
    const valeur = paire.slice(separateur + 1).trim();
    if (estSuppression(attributs) || valeur.length === 0) {
      cookies.delete(nom);
    } else {
      cookies.set(nom, valeur);
    }
  }
}

/**
 * Crée un client de test pour une application démarrée sur `adresse`.
 *
 * @param adresse - Adresse de base, par exemple `http://127.0.0.1:41234`.
 * @returns Le client de test.
 */
export function creerClientTest(adresse: string): ClientTest {
  const cookies = new Map<string, string>();
  const base = adresse.replace(/\/+$/u, "");

  const fetchClient = async (
    chemin: string,
    init: RequestInit = {},
  ): Promise<Response> => {
    const enTetes = new Headers(init.headers);
    if (cookies.size > 0 && !enTetes.has("cookie")) {
      enTetes.set(
        "cookie",
        [...cookies].map(([nom, valeur]) => `${nom}=${valeur}`).join("; "),
      );
    }
    const url = /^https?:\/\//u.test(chemin) ? chemin : `${base}${chemin}`;
    const reponse = await fetch(url, {
      ...init,
      headers: enTetes,
      redirect: init.redirect ?? "manual",
    });
    memoriserCookies(cookies, reponse);
    return reponse;
  };

  return {
    fetch: fetchClient,
    cookies,
    lireCookies: () => Object.fromEntries(cookies),
  };
}
