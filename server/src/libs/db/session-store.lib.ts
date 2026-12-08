/**
 * [SRV-LIB-008] Magasin de sessions `connect-pg-simple` pour
 * `express-session` (`SPEC-AUTH-02`, `ADR-004`). Sans port : monté par
 * `app.ts`. La table `session` est créée par la migration initiale ; ce
 * module ne la crée pas. Aucun effet de bord à l'import.
 *
 * @packageDocumentation
 */
import connectPgSimple from "connect-pg-simple";
import session from "express-session";

/** Options du magasin de sessions PostgreSQL. */
export interface OptionsMagasinSessions {
  /** Chaîne de connexion PostgreSQL (même base que l'application). */
  readonly urlConnexion: string;
  /**
   * Intervalle de purge des sessions expirées, en secondes ; `false` pour
   * désactiver la minuterie interne (tests / arrêt contrôlé).
   */
  readonly intervallePurgeSec?: number | false;
}

/** Magasin `express-session` avec fermeture explicite du pool sous-jacent. */
export type MagasinSessions = session.Store & {
  /**
   * Ferme le pool interne de `connect-pg-simple` (`CASE-ARCH-14`).
   * Depuis la v10, `close()` est asynchrone et n'accepte aucun rappel.
   */
  readonly close: () => Promise<void>;
};

/**
 * Crée le magasin de sessions PostgreSQL fourni à `express-session`.
 *
 * @param options - URL de connexion et réglage de purge.
 * @returns Le magasin, à passer à `express-session({ store })`.
 * @throws {Error} Si l'URL est vide.
 */
export function creerMagasinSessions(
  options: OptionsMagasinSessions,
): MagasinSessions {
  if (options.urlConnexion.trim().length === 0) {
    throw new Error("URL de connexion PostgreSQL manquante.");
  }

  const constructeurPgStore = connectPgSimple(session);
  // @types/connect-pg-simple (7.x) déclare close(): void ; la v10 renvoie une
  // promesse : le type MagasinSessions suit le comportement réel.
  const magasin = new constructeurPgStore({
    conString: options.urlConnexion,
    tableName: "session",
    createTableIfMissing: false,
    pruneSessionInterval:
      options.intervallePurgeSec === undefined
        ? 60 * 15
        : options.intervallePurgeSec,
  }) as unknown as MagasinSessions;

  return magasin;
}
