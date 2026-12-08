/** @fileExemption Service d'explication IA + garde-fou déterministe (304 lignes avec TSDoc complet).
 * [SRV-SVC-026] Service de rédaction des explications en langage courant
 * (`SPEC-CALC-07`, `REQ-009`, `ADR-009`) :
 * 1. Rédaction déterministe du texte type (`domain/explanation/`).
 * 2. Reformulation optionnelle par l'IA locale (`ClientIaLocale`), bornée par
 *    un délai maximal et isolée de toute donnée personnelle ou de forçage R-08.
 * 3. Contrôle mécanique de fidélité (`controler`) et repli garanti sur le
 *    texte type sans jamais exposer les faits dans les journaux de repli.
 *
 * @packageDocumentation
 */
import {
  controler,
  rediger,
  type FaitsExplication,
} from "../../domain/explanation/index.js";
import type {
  ClientIaLocale,
  FaitsExplicationTransmis,
  ValeurFaitExplication,
} from "../../types/explanation-ai.types.js";
import type { Journaliseur } from "../../types/logger.types.js";

/** Mention discrète ajoutée aux textes reformulés par l'IA (`ADR-009`). */
const MENTION_TEXTE_AUTOMATIQUE = "texte rédigé automatiquement";

/** Délai d'attente par défaut si non précisé (ms, `ADR-009` point 8). */
const DELAI_IA_DEFAUT_MS = 4000;

/** Clés interdites dans les faits transmis à l'IA (`ADR-009` point 2). */
const CLES_INTERDITES_IA = new Set<string>([
  "age",
  "poids",
  "taille",
  "vma",
  "email",
  "identifiant",
  "compteId",
  "auteur",
  "motif",
]);

/** Dépendances et réglages du service d'explication. */
export interface DependancesServiceExplication {
  readonly clientIa?: ClientIaLocale | null;
  readonly journaliseur?: Journaliseur;
  readonly iaActive?: boolean;
  readonly delaiAttenteMs?: number;
  readonly ollamaBaseUrl?: string;
  readonly ollamaModel?: string;
  readonly nomsReferentiel?: readonly string[];
}

/** Options par appel de `expliquer`. */
export interface OptionsExplication {
  /** Surcharge éventuelle des noms du référentiel pour cet itinéraire. */
  readonly nomsReferentiel?: readonly string[];
}

/** Résultat d'explication exposé par l'API (`SHD-SCH-007`). */
export interface ResultatExplication {
  /** Texte final (reformulé et contrôlé, ou texte type déterministe). */
  readonly texte: string;
  /** `true` uniquement si le texte provient de l'IA et a passé le contrôle. */
  readonly estGenereParIA: boolean;
}

/** API publique du service d'explication. */
export interface ServiceExplication {
  /**
   * Produit l'explication à partir des seuls faits calculés.
   *
   * @param faits - Faits d'explication sans donnée personnelle ni motif R-08.
   * @param options - Options éventuelles (noms du référentiel).
   * @returns Le texte d'explication et son indicateur d'origine IA.
   */
  readonly expliquer: (
    faits: Readonly<FaitsExplication>,
    options?: OptionsExplication,
  ) => Promise<ResultatExplication>;
}

function epurerObjetPourIa(
  valeur: object,
): Record<string, ValeurFaitExplication> {
  const resultat: Record<string, ValeurFaitExplication> = {};
  for (const [cle, val] of Object.entries(valeur)) {
    if (!CLES_INTERDITES_IA.has(cle) && val !== undefined) {
      resultat[cle] = epurerValeurPourIa(val);
    }
  }
  return resultat;
}

/**
 * Filtre récursivement toute clé personnelle ou R-08 avant envoi à l'IA.
 *
 * @param valeur - Valeur issue des faits.
 * @returns Valeur JSON épurée compatible `ValeurFaitExplication`.
 */
function epurerValeurPourIa(valeur: unknown): ValeurFaitExplication {
  if (
    valeur === null ||
    typeof valeur === "string" ||
    typeof valeur === "number" ||
    typeof valeur === "boolean"
  ) {
    return valeur;
  }
  if (Array.isArray(valeur)) {
    return valeur.map((item) => epurerValeurPourIa(item));
  }
  if (typeof valeur === "object") {
    return epurerObjetPourIa(valeur);
  }
  return typeof valeur === "symbol" || typeof valeur === "bigint"
    ? valeur.toString()
    : "";
}

/**
 * Construit les faits transmis à l'IA sans aucune clé interdite.
 *
 * @param faits - Faits d'explication.
 * @returns Faits épurés conformes à `FaitsExplicationTransmis`.
 */
function preparerFaitsTransmis(
  faits: Readonly<FaitsExplication>,
): FaitsExplicationTransmis {
  const epure = epurerValeurPourIa(faits);
  if (epure !== null && typeof epure === "object" && !Array.isArray(epure)) {
    return epure as FaitsExplicationTransmis;
  }
  return {};
}

/**
 * Ajoute la mention discrète `texte rédigé automatiquement` si absente.
 *
 * @param texte - Texte reformulé validé.
 * @returns Texte portant la mention obligatoire.
 */
