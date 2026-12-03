/**
 * [SRV-LIB-014] Compteurs d'appels quotidiens par source (`SPEC-METEO-01`,
 * `SPEC-ARCH-11`, `ADR-005`). Persistance du quota après redémarrage ; aucune
 * décision de plafond ici.
 *
 * @packageDocumentation
 */
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";

/** Dépendances injectées du dépôt de quotas. */
export interface DependancesSourceQuotaRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie quotas du port `DepotMeteo`. */
export type DepotQuotasSources = Pick<
  DepotMeteo,
  "lireCompteurAppels" | "incrementerCompteurAppels"
>;

/**
 * Crée le dépôt des compteurs d'appels par source et par jour.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé (lectures / incrément atomique).
 */
export function creerSourceQuotaRepository(
  dependances: DependancesSourceQuotaRepository,
): DepotQuotasSources {
  const { accesBdd } = dependances;

  const lireCompteurAppels = async (
    source: string,
    jour: string,
  ): Promise<number> => {
    const r = await accesBdd.query<{ nombre: number }>(
      `SELECT nombre FROM compteur_appels
       WHERE source = $1 AND jour = $2::date`,
      [source, jour],
    );
    const ligne = r.rows[0];
    return ligne === undefined ? 0 : ligne.nombre;
  };

  const incrementerCompteurAppels = async (
    source: string,
    jour: string,
  ): Promise<number> => {
    const r = await accesBdd.query<{ nombre: number }>(
      `INSERT INTO compteur_appels (source, jour, nombre)
       VALUES ($1, $2::date, 1)
       ON CONFLICT (source, jour) DO UPDATE SET
         nombre = compteur_appels.nombre + 1
       RETURNING nombre`,
      [source, jour],
    );
    const ligne = r.rows[0];
    if (ligne === undefined) {
      throw new Error("Échec d'incrément du compteur d'appels.");
    }
    return ligne.nombre;
  };

  return Object.freeze({
    lireCompteurAppels,
    incrementerCompteurAppels,
  });
}
