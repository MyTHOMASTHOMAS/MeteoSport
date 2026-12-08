/**
 * [SRV-LIB-016] Alertes administrateur et rattachements aux activités
 * (`SPEC-ADMIN-03`, `SPEC-ADMIN-04`, `ADR-002`). Aucune règle de visibilité :
 * lecture / écriture seule.
 *
 * @packageDocumentation
 */
import type {
  AlerteStockee,
  DepotAdministration,
} from "../../types/admin-repository.types.js";
import type {
  AccesBdd,
  ExecuteurRequetes,
} from "../../types/database.types.js";

/** Dépendances injectées du dépôt d'alertes. */
export interface DependancesAlertRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie alertes du port `DepotAdministration`. */
export type DepotAlertes = Pick<
  DepotAdministration,
  | "creerAlerte"
  | "modifierAlerte"
  | "retirerAlerte"
  | "lireAlerte"
  | "listerAlertes"
  | "listerAlertesActivite"
>;

/**
 * Remplace les rattachements d'une alerte.
 *
 * @param tx - Exécuteur.
 * @param alerteId - Identifiant de l'alerte.
 * @param activiteIds - Activités rattachées.
 */
async function ecrireRattachements(
  tx: ExecuteurRequetes,
  alerteId: string,
  activiteIds: readonly string[],
): Promise<void> {
  await tx.query(`DELETE FROM alerte_activite WHERE alerte_id = $1`, [
    alerteId,
  ]);
  for (const activiteId of activiteIds) {
    await tx.query(
      `INSERT INTO alerte_activite (alerte_id, activite_id) VALUES ($1, $2)`,
      [alerteId, activiteId],
    );
  }
}

/**
 * Lit les activités rattachées, triées par identifiant.
 *
 * @param executeur - Exécuteur.
 * @param alerteId - Identifiant de l'alerte.
 * @returns Identifiants d'activités.
 */
async function lireActiviteIds(
  executeur: ExecuteurRequetes,
  alerteId: string,
): Promise<readonly string[]> {
  const r = await executeur.query<{ activite_id: string }>(
    `SELECT activite_id FROM alerte_activite
     WHERE alerte_id = $1 ORDER BY activite_id ASC`,
    [alerteId],
  );
  return Object.freeze(r.rows.map((l) => l.activite_id));
}

/**
 * Assemble une alerte stockée.
 *
 * @param executeur - Exécuteur.
 * @param ligne - Ligne `alerte`.
 * @returns L'alerte figée.
 */
async function assemblerAlerte(
  executeur: ExecuteurRequetes,
  ligne: {
    id: string;
    debut: Date;
    expire_le: Date | null;
    retire_le: Date | null;
    contenu: string;
  },
): Promise<AlerteStockee> {
  return Object.freeze({
    id: ligne.id,
    debut: ligne.debut,
    expireLe: ligne.expire_le,
    retireLe: ligne.retire_le,
    contenu: ligne.contenu,
    activiteIds: await lireActiviteIds(executeur, ligne.id),
  });
}

/**
 * Crée le dépôt des alertes administrateur.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé.
 */
export function creerAlertRepository(
  dependances: DependancesAlertRepository,
): DepotAlertes {
  const { accesBdd } = dependances;

  const creerAlerte = async (alerte: AlerteStockee): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO alerte (id, debut, expire_le, retire_le, contenu)
         VALUES ($1, $2, $3, $4, $5)`,
        [
          alerte.id,
          alerte.debut,
          alerte.expireLe,
          alerte.retireLe,
          alerte.contenu,
        ],
      );
      await ecrireRattachements(tx, alerte.id, alerte.activiteIds);
    });
  };

  const modifierAlerte = async (alerte: AlerteStockee): Promise<boolean> => {
    return accesBdd.transaction(async (tx) => {
      const maj = await tx.query<{ id: string }>(
        `UPDATE alerte SET
           debut = $2,
           expire_le = $3,
           retire_le = $4,
           contenu = $5
         WHERE id = $1
         RETURNING id`,
        [
          alerte.id,
          alerte.debut,
          alerte.expireLe,
          alerte.retireLe,
          alerte.contenu,
        ],
      );
      if (maj.rows[0] === undefined) {
        return false;
      }
      await ecrireRattachements(tx, alerte.id, alerte.activiteIds);
      return true;
    });
  };

  const retirerAlerte = async (
    id: string,
    retireLe: Date,
  ): Promise<boolean> => {
    const r = await accesBdd.query<{ id: string }>(
      `UPDATE alerte SET retire_le = $2
       WHERE id = $1 AND retire_le IS NULL
       RETURNING id`,
      [id, retireLe],
    );
    return r.rows[0] !== undefined;
  };

  const lireAlerte = async (id: string): Promise<AlerteStockee | null> => {
    const r = await accesBdd.query<{
      id: string;
      debut: Date;
      expire_le: Date | null;
      retire_le: Date | null;
      contenu: string;
    }>(
      `SELECT id, debut, expire_le, retire_le, contenu FROM alerte WHERE id = $1`,
      [id],
    );
    const ligne = r.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return assemblerAlerte(accesBdd, ligne);
  };

  const listerAlertes = async (): Promise<readonly AlerteStockee[]> => {
    const r = await accesBdd.query<{
      id: string;
      debut: Date;
      expire_le: Date | null;
      retire_le: Date | null;
      contenu: string;
    }>(
      `SELECT id, debut, expire_le, retire_le, contenu
       FROM alerte ORDER BY debut ASC, id ASC`,
    );
    const alertes: AlerteStockee[] = [];
    for (const ligne of r.rows) {
      alertes.push(await assemblerAlerte(accesBdd, ligne));
    }
    return Object.freeze(alertes);
  };

  const listerAlertesActivite = async (
    activiteId: string,
  ): Promise<readonly AlerteStockee[]> => {
    const r = await accesBdd.query<{
      id: string;
      debut: Date;
      expire_le: Date | null;
      retire_le: Date | null;
      contenu: string;
    }>(
      `SELECT a.id, a.debut, a.expire_le, a.retire_le, a.contenu
       FROM alerte a
       INNER JOIN alerte_activite aa ON aa.alerte_id = a.id
       WHERE aa.activite_id = $1
       ORDER BY a.debut ASC, a.id ASC`,
      [activiteId],
    );
    const alertes: AlerteStockee[] = [];
    for (const ligne of r.rows) {
      alertes.push(await assemblerAlerte(accesBdd, ligne));
    }
    return Object.freeze(alertes);
  };

  return Object.freeze({
    creerAlerte,
    modifierAlerte,
    retirerAlerte,
    lireAlerte,
    listerAlertes,
    listerAlertesActivite,
  });
}
