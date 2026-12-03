/**
 * [SRV-CLI-001] Commande CLI d'exécution des migrations de schéma PostgreSQL /
 * PostGIS (`SPEC-ARCH-11`, `ADR-002`, `ADR-011`) : valide `DATABASE_URL`,
 * résout le dossier `migrations` via `libs/env/` et délègue à
 * `libs/db/migration-runner.lib.ts`. Aucun effet de bord à l'import.
 *
 * Usage :
 *   tsx src/cli/migrate.cli.ts [up|down] [--count <n>] [--dir <dossier>]
 *
 * @packageDocumentation
 */
import { urlRequise } from "../config/env-fields.config.js";
import {
  executerMigrations,
  type SensMigration,
} from "../libs/db/migration-runner.lib.js";
import {
  lireEnvironnementBrut,
  lireRepertoireCourant,
} from "../libs/env/env-reader.lib.js";

/** Options d'exécution de la commande de migration. */
export interface OptionsCliMigration {
  /** Sens des migrations (`up` par défaut). */
  readonly sens?: SensMigration;
  /** Nombre maximal de migrations à exécuter. */
  readonly nombre?: number;
  /** Dossier des migrations (résolu automatiquement si omis). */
  readonly dossierMigrations?: string;
}

/**
 * Résout l'URL de connexion PostgreSQL depuis l'environnement brut validé.
 *
 * @returns L'URL de connexion validée.
 * @throws {Error} Si `DATABASE_URL` est absente ou invalide.
 */
function resoudreUrlBdd(): string {
  const env = lireEnvironnementBrut();
  const analyse = urlRequise("DATABASE_URL").safeParse(env.DATABASE_URL);
  if (!analyse.success) {
    throw new Error(
      analyse.error.issues[0]?.message ??
        "Variable d'environnement DATABASE_URL invalide.",
    );
  }
  return analyse.data;
}

/**
 * Résout le dossier des migrations à partir du répertoire courant.
 *
 * @param dossierExplicite - Chemin éventuel fourni en argument.
 * @returns Le chemin du dossier de migrations.
 */
function resoudreDossierMigrations(dossierExplicite?: string): string {
  if (dossierExplicite !== undefined && dossierExplicite.trim().length > 0) {
    return dossierExplicite.trim();
  }
  const cwd = lireRepertoireCourant().replaceAll("\\", "/");
  return cwd.endsWith("/server")
    ? `${cwd}/migrations`
    : `${cwd}/server/migrations`;
}

/**
 * Valide la valeur de l'option `--count`.
 *
 * @param brut - Valeur brute suivant `--count`.
 * @returns Entier strictement positif.
 * @throws {Error} Si la valeur est absente ou invalide.
 */
function lireNombrePositif(brut: string | undefined): number {
  const parsed = brut !== undefined ? Number(brut) : Number.NaN;
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error("Option --count : entier strictement positif attendu.");
  }
  return parsed;
}

/**
 * Valide la valeur de l'option `--dir`.
 *
 * @param brut - Valeur brute suivant `--dir`.
 * @returns Chemin non vide.
 * @throws {Error} Si la valeur est absente ou vide.
 */
function lireDossierObligatoire(brut: string | undefined): string {
  if (brut === undefined || brut.trim().length === 0) {
    throw new Error("Option --dir : chemin de dossier attendu.");
  }
  return brut;
}

/**
 * Analyse les arguments de la ligne de commande.
 *
 * @param args - Arguments après le nom du script.
 * @returns Options typées de migration.
 * @throws {Error} Si un argument ou une option est invalide.
 */
export function analyserArgumentsMigration(
  args: readonly string[],
): OptionsCliMigration {
  let sens: SensMigration = "up";
  let nombre: number | undefined;
  let dossierMigrations: string | undefined;

  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === "up" || arg === "down") {
      sens = arg;
      continue;
    }
    if (arg === "--count") {
      nombre = lireNombrePositif(args[i + 1]);
      i += 1;
      continue;
    }
    if (arg === "--dir") {
      dossierMigrations = lireDossierObligatoire(args[i + 1]);
      i += 1;
      continue;
    }
    throw new Error(`Argument inconnu : ${arg ?? ""}`);
  }

  return Object.freeze({ sens, nombre, dossierMigrations });
}

/**
 * Exécute les migrations SQL versionnées.
 *
 * @param options - Options de migration.
 * @returns Liste figée des migrations appliquées ou annulées.
 * @throws {Error} Si la configuration ou la migration échoue.
 */
export async function executerCliMigrations(
  options: OptionsCliMigration = {},
): Promise<readonly string[]> {
  const urlConnexion = resoudreUrlBdd();
  const dossierMigrations = resoudreDossierMigrations(
    options.dossierMigrations,
  );
  return executerMigrations({
    urlConnexion,
    dossierMigrations,
    sens: options.sens,
    nombre: options.nombre,
  });
}

/**
 * Point d'entrée CLI invoqué uniquement en exécution directe.
 */
async function main(): Promise<void> {
  const options = analyserArgumentsMigration(process.argv.slice(2));
  const appliquees = await executerCliMigrations(options);
  console.log(
    `Migrations (${options.sens ?? "up"}) terminées : ${appliquees.length} exécutée(s).`,
  );
  for (const nom of appliquees) {
    console.log(` - ${nom}`);
  }
}

const scriptCourant = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (
  scriptCourant.endsWith("cli/migrate.cli.ts") ||
  scriptCourant.endsWith("cli/migrate.cli.js")
) {
  main().catch((erreur: unknown) => {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    console.error(`Échec de la migration : ${message}`);
    process.exitCode = 1;
  });
}
