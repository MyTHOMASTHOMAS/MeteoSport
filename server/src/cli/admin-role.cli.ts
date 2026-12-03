/**
 * [SRV-CLI-004] Commande CLI d'ajout et de retrait du rôle `administrateur`
 * sur un compte existant (`SPEC-ADMIN-01`, `ADR-004`, `CASE-ADMIN-01`,
 * `CASE-AUTH-79`). Délègue à `admin-role.service.ts`. Aucun effet de bord à
 * l'import.
 *
 * Usage :
 *   tsx src/cli/admin-role.cli.ts <ajouter|retirer> <identifiant-email>
 *
 * @packageDocumentation
 */
import { urlRequise } from "../config/env-fields.config.js";
import { creerAccountRepository } from "../libs/db/account.repository.js";
import { creerAccesBdd } from "../libs/db/pg-pool.lib.js";
import { lireEnvironnementBrut } from "../libs/env/env-reader.lib.js";
import {
  creerServiceRoleAdmin,
  type ResultatModificationRoleAdmin,
} from "../services/auth/admin-role.service.js";
import type { DepotComptes } from "../types/account-repository.types.js";
import type { AccesBdd } from "../types/database.types.js";
import type { Journaliseur } from "../types/logger.types.js";

/** Action possible sur le rôle administrateur. */
export type ActionRoleAdmin = "ajouter" | "retirer";

/** Dépendances optionnelles injectables (notamment par les tests d'intégration). */
export interface DependancesCliRoleAdmin {
  /** Dépôt des comptes déjà instancié. */
  readonly depotComptes?: Pick<
    DepotComptes,
    "lireCompteParEmail" | "ajouterRole" | "retirerRole"
  >;
  /** Accès BDD existant (ne sera pas fermé par la commande). */
  readonly accesBdd?: AccesBdd;
  /** Journaliseur optionnel. */
  readonly journaliseur?: Journaliseur;
}

/**
 * Résout l'URL de connexion PostgreSQL depuis l'environnement brut.
 *
 * @returns L'URL validée.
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
 * Exécute une opération d'ajout ou de retrait du rôle administrateur.
 *
 * @param action - Action cible (`ajouter` ou `retirer`).
 * @param identifiant - Adresse électronique du compte cible.
 * @param dependances - Dépôt ou accès BDD optionnel.
 * @returns Le résultat de la modification.
 * @throws {Error} Si l'identifiant est invalide, le compte introuvable ou la BDD inaccessible.
 */
async function executerActionRole(
  action: ActionRoleAdmin,
  identifiant: string,
  dependances: DependancesCliRoleAdmin = {},
): Promise<ResultatModificationRoleAdmin> {
  if (dependances.depotComptes !== undefined) {
    const service = creerServiceRoleAdmin({
      depotComptes: dependances.depotComptes,
      journaliseur: dependances.journaliseur,
    });
    return action === "ajouter"
      ? service.ajouterRoleAdministrateur(identifiant)
      : service.retirerRoleAdministrateur(identifiant);
  }

  const accesExterne = dependances.accesBdd;
  const accesBdd =
    accesExterne ?? creerAccesBdd({ urlConnexion: resoudreUrlBdd() });

  try {
    const depotComptes = creerAccountRepository({ accesBdd });
    const service = creerServiceRoleAdmin({
      depotComptes,
      journaliseur: dependances.journaliseur,
    });
    return action === "ajouter"
      ? await service.ajouterRoleAdministrateur(identifiant)
      : await service.retirerRoleAdministrateur(identifiant);
  } finally {
    if (accesExterne === undefined) {
      await accesBdd.fermer();
    }
  }
}

/**
 * Ajoute le rôle `administrateur` à un compte existant (idempotent).
 *
 * @param identifiant - Adresse électronique du compte cible.
 * @param dependances - Dépendances optionnelles (tests ou composition).
 * @returns État résultant des rôles du compte.
 * @throws {Error} Si l'identifiant est invalide ou le compte absent.
 */
export async function ajouterRoleAdministrateur(
  identifiant: string,
  dependances?: DependancesCliRoleAdmin,
): Promise<ResultatModificationRoleAdmin> {
  return executerActionRole("ajouter", identifiant, dependances);
}

/**
 * Retire le rôle `administrateur` d'un compte existant (idempotent).
 *
 * @param identifiant - Adresse électronique du compte cible.
 * @param dependances - Dépendances optionnelles (tests ou composition).
 * @returns État résultant des rôles du compte.
 * @throws {Error} Si l'identifiant est invalide ou le compte absent.
 */
export async function retirerRoleAdministrateur(
  identifiant: string,
  dependances?: DependancesCliRoleAdmin,
): Promise<ResultatModificationRoleAdmin> {
  return executerActionRole("retirer", identifiant, dependances);
}

/**
 * Analyse les arguments de la ligne de commande.
 *
 * @param args - Arguments après le nom du script (`<ajouter|retirer> <email>`).
 * @returns Couple action + identifiant.
 * @throws {Error} Si la syntaxe est invalide.
 */
export function analyserArgumentsRoleAdmin(args: readonly string[]): {
  readonly action: ActionRoleAdmin;
  readonly identifiant: string;
} {
  const action = args[0];
  const identifiant = args[1];
  if (action !== "ajouter" && action !== "retirer") {
    throw new Error("Usage : admin-role.cli.ts <ajouter|retirer> <email>");
  }
  if (identifiant === undefined || identifiant.trim().length === 0) {
    throw new Error("Identifiant (adresse électronique) obligatoire.");
  }
  return Object.freeze({ action, identifiant });
}

/**
 * Point d'entrée CLI invoqué uniquement en exécution directe.
 */
async function main(): Promise<void> {
  const { action, identifiant } = analyserArgumentsRoleAdmin(
    process.argv.slice(2),
  );
  const resultat =
    action === "ajouter"
      ? await ajouterRoleAdministrateur(identifiant)
      : await retirerRoleAdministrateur(identifiant);
  console.log(
    `Rôle administrateur (${action}) pour ${resultat.identifiant} : ` +
      `modifie=${String(resultat.modifie)}, roles=[${resultat.roles.join(", ")}]`,
  );
}

const scriptCourant = process.argv[1]?.replaceAll("\\", "/") ?? "";
if (
  scriptCourant.endsWith("cli/admin-role.cli.ts") ||
  scriptCourant.endsWith("cli/admin-role.cli.js")
) {
  main().catch((erreur: unknown) => {
    const message = erreur instanceof Error ? erreur.message : String(erreur);
    console.error(`Échec de la gestion du rôle administrateur : ${message}`);
    process.exitCode = 1;
  });
}
