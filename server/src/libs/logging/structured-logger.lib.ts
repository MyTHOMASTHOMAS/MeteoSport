/**
 * [SRV-LIB-003] Journaliseur structuré JSON (`pino`) avec masquage des
 * champs sensibles avant écriture (`SPEC-ARCH-03`, `SPEC-AUTH-04` AC-6,
 * `REQ-114`, `ADR-004`, `ADR-012`, `CASE-AUTH-25`). Aucun `console.*` :
 * la sortie passe par le flux configurable de `pino` (stdout par défaut).
 *
 * @packageDocumentation
 */
import pino from "pino";
import type { DestinationStream, Logger } from "pino";

import type {
  ChampsJournal,
  EcritureJournal,
  Journaliseur,
  NiveauJournal,
} from "../../types/logger.types.js";
import { masquerChampsJournal } from "../../utils/log-redaction.utils.js";

/** Chemins `pino.redact` alignés sur `ADR-004` et `log-redaction.utils.ts`. */
const CHEMINS_REDACT = Object.freeze([
  "password",
  "motDePasse",
  "motDePasseActuel",
  "nouveauMotDePasse",
  "hash",
  "hache",
  "token",
  "jeton",
  "cookie",
  "set-cookie",
  "authorization",
  "secret",
  "apiKey",
  "cleApi",
  "sessionId",
  "sid",
  "empreinte",
  "empreinteMotDePasse",
  "credential",
  "*.password",
  "*.motDePasse",
  "*.token",
  "*.jeton",
  "*.secret",
  "*.authorization",
  "*.hash",
  "*.empreinte",
] as const);

/** Options de création du journaliseur structuré. */
export interface OptionsJournaliseurStructure {
  /** Niveau minimal ; `silent` désactive toute écriture. */
  readonly niveau: NiveauJournal | "silent";
  /** Destination optionnelle (tests mémoire) ; stdout sinon. */
  readonly destination?: DestinationStream;
}

/**
 * Construit une fonction d'écriture pour un niveau `pino` donné, en masquant
 * les champs sensibles avant délégation.
 *
 * @param logger - Instance `pino` cible.
 * @param niveau - Niveau d'écriture.
 * @returns La fonction d'écriture du port `Journaliseur`.
 */
function creerEcriture(logger: Logger, niveau: NiveauJournal): EcritureJournal {
  return ((champsOuMessage: string | ChampsJournal, message?: string): void => {
    if (typeof champsOuMessage === "string") {
      logger[niveau](champsOuMessage);
      return;
    }
    const masques = masquerChampsJournal(champsOuMessage);
    if (message === undefined) {
      logger[niveau](masques);
      return;
    }
    logger[niveau](masques, message);
  }) as EcritureJournal;
}

/**
 * Adapte une instance `pino` au port `Journaliseur`.
 *
 * @param logger - Logger `pino` déjà configuré.
 * @returns Le journaliseur figé.
 */
function adapterPino(logger: Logger): Journaliseur {
  return Object.freeze({
    fatal: creerEcriture(logger, "fatal"),
    error: creerEcriture(logger, "error"),
    warn: creerEcriture(logger, "warn"),
    info: creerEcriture(logger, "info"),
    debug: creerEcriture(logger, "debug"),
    trace: creerEcriture(logger, "trace"),
    child: (liaisons: ChampsJournal): Journaliseur =>
      adapterPino(logger.child(masquerChampsJournal(liaisons))),
  });
}

/**
 * Crée le journaliseur structuré de production. Aucune écriture n'a lieu au
 * chargement du module : l'instance démarre seulement à l'appel de cette
 * fabrique.
 *
 * @param options - Niveau minimal et destination optionnelle.
 * @returns Le journaliseur injecté dans services, connecteurs et middlewares.
 */
export function creerJournaliseurStructure(
  options: OptionsJournaliseurStructure,
): Journaliseur {
  const logger = pino(
    {
      level: options.niveau,
      redact: {
        paths: [...CHEMINS_REDACT],
        censor: "[MASQUÉ]",
      },
    },
    options.destination,
  );
  return adapterPino(logger as Logger);
}
