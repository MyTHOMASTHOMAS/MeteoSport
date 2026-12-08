/**
 * [SRV-TYP-002] Port du journaliseur structuré : seul canal d'écriture des
 * journaux du backend (`ADR-012` règle `no-console`, `ADR-004`). Les champs
 * sont masqués (`utils/log-redaction.utils.ts`) avant toute écriture.
 *
 * @packageDocumentation
 */

/** Niveaux de journalisation reconnus, du plus grave au plus détaillé. */
export type NiveauJournal =
  "fatal" | "error" | "warn" | "info" | "debug" | "trace";

/** Champs structurés d'une entrée de journal (jamais de secret en clair). */
export type ChampsJournal = Readonly<Record<string, unknown>>;

/**
 * Écriture d'une entrée de journal à un niveau donné : message seul, ou champs
 * structurés suivis d'un message facultatif.
 */
export interface EcritureJournal {
  (message: string): void;
  (champs: ChampsJournal, message?: string): void;
}

/** Journaliseur structuré injecté dans les services, connecteurs et middlewares. */
export interface Journaliseur {
  /** Erreur fatale : le processus ne peut pas continuer. */
  readonly fatal: EcritureJournal;
  /** Erreur traitée (réponse neutre renvoyée au client). */
  readonly error: EcritureJournal;
  /** Situation anormale non bloquante (source en panne, zone absente…). */
  readonly warn: EcritureJournal;
  /** Événement d'exploitation normal. */
  readonly info: EcritureJournal;
  /** Détail utile au diagnostic. */
  readonly debug: EcritureJournal;
  /** Trace la plus détaillée. */
  readonly trace: EcritureJournal;
  /** Crée un journaliseur enfant qui ajoute les champs liés à chaque entrée. */
  readonly child: (liaisons: ChampsJournal) => Journaliseur;
}
