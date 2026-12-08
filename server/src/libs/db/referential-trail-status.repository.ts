/**
 * @pendingAudit Sous-module du dépôt référentiel (`SRV-LIB-011`) : lecture
 * des états reçus d'un sentier (`etat_sentier_recu`) pour la réévaluation
 * référentielle sans dépasser la volumétrie du module principal.
 *
 * @packageDocumentation
 */
import type { AccesBdd } from "../../types/database.types.js";
import type { InformationEtatSentierStockee } from "../../types/referential-repository.types.js";

/**
 * Lit les informations d'état reçues en base pour un sentier.
 *
 * @param accesBdd - Accès BDD injecté.
 * @param sentierId - Identifiant du sentier.
 * @returns Liste des états reçus triés par source.
 */
export async function lireInformationsEtatSentierBdd(
  accesBdd: AccesBdd,
  sentierId: string,
): Promise<readonly InformationEtatSentierStockee[]> {
  const r = await accesBdd.query<{
    source: string;
    etat: string;
    maj_le: Date;
  }>(
    `SELECT source, etat, maj_le
     FROM etat_sentier_recu
     WHERE sentier_id = $1
     ORDER BY source ASC`,
    [sentierId],
  );
  return Object.freeze(
    r.rows.map((l) =>
      Object.freeze({
        source: l.source,
        etat: l.etat,
        majLe: l.maj_le,
        dateInfoEtat: l.maj_le,
      }),
    ),
  );
}
