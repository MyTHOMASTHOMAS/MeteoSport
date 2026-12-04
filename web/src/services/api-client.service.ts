/**
 * [WEB-SVC-003] Client HTTP unique du frontend (`SPEC-ARCH-03`, `SPEC-ARCH-04`,
 * `SPEC-ARCH-06`, `ADR-006`).
 * Centralise la validation Zod unique des réponses JSON, la détection hors
 * connexion vs service indisponible (`502` / `504` / délai dépassé) et la purge
 * locale sur `401` (hors routes publiques d'authentification).
 *
 * @packageDocumentation
 */
import { schemaCorpsErreur } from "@meteosport/shared/schemas/common.schema.js";
import type { z } from "zod";

import {
  ROUTES_API_SANS_PURGE_401,
  STATUTS_SERVICE_INDISPONIBLE,
} from "../config/http.config.js";
import {
  LABEL_ERREUR_INATTENDUE,
  LABEL_SESSION_EXPIREE,
  MESSAGE_SERVICE_INDISPONIBLE,
} from "../constants/labels.constants.js";
import { MOTIF_SESSION_EXPIREE } from "../constants/routes.constants.js";
import {
  executerRequeteTransport,
  type MethodeHttp,
  type ResultatTransportHttp,
} from "../libs/http/fetch-transport.lib.js";
import { purgerDonneesLocales } from "../libs/storage/local-data-purge.lib.js";
import type {
  EchecHttp,
  ResultatFichierHttp,
  ResultatHttp,
} from "../types/http.types.js";
import { obtenirConfigWeb } from "./config.service.js";
import {
  enregistrerActionReessai,
  signalerEnLigne,
  signalerHorsConnexion,
  signalerServiceIndisponible,
} from "./connectivity.service.js";

/** Paramètres d'un appel JSON typé via Zod. */
export interface OptionsRequeteJson<T> {
  /** Chemin relatif API (ex. `/api/moi/profil`). */
  readonly chemin: string;
  /** Méthode HTTP. */
  readonly methode: MethodeHttp;
  /** Corps JSON facultatif à envoyer. */
  readonly corps?: unknown;
  /** Schéma Zod validant la réponse en cas de succès (`2xx`). */
  readonly schema: z.ZodType<T>;
}

/** Paramètres d'un appel de téléchargement de fichier (`Blob`). */
export interface OptionsTelechargementFichier {
  /** Chemin relatif API (ex. `/api/gpx/telechargement?...`). */
  readonly chemin: string;
  /** Méthode HTTP (`GET` par défaut). */
  readonly methode?: MethodeHttp;
  /** Nom de fichier de repli si `Content-Disposition` est absent. */
  readonly nomFichierDefaut: string;
}

/**
 * Extrait le chemin sans chaîne de requête ni ancre pour le comparer aux routes publiques.
 *
 * @param chemin - Chemin relatif éventuellement suivi de `?query`.
 * @returns Chemin nu normalisé.
 */
function extraireCheminSansQuery(chemin: string): string {
  const indexQuery = chemin.indexOf("?");
  return indexQuery >= 0 ? chemin.slice(0, indexQuery) : chemin;
}

/**
 * Extrait le champ `{ message }` d'une réponse d'erreur JSON normalisée.
 *
 * @param donnees - Corps JSON brut reçu.
 * @returns Message lisible ou `null` si absent/invalide.
 */
function extraireMessageErreur(donnees: unknown): string | null {
  const parsed = schemaCorpsErreur.safeParse(donnees);
  return parsed.success ? parsed.data.message : null;
}

/**
 * Construit l'URL complète à partir du chemin fourni et de la configuration validée.
 *
 * @param chemin - Chemin API relatif.
 * @returns URL relative prête pour `fetch`.
 */
function construireUrlApi(chemin: string): string {
  const config = obtenirConfigWeb();
  if (chemin.startsWith("/api")) {
    return `${config.apiPrefixe}${chemin.slice(4)}`;
  }
  return chemin.startsWith("/")
    ? `${config.apiPrefixe}${chemin}`
    : `${config.apiPrefixe}/${chemin}`;
}

/**
 * Traite les issues d'échec communes (réseau, délai, 502/504, 401, autres refus).
 *
 * @param chemin - Chemin API appelé.
 * @param resultat - Résultat brut du transport.
 * @param relancer - Action de relance en cas de reprise réseau.
 * @returns Issue d'échec normalisée ou `null` si le statut est `2xx`.
 */
