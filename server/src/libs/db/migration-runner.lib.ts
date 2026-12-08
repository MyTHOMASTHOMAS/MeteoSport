/**
 * [SRV-LIB-007] Exécution des migrations de schéma versionnées via
 * `node-pg-migrate` (`SPEC-ARCH-03`, `SPEC-ARCH-04`, `ADR-002`). Réservé au
 * CLI (`cli/migrate.cli.ts`) ; aucun port dédié. Aucun effet de bord à
 * l'import.
 *
 * @packageDocumentation
 */
import path from "node:path";

import migrate from "node-pg-migrate";

/** Sens d'exécution des migrations. */
export type SensMigration = "up" | "down";

/** Options d'exécution des migrations. */
export interface OptionsMigration {
  /** Chaîne de connexion PostgreSQL. */
  readonly urlConnexion: string;
  /** Dossier des fichiers de migration (absolu ou relatif au cwd). */
  readonly dossierMigrations: string;
  /** Sens : appliquer (`up`) ou revenir en arrière (`down`). */
  readonly sens?: SensMigration;
  /** Nombre de migrations à jouer ; toutes si omis (`up`) ou 1 (`down`). */
  readonly nombre?: number;
}

/**
 * Exécute les migrations SQL versionnées du dossier indiqué.
 *
 * @param options - Connexion, dossier et sens d'exécution.
 * @returns La liste des noms de migrations appliquées ou annulées.
 * @throws {Error} Si l'URL ou le dossier est vide, ou si l'outil échoue.
 */
export async function executerMigrations(
  options: OptionsMigration,
): Promise<readonly string[]> {
  if (options.urlConnexion.trim().length === 0) {
    throw new Error("URL de connexion PostgreSQL manquante.");
  }
  if (options.dossierMigrations.trim().length === 0) {
    throw new Error("Dossier des migrations manquant.");
  }

  const sens: SensMigration = options.sens ?? "up";
  const dossier = path.resolve(options.dossierMigrations);

  const migrations = await migrate({
    databaseUrl: options.urlConnexion,
    dir: dossier,
    direction: sens,
    migrationsTable: "pgmigrations",
    count: options.nombre,
    checkOrder: true,
    singleTransaction: true,
    fake: false,
    dryRun: false,
    noLock: false,
  });

  if (!Array.isArray(migrations)) {
    return Object.freeze([]);
  }

  return Object.freeze(
    migrations.map((entree) => {
      if (typeof entree === "string") {
        return entree;
      }
      if (
        entree !== null &&
        typeof entree === "object" &&
        "name" in entree &&
        typeof (entree as { name: unknown }).name === "string"
      ) {
        return (entree as { name: string }).name;
      }
      return JSON.stringify(entree);
    }),
  );
}