function ajouterMentionAutomatique(texte: string): string {
  const propre = texte.trim();
  if (propre.toLowerCase().includes(MENTION_TEXTE_AUTOMATIQUE)) {
    return propre;
  }
  return `${propre} (${MENTION_TEXTE_AUTOMATIQUE})`;
}

/**
 * Détecte si une erreur capturée correspond à un dépassement de délai.
 *
 * @param cause - Erreur capturée.
 * @returns `true` si l'appel a expiré.
 */
function estErreurTimeout(cause: unknown): boolean {
  if (!(cause instanceof Error)) {
    return false;
  }
  const msg = cause.message.toLowerCase();
  return (
    cause.name === "AbortError" ||
    cause.name === "TimeoutError" ||
    msg.includes("timeout") ||
    msg.includes("délai d'attente") ||
    msg.includes("delai d'attente")
  );
}

/**
 * Appelle le client IA en garantissant un plafond strict de durée.
 *
 * @param clientIa - Client Ollama injecté.
 * @param texteType - Texte type de référence.
 * @param faits - Faits épurés.
 * @param delaiMaxMs - Délai maximal en millisecondes.
 * @returns Texte candidat renvoyé par l'IA.
 */
async function appelerIaAvecPlafond(
  clientIa: ClientIaLocale,
  texteType: string,
  faits: FaitsExplicationTransmis,
  delaiMaxMs: number,
): Promise<string> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  const promesseTimeout = new Promise<never>((_resolve, reject) => {
    minuterie = setTimeout(() => {
      reject(new Error("timeout IA locale dépassé"));
    }, delaiMaxMs);
  });
  try {
    return await Promise.race([
      clientIa.reformuler({ texteType, faits, delaiMaxMs }),
      promesseTimeout,
    ]);
  } finally {
    if (minuterie !== undefined) {
      clearTimeout(minuterie);
    }
  }
}

/**
 * Journalise un repli technique sans jamais inclure les faits ni le texte.
 *
 * @param journaliseur - Journaliseur optionnel.
 * @param cause - Erreur technique capturée.
 */
function journaliserErreurTechnique(
  journaliseur: Journaliseur | undefined,
  cause: unknown,
): void {
  if (!journaliseur) {
    return;
  }
  if (estErreurTimeout(cause)) {
    journaliseur.warn(
      { raison: "repli_ia", cause: "timeout" },
      "Repli sur le texte type : timeout IA locale.",
    );
    return;
  }
  const messageTechnique =
    cause instanceof Error ? cause.message : "erreur_inconnue";
  journaliseur.warn(
    { raison: "repli_ia", cause: messageTechnique },
    `Repli sur le texte type : ${messageTechnique}`,
  );
}

/**
 * Crée le service d'explication (`SRV-SVC-026`).
 * Journalise une seule fois au démarrage si l'IA locale est désactivée.
 *
 * @param dependances - Client IA, journaliseur et configuration IA.
 * @returns L'API `ServiceExplication` figée.
 */
export function creerServiceExplication(
  dependances: DependancesServiceExplication = {},
): ServiceExplication {
  const iaActive =
    Boolean(dependances.iaActive) && Boolean(dependances.clientIa);
  const delaiMaxMs =
    typeof dependances.delaiAttenteMs === "number" &&
    Number.isFinite(dependances.delaiAttenteMs) &&
    dependances.delaiAttenteMs > 0
      ? dependances.delaiAttenteMs
      : DELAI_IA_DEFAUT_MS;
  const nomsReferentielDefaut = dependances.nomsReferentiel ?? [];

  if (!dependances.iaActive) {
    dependances.journaliseur?.info(
      { iaActive: false },
      "IA locale désactivée (ia_active=false) : rédaction par textes types uniquement.",
    );
  }

  return Object.freeze({
    expliquer: async (
      faits: Readonly<FaitsExplication>,
      options?: OptionsExplication,
    ): Promise<ResultatExplication> => {
      const { texte: texteType } = rediger(faits);
      if (!iaActive || !dependances.clientIa) {
        return { texte: texteType, estGenereParIA: false };
      }

      const faitsTransmis = preparerFaitsTransmis(faits);
      let candidat: string;
      try {
        candidat = await appelerIaAvecPlafond(
          dependances.clientIa,
          texteType,
          faitsTransmis,
          delaiMaxMs,
        );
      } catch (cause) {
        journaliserErreurTechnique(dependances.journaliseur, cause);
        return { texte: texteType, estGenereParIA: false };
      }

      const nomsReferentiel = options?.nomsReferentiel ?? nomsReferentielDefaut;
      const controle = controler(candidat, faits, nomsReferentiel);
      if (!controle.conforme) {
        dependances.journaliseur?.warn(
          {
            raison: "repli_ia",
            code: "fidelity_rejected",
            motif: controle.motif,
          },
          "Repli sur le texte type : fidelity_rejected.",
        );
        return { texte: texteType, estGenereParIA: false };
      }

      return {
        texte: ajouterMentionAutomatique(candidat),
        estGenereParIA: true,
      };
    },
  });
}
