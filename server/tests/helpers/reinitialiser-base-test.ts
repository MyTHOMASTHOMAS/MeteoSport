/**
 * Remise à zéro de la base `db-test` entre deux cas (`ADR-011` point 2) :
 * schéma à jour, tables applicatives vidées, puis jeu de paramètres initial
 * et graine du test (paramètres métier, sources du catalogue) réappliqués.
 */
import {
  assurerSchema,
  commeExecuteur,
  type ExecuteurTest,
  lireGraine,
  semerBase,
  viderTables,
} from "./base-test.js";

/**
 * Réinitialise la base de test.
 *
 * @param accesBdd - Accès renvoyé par `creerDependancesTest` (ou tout exécuteur).
 * @returns Promesse résolue quand la base est prête.
 */
export async function reinitialiserBaseTest(
  accesBdd: ExecuteurTest,
): Promise<void> {
  await assurerSchema();
  await viderTables(accesBdd);
  await semerBase(commeExecuteur(accesBdd), lireGraine(accesBdd));
}