async function traiterEchecCommun(
  chemin: string,
  resultat: ResultatTransportHttp,
  relancer: () => Promise<unknown>,
): Promise<EchecHttp | null> {
  if (resultat.type === "erreur_reseau") {
    enregistrerActionReessai(relancer);
    signalerHorsConnexion();
    return { ok: false, type: "hors_connexion" };
  }

  if (resultat.type === "delai_depasse") {
    enregistrerActionReessai(relancer);
    signalerServiceIndisponible();
    return {
      ok: false,
      type: "service_indisponible",
      statut: null,
      message: MESSAGE_SERVICE_INDISPONIBLE,
    };
  }

  if (STATUTS_SERVICE_INDISPONIBLE.includes(resultat.statut)) {
    enregistrerActionReessai(relancer);
    signalerServiceIndisponible();
    const message =
      resultat.type === "reponse_json"
        ? (extraireMessageErreur(resultat.donnees) ??
          MESSAGE_SERVICE_INDISPONIBLE)
        : MESSAGE_SERVICE_INDISPONIBLE;
    return {
      ok: false,
      type: "service_indisponible",
      statut: resultat.statut,
      message,
    };
  }

  signalerEnLigne();

  if (resultat.statut >= 200 && resultat.statut < 300) {
    return null;
  }

  const donneesErreur =
    resultat.type === "reponse_json" ? resultat.donnees : undefined;
  const messageErreur = extraireMessageErreur(donneesErreur);

  if (resultat.statut === 401) {
    const cheminNu = extraireCheminSansQuery(chemin);
    if (!ROUTES_API_SANS_PURGE_401.has(cheminNu)) {
      await purgerDonneesLocales({ motif: MOTIF_SESSION_EXPIREE });
    }
    return {
      ok: false,
      type: "session_absente",
      statut: 401,
      message: messageErreur ?? LABEL_SESSION_EXPIREE,
    };
  }

  return {
    ok: false,
    type: "refus",
    statut: resultat.statut,
    message: messageErreur ?? LABEL_ERREUR_INATTENDUE,
  };
}

/**
 * Exécute une requête JSON vers l'API et valide la réponse `2xx` avec le schéma Zod fourni.
 *
 * @param options - Options de la requête et schéma Zod attendu.
 * @returns Résultat typé `ok: true` ou échec normalisé.
 */
export async function requeteJson<T>(
  options: OptionsRequeteJson<T>,
): Promise<ResultatHttp<T>> {
  const config = obtenirConfigWeb();
  const url = construireUrlApi(options.chemin);
  const resultat = await executerRequeteTransport({
    url,
    methode: options.methode,
    corps: options.corps,
    delaiMaxMs: config.delaiMaxRequeteMs,
    formatReponse: "json",
  });

  const echec = await traiterEchecCommun(options.chemin, resultat, () =>
    requeteJson(options),
  );
  if (echec !== null) {
    return echec;
  }

  if (resultat.type !== "reponse_json") {
    return {
      ok: false,
      type: "refus",
      statut: 500,
      message: LABEL_ERREUR_INATTENDUE,
    };
  }

  const validation = options.schema.safeParse(resultat.donnees);
  if (!validation.success) {
    return {
      ok: false,
      type: "refus",
      statut: resultat.statut,
      message: LABEL_ERREUR_INATTENDUE,
    };
  }

  return {
    ok: true,
    statut: resultat.statut,
    donnees: validation.data,
  };
}

/**
 * Télécharge un fichier binaire ou XML/GPX depuis l'API sans validation JSON du `Blob`.
 *
 * @param options - Chemin API, méthode éventuelle et nom de fichier par défaut.
 * @returns Résultat typé contenant le `Blob` et le nom de fichier ou un échec normalisé.
 */
export async function telechargerFichier(
  options: OptionsTelechargementFichier,
): Promise<ResultatFichierHttp> {
  const config = obtenirConfigWeb();
  const url = construireUrlApi(options.chemin);
  const resultat = await executerRequeteTransport({
    url,
    methode: options.methode ?? "GET",
    delaiMaxMs: config.delaiMaxRequeteMs,
    formatReponse: "blob",
  });

  const echec = await traiterEchecCommun(options.chemin, resultat, () =>
    telechargerFichier(options),
  );
  if (echec !== null) {
    return echec;
  }

  if (resultat.type !== "reponse_blob") {
    return {
      ok: false,
      type: "refus",
      statut: 500,
      message: LABEL_ERREUR_INATTENDUE,
    };
  }

  return {
    ok: true,
    statut: resultat.statut,
    contenu: resultat.contenu,
    nomFichier: resultat.nomFichier ?? options.nomFichierDefaut,
  };
}
