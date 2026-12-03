/**
 * [SRV-LIB-006] Pool PostgreSQL / PostGIS : création explicite, exécution de
 * requêtes paramétrées, transactions et fermeture à l'arrêt (`SPEC-ARCH-03`,
 * `SPEC-ARCH-04`, `ADR-002`). Adapte `pg` au port `AccesBdd` sans exposer les
 * types du pilote. Aucun effet de bord à l'import.
 *
 * @packageDocumentation
 */
import { Pool, type PoolClient, type QueryResultRow } from "pg";

import type {
  AccesBdd,
  ExecuteurRequetes,
  LigneSql,
  ResultatRequete,
  TravailTransactionnel,
  ValeursSql,
} from "../../types/database.types.js";

/** Options de création du pool (chaîne reçue déjà validée par `config/`). */
export interface OptionsAccesBdd {
  /** Chaîne de connexion PostgreSQL (`postgres://…`). */
  readonly urlConnexion: string;
  /** Nombre maximal de clients du pool (défaut pilote si omis). */
  readonly tailleMax?: number;
}

/** Cible capable d'exécuter une requête paramétrée. */
type CibleRequete = {
  query: <T extends QueryResultRow>(
    texte: string,
    valeurs?: unknown[],
  ) => Promise<{ rows: T[]; rowCount: number | null }>;
};

/**
 * Adapte un client ou un pool `pg` à l'exécuteur de requêtes du port.
 *
 * @param cible - Client ou pool capable d'`query`.
 * @returns L'exécuteur figé.
 */
function adapterExecuteur(cible: CibleRequete): ExecuteurRequetes {
  const query = async <L extends LigneSql = LigneSql>(
    texte: string,
    valeurs?: ValeursSql,
  ): Promise<ResultatRequete<L>> => {
    const resultat = await cible.query<L & QueryResultRow>(
      texte,
      valeurs ? [...valeurs] : undefined,
    );
    return {
      rows: resultat.rows,
      rowCount: resultat.rowCount,
    };
  };
  return Object.freeze({ query });
}

/**
 * Crée l'accès à la base (pool `pg`) injecté par la Composition Root.
 *
 * @param options - URL de connexion et taille optionnelle du pool.
 * @returns L'accès figé (`query`, `transaction`, `fermer`).
 * @throws {Error} Si l'URL est vide.
 */
export function creerAccesBdd(options: OptionsAccesBdd): AccesBdd {
  if (options.urlConnexion.trim().length === 0) {
    throw new Error("URL de connexion PostgreSQL manquante.");
  }

  const pool = new Pool({
    connectionString: options.urlConnexion,
    ...(options.tailleMax !== undefined ? { max: options.tailleMax } : {}),
  });

  const executeur = adapterExecuteur(pool);

  const transaction = async <T>(
    travail: TravailTransactionnel<T>,
  ): Promise<T> => {
    const client: PoolClient = await pool.connect();
    try {
      await client.query("BEGIN");
      const valeur = await travail(adapterExecuteur(client));
      await client.query("COMMIT");
      return valeur;
    } catch (cause) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // La transaction est déjà annulée ou le client est hors service.
      }
      throw cause;
    } finally {
      client.release();
    }
  };

  const fermer = async (): Promise<void> => {
    await pool.end();
  };

  return Object.freeze({
    query: executeur.query,
    transaction,
    fermer,
  });
}
