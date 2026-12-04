/**
 * [SRV-LIB-010] Dépôt du profil de forme, du classement des sports et de
 * l'historique du consentement (`SPEC-AUTH-05..07`, `SPEC-AUTH-09`, `ADR-002`,
 * `ADR-004`). Aucune règle métier : lecture / écriture seule.
 *
 * @packageDocumentation
 */
import type { Activite } from "@meteosport/shared/constants/sport.constants.js";

import type {
  ConsentementStocke,
  DepotComptes,
  ProfilFormeStocke,
  RecueilConsentement,
} from "../../types/account-repository.types.js";
import type { AccesBdd } from "../../types/database.types.js";

/** Dépendances injectées du dépôt de profil. */
export interface DependancesProfileRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie « profil » du port `DepotComptes`. */
export type DepotComptesProfil = Pick<
  DepotComptes,
  | "lireProfilForme"
  | "enregistrerProfilForme"
  | "lireClassementSports"
  | "enregistrerClassementSports"
  | "lireConsentements"
  | "recueillirConsentement"
  | "retirerConsentement"
>;

/**
 * Crée le dépôt du profil, du classement et du consentement.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé (partie profil).
 */
export function creerProfileRepository(
  dependances: DependancesProfileRepository,
): DepotComptesProfil {
  const { accesBdd } = dependances;

  const lireProfilForme = async (
    compteId: string,
  ): Promise<ProfilFormeStocke | null> => {
    const resultat = await accesBdd.query<{
      age: number | null;
      poids: string | number | null;
      taille: string | number | null;
      vma: string | number | null;
      modifie_le: Date;
    }>(
      `SELECT age, poids, taille, vma, modifie_le
       FROM profil_forme WHERE compte_id = $1`,
      [compteId],
    );
    const ligne = resultat.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return Object.freeze({
      age: ligne.age,
      poids: ligne.poids === null ? null : Number(ligne.poids),
      taille: ligne.taille === null ? null : Number(ligne.taille),
      vma: ligne.vma === null ? null : Number(ligne.vma),
      modifieLe: ligne.modifie_le,
    });
  };

  const enregistrerProfilForme = async (
    compteId: string,
    profil: ProfilFormeStocke,
  ): Promise<void> => {
    await accesBdd.query(
      `INSERT INTO profil_forme (compte_id, age, poids, taille, vma, modifie_le)
       VALUES ($1, $2, $3, $4, $5, $6)
       ON CONFLICT (compte_id) DO UPDATE SET
         age = EXCLUDED.age,
         poids = EXCLUDED.poids,
         taille = EXCLUDED.taille,
         vma = EXCLUDED.vma,
         modifie_le = EXCLUDED.modifie_le`,
      [
        compteId,
        profil.age,
        profil.poids,
        profil.taille,
        profil.vma,
        profil.modifieLe,
      ],
    );
  };

  const lireClassementSports = async (
    compteId: string,
  ): Promise<readonly Activite[]> => {
    const resultat = await accesBdd.query<{ code_sport: string }>(
      `SELECT code_sport FROM classement_sport
       WHERE compte_id = $1 ORDER BY rang ASC`,
      [compteId],
    );
    return Object.freeze(resultat.rows.map((l) => l.code_sport as Activite));
  };

  const enregistrerClassementSports = async (
    compteId: string,
    classement: readonly Activite[],
  ): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      await tx.query(`DELETE FROM classement_sport WHERE compte_id = $1`, [
        compteId,
      ]);
      for (let i = 0; i < classement.length; i += 1) {
        const sport = classement[i];
        if (sport === undefined) {
          continue;
        }
        await tx.query(
          `INSERT INTO classement_sport (compte_id, code_sport, rang)
           VALUES ($1, $2, $3)`,
          [compteId, sport, i + 1],
        );
      }
    });
  };

  const lireConsentements = async (
    compteId: string,
  ): Promise<readonly ConsentementStocke[]> => {
    const resultat = await accesBdd.query<{
      id: string;
      recueilli_le: Date;
      retire_le: Date | null;
    }>(
      `SELECT id, recueilli_le, retire_le FROM consentement
       WHERE compte_id = $1 ORDER BY recueilli_le ASC`,
      [compteId],
    );
    return Object.freeze(
      resultat.rows.map((l) =>
        Object.freeze({
          id: l.id,
          recueilliLe: l.recueilli_le,
          retireLe: l.retire_le,
        }),
      ),
    );
  };

  const recueillirConsentement = async (
    compteId: string,
    recueil: RecueilConsentement,
  ): Promise<void> => {
    await accesBdd.query(
      `INSERT INTO consentement (id, compte_id, recueilli_le, retire_le)
       VALUES ($1, $2, $3, NULL)`,
      [recueil.id, compteId, recueil.recueilliLe],
    );
  };

  const retirerConsentement = async (
    compteId: string,
    retireLe: Date,
  ): Promise<boolean> => {
    return accesBdd.transaction(async (tx) => {
      const maj = await tx.query<{ id: string }>(
        `UPDATE consentement
         SET retire_le = $2
         WHERE compte_id = $1 AND retire_le IS NULL
         RETURNING id`,
        [compteId, retireLe],
      );
      if (maj.rows[0] === undefined) {
        return false;
      }
      await tx.query(`DELETE FROM profil_forme WHERE compte_id = $1`, [
        compteId,
      ]);
      return true;
    });
  };

  return Object.freeze({
    lireProfilForme,
    enregistrerProfilForme,
    lireClassementSports,
    enregistrerClassementSports,
    lireConsentements,
    recueillirConsentement,
    retirerConsentement,
  });
}
