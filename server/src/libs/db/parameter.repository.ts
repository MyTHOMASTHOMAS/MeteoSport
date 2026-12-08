/**
 * [SRV-LIB-017] Paramètres métier scalaires et historique des modifications
 * (`SPEC-ARCH-05`, `ADR-003`, point ouvert A-01). Lecture du jeu ; écriture
 * conditionnelle avec historisation. Aucune validation Zod ici.
 *
 * @packageDocumentation
 */
import type { DomaineParametre } from "@meteosport/shared/types/admin.types.js";

import type {
  DepotAdministration,
  ModificationParametreStockee,
  ParametreStocke,
} from "../../types/admin-repository.types.js";
import type { AccesBdd } from "../../types/database.types.js";

/** Dépendances injectées du dépôt de paramètres. */
export interface DependancesParameterRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie paramètres du port `DepotAdministration`. */
export type DepotParametres = Pick<
  DepotAdministration,
  | "listerParametres"
  | "amorcerParametres"
  | "modifierParametre"
  | "lireHistoriqueParametre"
> & {
  /**
   * Conditions des critères de sécurité enregistrés, pour comparer leurs
   * périodes de cumul à la conservation des pluies (`SPEC-METEO-05` AC-6).
   */
  readonly listerConditionsCriteres?: () => Promise<
    readonly Readonly<Record<string, unknown>>[]
  >;
};

/**
 * Crée le dépôt des paramètres et de leur historique (A-01).
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé.
 */
export function creerParameterRepository(
  dependances: DependancesParameterRepository,
): DepotParametres {
  const { accesBdd } = dependances;

  const listerParametres = async (): Promise<readonly ParametreStocke[]> => {
    const r = await accesBdd.query<{
      cle: string;
      domaine: string;
      valeur: unknown;
      unite: string | null;
      borne_min: string | number | null;
      borne_max: string | number | null;
      libelle: string;
    }>(
      `SELECT cle, domaine, valeur, unite, borne_min, borne_max, libelle
       FROM parametre ORDER BY cle ASC`,
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          cle: l.cle,
          domaine: l.domaine as DomaineParametre,
          valeur: l.valeur,
          unite: l.unite,
          borneMin: l.borne_min === null ? null : Number(l.borne_min),
          borneMax: l.borne_max === null ? null : Number(l.borne_max),
          libelle: l.libelle,
        }),
      ),
    );
  };

  const amorcerParametres = async (
    parametres: readonly ParametreStocke[],
  ): Promise<number> => {
    return accesBdd.transaction(async (tx) => {
      let inseres = 0;
      for (const p of parametres) {
        const r = await tx.query<{ cle: string }>(
          `INSERT INTO parametre (
             cle, domaine, valeur, unite, borne_min, borne_max, libelle
           ) VALUES ($1, $2, $3::jsonb, $4, $5, $6, $7)
           ON CONFLICT (cle) DO NOTHING
           RETURNING cle`,
          [
            p.cle,
            p.domaine,
            JSON.stringify(p.valeur),
            p.unite,
            p.borneMin,
            p.borneMax,
            p.libelle,
          ],
        );
        if (r.rows[0] !== undefined) {
          inseres += 1;
        }
      }
      return inseres;
    });
  };

  const modifierParametre = async (
    modification: ModificationParametreStockee,
  ): Promise<boolean> => {
    return accesBdd.transaction(async (tx) => {
      const maj = await tx.query<{ cle: string }>(
        `UPDATE parametre SET valeur = $2::jsonb
         WHERE cle = $1
         RETURNING cle`,
        [modification.cle, JSON.stringify(modification.nouvelleValeur)],
      );
      if (maj.rows[0] === undefined) {
        return false;
      }
      await tx.query(
        `INSERT INTO historique_parametre (
           id, cle, ancienne_valeur, nouvelle_valeur, motif, modifie_le, auteur_id
         ) VALUES ($1, $2, $3::jsonb, $4::jsonb, $5, $6, $7)`,
        [
          modification.id,
          modification.cle,
          JSON.stringify(modification.ancienneValeur),
          JSON.stringify(modification.nouvelleValeur),
          modification.motif,
          modification.modifieLe,
          modification.auteurId,
        ],
      );
      return true;
    });
  };

  const lireHistoriqueParametre = async (
    cle: string,
  ): Promise<readonly ModificationParametreStockee[]> => {
    const r = await accesBdd.query<{
      id: string;
      cle: string;
      ancienne_valeur: unknown;
      nouvelle_valeur: unknown;
      motif: string;
      modifie_le: Date;
      auteur_id: string | null;
    }>(
      `SELECT id, cle, ancienne_valeur, nouvelle_valeur, motif, modifie_le, auteur_id
       FROM historique_parametre
       WHERE cle = $1
       ORDER BY modifie_le ASC`,
      [cle],
    );
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          id: l.id,
          cle: l.cle,
          ancienneValeur: l.ancienne_valeur,
          nouvelleValeur: l.nouvelle_valeur,
          motif: l.motif,
          modifieLe: l.modifie_le,
          auteurId: l.auteur_id,
        }),
      ),
    );
  };

  const listerConditionsCriteres = async (): Promise<
    readonly Readonly<Record<string, unknown>>[]
  > => {
    const r = await accesBdd.query<{ condition: unknown }>(
      `SELECT condition FROM critere_securite`,
    );
    return Object.freeze(
      r.rows
        .map((l) => l.condition)
        .filter(
          (c): c is Record<string, unknown> =>
            typeof c === "object" && c !== null && !Array.isArray(c),
        ),
    );
  };

  return Object.freeze({
    listerParametres,
    amorcerParametres,
    modifierParametre,
    lireHistoriqueParametre,
    listerConditionsCriteres,
  });
}
