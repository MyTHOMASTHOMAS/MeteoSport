/**
 * [SRV-TYP-011] Port du client d'IA locale optionnelle (`ADR-009`,
 * `SPEC-CALC-07`) : reformulation d'un texte type à partir des seuls faits
 * d'explication, avec un délai maximal. Le type des faits exclut par
 * construction les données du profil et du compte (`ADR-009` point 2,
 * `SPEC-CALC-07` AC-5) ; la fidélité du texte reformulé est contrôlée par
 * `domain/explanation/`, jamais par le client.
 *
 * @packageDocumentation
 */

/** Valeur admise dans les faits d'explication (structure JSON sans fonction). */
export type ValeurFaitExplication =
  | string
  | number
  | boolean
  | null
  | readonly ValeurFaitExplication[]
  | { readonly [cle: string]: ValeurFaitExplication };

/** Clés du profil et du compte interdites dans les faits transmis à l'IA. */
export type CleDonneePersonnelle =
  "age" | "poids" | "taille" | "vma" | "email" | "identifiant" | "compteId";

/** Faits d'explication transmis à l'IA : aucune donnée personnelle admise. */
export type FaitsExplicationTransmis = {
  readonly [cle: string]: ValeurFaitExplication;
} & { readonly [cle in CleDonneePersonnelle]?: never };

/** Demande de reformulation. */
export interface DemandeReformulation {
  /** Texte type déjà rédigé par `domain/explanation/`. */
  readonly texteType: string;
  /** Faits d'explication dont le texte est tiré. */
  readonly faits: FaitsExplicationTransmis;
  /** Délai maximal d'attente de la réponse, en millisecondes. */
  readonly delaiMaxMs: number;
}

/** Client d'IA locale (Ollama), implémenté par `libs/ai/local-ai-client.lib.ts`. */
export interface ClientIaLocale {
  /**
   * Renvoie le texte reformulé ; rejette la promesse si le délai est dépassé,
   * si le serveur répond en erreur ou si la réponse est illisible.
   */
  readonly reformuler: (demande: DemandeReformulation) => Promise<string>;
}
