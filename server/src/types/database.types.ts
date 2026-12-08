/**
 * [SRV-TYP-003] Port d'accès à la base PostgreSQL / PostGIS : exécution de
 * requêtes paramétrées, transaction, fermeture du pool (`SPEC-ARCH-04`,
 * `ADR-002`). Aucun type de `pg` n'apparaît ici : `libs/db/pg-pool.lib.ts`
 * adapte le pool à ce port.
 *
 * @packageDocumentation
 */

/** Ligne renvoyée par une requête : colonnes nommées, valeurs non validées. */
export type LigneSql = Record<string, unknown>;

/** Valeurs positionnelles d'une requête paramétrée (`$1`, `$2`, …). */
export type ValeursSql = readonly unknown[];

/** Résultat d'une requête : lignes lues et nombre de lignes touchées. */
export interface ResultatRequete<L extends LigneSql = LigneSql> {
  /** Lignes renvoyées, dans l'ordre de la requête. */
  readonly rows: readonly L[];
  /** Nombre de lignes lues ou modifiées, `null` si le pilote ne le fournit pas. */
  readonly rowCount: number | null;
}

/** Exécuteur de requêtes paramétrées (pool ou connexion de transaction). */
export interface ExecuteurRequetes {
  /** Exécute une requête SQL paramétrée ; ne concatène jamais de valeur. */
  readonly query: <L extends LigneSql = LigneSql>(
    texte: string,
    valeurs?: ValeursSql,
  ) => Promise<ResultatRequete<L>>;
}

/**
 * Travail exécuté dans une transaction : toutes ses requêtes passent par
 * l'exécuteur reçu ; une exception annule la transaction.
 */
export type TravailTransactionnel<T> = (
  executeur: ExecuteurRequetes,
) => Promise<T>;

/** Accès complet à la base : requêtes, transaction et fermeture du pool. */
export interface AccesBdd extends ExecuteurRequetes {
  /** Exécute le travail dans une transaction (validation ou annulation). */
  readonly transaction: <T>(travail: TravailTransactionnel<T>) => Promise<T>;
  /** Ferme le pool ; appelé une seule fois à l'arrêt du processus. */
  readonly fermer: () => Promise<void>;
}
