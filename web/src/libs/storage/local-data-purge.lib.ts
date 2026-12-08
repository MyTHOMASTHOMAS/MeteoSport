/**
 * [WEB-LIB-003] Purge complète des données locales du navigateur
 * (`SPEC-ARCH-03` AC-4, `SPEC-ARCH-06` AC-3, `SPEC-AUTH-02` AC-7, `SPEC-AUTH-10` AC-5, `ADR-006`).
 * Seul module du frontend autorisé à accéder à `localStorage`, `sessionStorage`,
 * `indexedDB`, `document.cookie` et `caches`.
 *
 * @packageDocumentation
 */
import {
  PARAM_MOTIF_REDIRECTION,
  ROUTE_CONNEXION,
  ROUTE_INSCRIPTION,
  ROUTE_MENTIONS_LEGALES,
  ROUTE_REINITIALISATION,
  ROUTE_REINITIALISATION_DEMANDE,
} from "../../constants/routes.constants.js";

/** Préfixe du précache Workbox conservé pour l'écran hors connexion (`ADR-006`). */
const PREFIXE_PRECACHE_COQUILLE = "workbox-precache";

/** Routes publiques ne devant pas déclencher de rechargement en boucle sur 401. */
const ROUTES_SANS_REDIRECTION: ReadonlySet<string> = new Set([
  ROUTE_CONNEXION,
  ROUTE_INSCRIPTION,
  ROUTE_REINITIALISATION_DEMANDE,
  ROUTE_REINITIALISATION,
  ROUTE_MENTIONS_LEGALES,
]);

/** Options de purge locale et de redirection vers l'écran de connexion. */
export interface OptionsPurgeLocale {
  /** Motif optionnel ajouté en paramètre d'URL (`?motif=...`). */
  readonly motif?: string;
  /** Force la redirection vers `/connexion` même depuis une route publique. */
  readonly shouldForcerRedirection?: boolean;
}

/**
 * Supprime tous les cookies accessibles par JavaScript sur le domaine courant.
 */
function purgerCookiesScript(): void {
  if (typeof document === "undefined" || document.cookie.trim() === "") {
    return;
  }
  const paires = document.cookie.split(";");
  for (const paire of paires) {
    const indexEgal = paire.indexOf("=");
    const nom = (indexEgal >= 0 ? paire.slice(0, indexEgal) : paire).trim();
    if (nom.length > 0) {
      document.cookie = `${nom}=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/`;
    }
  }
}

/**
 * Supprime toutes les bases IndexedDB connues de l'origine courante.
 */
async function purgerIndexedDb(): Promise<void> {
  if (typeof indexedDB === "undefined") {
    return;
  }
  if (typeof indexedDB.databases !== "function") {
    return;
  }
  const bases = await indexedDB.databases();
  const suppressions = bases
    .map((base) => base.name)
    .filter((nom): nom is string => typeof nom === "string" && nom.length > 0)
    .map(
      (nom) =>
        new Promise<void>((resolve) => {
          const requete = indexedDB.deleteDatabase(nom);
          requete.onsuccess = () => resolve();
          requete.onerror = () => resolve();
          requete.onblocked = () => resolve();
        }),
    );
  await Promise.all(suppressions);
}

/**
 * Supprime tous les caches du navigateur sauf le précache de la coquille Workbox.
 */
async function purgerCachesHorsPrecache(): Promise<void> {
  if (typeof caches === "undefined") {
    return;
  }
  const noms = await caches.keys();
  const suppressions = noms
    .filter((nom) => !nom.startsWith(PREFIXE_PRECACHE_COQUILLE))
    .map((nom) => caches.delete(nom));
  await Promise.all(suppressions);
}

/**
 * Efface l'ensemble des stockages navigateur (`localStorage`, `sessionStorage`,
 * cookies lisibles par script, bases `IndexedDB` et caches hors précache coquille),
 * puis redirige vers l'écran de connexion afin de vider l'état mémoire.
 *
 * @param options - Options facultatives de motif et de redirection.
 * @returns Aucune valeur.
 */
export async function purgerDonneesLocales(
  options: OptionsPurgeLocale = {},
): Promise<void> {
  if (typeof window === "undefined") {
    return;
  }

  try {
    localStorage.clear();
  } catch {
    // Stockage éventuellement bloqué par le navigateur : on poursuit la purge.
  }

  try {
    sessionStorage.clear();
  } catch {
    // Stockage de session indisponible : on poursuit la purge.
  }

  purgerCookiesScript();
  await purgerIndexedDb();
  await purgerCachesHorsPrecache();

  const cheminActuel = window.location.pathname;
  const shouldRediriger =
    options.shouldForcerRedirection === true ||
    !ROUTES_SANS_REDIRECTION.has(cheminActuel);

  if (!shouldRediriger) {
    return;
  }

  const destination =
    options.motif !== undefined && options.motif.length > 0
      ? `${ROUTE_CONNEXION}?${PARAM_MOTIF_REDIRECTION}=${encodeURIComponent(options.motif)}`
      : ROUTE_CONNEXION;

  window.location.replace(destination);
}
