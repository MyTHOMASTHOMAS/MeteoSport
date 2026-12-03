/**
 * [SRV-UTL-004] Erreurs applicatives typées (requête invalide, non
 * authentifié, interdit, introuvable, conflit) portant un statut HTTP et un
 * message neutre (`SPEC-ARCH-04` AC-3, `ADR-001`). Elles ne transportent
 * jamais de détail technique (requête SQL, pile, cause) ; seul le middleware
 * d'erreur décide de la réponse `{ message }`.
 *
 * @packageDocumentation
 */

/** Statuts HTTP portés par une erreur applicative. */
export type StatutErreurApplicative = 400 | 401 | 403 | 404 | 409;

/** Message par défaut d'une requête invalide. */
export const MESSAGE_REQUETE_INVALIDE = "La requête est invalide.";

/** Message par défaut d'une session absente. */
export const MESSAGE_NON_AUTHENTIFIE =
  "Connectez-vous pour accéder à cette fonction.";

/** Message par défaut d'un accès refusé. */
export const MESSAGE_INTERDIT = "Vous n'avez pas accès à cette fonction.";

/** Message par défaut d'une ressource absente. */
export const MESSAGE_INTROUVABLE = "La ressource demandée est introuvable.";

/** Message par défaut d'un conflit. */
export const MESSAGE_CONFLIT = "La demande ne peut pas être enregistrée.";

/** Erreur applicative : statut HTTP et message neutre destiné à l'utilisateur. */
export class ErreurApplicative extends Error {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurApplicative";

  /** Statut HTTP de la réponse. */
  readonly statut: StatutErreurApplicative;

  /**
   * Crée une erreur applicative.
   *
   * @param statut - Statut HTTP de la réponse.
   * @param message - Message neutre, sans détail technique.
   */
  constructor(statut: StatutErreurApplicative, message: string) {
    super(message);
    this.statut = statut;
  }
}

/** Requête refusée par validation (`400`). */
export class ErreurRequeteInvalide extends ErreurApplicative {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurRequeteInvalide";

  /**
   * Crée une erreur `400`.
   *
   * @param message - Motif lisible du refus.
   */
  constructor(message: string = MESSAGE_REQUETE_INVALIDE) {
    super(400, message);
  }
}

/** Session absente sur une route protégée (`401`). */
export class ErreurNonAuthentifie extends ErreurApplicative {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurNonAuthentifie";

  /**
   * Crée une erreur `401`.
   *
   * @param message - Message neutre.
   */
  constructor(message: string = MESSAGE_NON_AUTHENTIFIE) {
    super(401, message);
  }
}

/** Accès refusé : rôle absent ou refus métier neutre (`403`). */
export class ErreurInterdit extends ErreurApplicative {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurInterdit";

  /**
   * Crée une erreur `403`.
   *
   * @param message - Message neutre.
   */
  constructor(message: string = MESSAGE_INTERDIT) {
    super(403, message);
  }
}

/** Ressource absente (`404`). */
export class ErreurIntrouvable extends ErreurApplicative {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurIntrouvable";

  /**
   * Crée une erreur `404`.
   *
   * @param message - Message neutre.
   */
  constructor(message: string = MESSAGE_INTROUVABLE) {
    super(404, message);
  }
}

/** Conflit avec l'état enregistré (`409`). */
export class ErreurConflit extends ErreurApplicative {
  /** Nom de la classe d'erreur. */
  override readonly name: string = "ErreurConflit";

  /**
   * Crée une erreur `409`.
   *
   * @param message - Message neutre.
   */
  constructor(message: string = MESSAGE_CONFLIT) {
    super(409, message);
  }
}

/**
 * Indique si une valeur est une erreur applicative.
 *
 * @param valeur - Valeur interceptée.
 * @returns `true` si la valeur est une `ErreurApplicative`.
 */
export function isErreurApplicative(
  valeur: unknown,
): valeur is ErreurApplicative {
  return valeur instanceof ErreurApplicative;
}
