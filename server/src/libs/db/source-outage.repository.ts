/**
 * @pendingAudit Sous-module du dépôt météo (SRV-LIB-013) : pannes de source
 * en cours et blocages par plafond de quota (`SPEC-METEO-01`, `P-16`, `P-18`,
 * `P-19`, `REQ-103`). Aucune règle n'est décidée ici, le dépôt lit et écrit.
 *
 * @packageDocumentation
 */
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";

/** Partie « pannes et plafonds » du port `DepotMeteo`. */
export type DepotPannesSources = Required<
  Pick<
    DepotMeteo,
    | "signalerPanne"
    | "signalerPlafondAtteint"
    | "finirPanne"
    | "estEnPanne"
    | "estPlafondAtteint"
    | "listerSourcesEnPanne"
  >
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
      // La première date de la panne est gardée jusqu'à sa fin (`P-18`).
      await accesBdd.query(
        `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
         VALUES ($1, $2, $3, $4, 'panne')
         ON CONFLICT (source, secteur_id) DO UPDATE SET
           motif = 'panne',
           depuis = CASE
             WHEN panne_source.motif = 'panne' THEN panne_source.depuis
             ELSE EXCLUDED.depuis
           END`,
        [panne.source, panne.typeDonnee, panne.secteurId, panne.depuis],
      );
    },
    signalerPlafondAtteint: async (panne) => {
      await accesBdd.query(
        `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
         VALUES ($1, $2, $3, $4, 'plafond_atteint')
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
         WHERE type_donnee = $1 AND secteur_id = $2 AND motif = 'panne' LIMIT 1`,
        [typeDonnee, secteurId],
      );
      return (r.rowCount ?? 0) > 0;
    },
    estPlafondAtteint: async (typeDonnee, secteurId) => {
      const r = await accesBdd.query(
        `SELECT 1 FROM panne_source
         WHERE type_donnee = $1 AND secteur_id = $2 AND motif = 'plafond_atteint' LIMIT 1`,
        [typeDonnee, secteurId],
      );
      return (r.rowCount ?? 0) > 0;
    },
    listerSourcesEnPanne: async (typeDonnee, secteurId) => {
      const r = await accesBdd.query<{ source: string }>(
        `SELECT source FROM panne_source
         WHERE type_donnee = $1 AND secteur_id = $2 AND motif = 'panne'
         ORDER BY source ASC`,
        [typeDonnee, secteurId],
      );
      return Object.freeze(r.rows.map((row) => row.source));
    },
  });
}
