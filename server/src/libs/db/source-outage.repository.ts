/**
 * @pendingAudit Sous-module du dépôt météo (SRV-LIB-013) : pannes de source
 * en cours par élément (`SPEC-METEO-01`, `P-18`, `P-19`, `REQ-103`). Une
 * panne commence au premier échec et finit au premier essai réussi ; aucune
 * règle n'est décidée ici, le dépôt lit et écrit.
 *
 * @packageDocumentation
 */
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";

/** Partie « pannes » du port `DepotMeteo`. */
export type DepotPannesSources = Required<
  Pick<DepotMeteo, "signalerPanne" | "finirPanne" | "estEnPanne">
>;

/**
 * Crée le dépôt des pannes de source en cours.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé.
 */
export function creerSourceOutageRepository(dependances: {
  readonly accesBdd: AccesBdd;
}): DepotPannesSources {
  const { accesBdd } = dependances;
  return Object.freeze({
    signalerPanne: async (panne) => {
      // La première date de la panne est gardée jusqu'à sa fin.
      await accesBdd.query(
        `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (source, secteur_id) DO NOTHING`,
        [panne.source, panne.typeDonnee, panne.secteurId, panne.depuis],
      );
    },
    finirPanne: async (source, secteurId) => {
      await accesBdd.query(
        `DELETE FROM panne_source WHERE source = $1 AND secteur_id = $2`,
        [source, secteurId],
      );
    },
    estEnPanne: async (typeDonnee, secteurId) => {
      const r = await accesBdd.query(
        `SELECT 1 FROM panne_source
         WHERE type_donnee = $1 AND secteur_id = $2 LIMIT 1`,
        [typeDonnee, secteurId],
      );
      return (r.rowCount ?? 0) > 0;
    },
  });
}
