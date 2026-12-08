/**
 * [SRV-LIB-015] Forçages d'état des sentiers (`SPEC-ADMIN-02`, `R-08`,
 * `ADR-002`). Aucune décision de vigueur : lecture / écriture seule ; l'instant
 * de comparaison est fourni par le domaine.
 *
 * @packageDocumentation
 */
import type { EtatSentierSignalable } from '@meteosport/shared/constants/trail.constants.js';

import type { DepotAdministration, ForcageStocke } from '../../types/admin-repository.types.js';
import type { AccesBdd } from '../../types/database.types.js';

/** Dépendances injectées du dépôt de forçages. */
export interface DependancesTrailForcingRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie forçages du port `DepotAdministration`. */
export type DepotForcage = Pick<
  DepotAdministration,
  | 'poserForcage'
  | 'leverForcagesSentier'
  | 'listerForcagesSentier'
  | 'lireForcageActif'
  | 'listerHistoriqueForcages'
  | 'listerForcagesNonLeves'
>;

type LigneForcage = {
  id: string;
  sentier_id: string;
  etat_force: string;
  pose_le: Date;
  expire_le: Date | null;
  retire_le: Date | null;
  motif: string;
  auteur_id: string | null;
};

/**
 * Mappe une ligne SQL vers un forçage stocké.
 *
 * @param ligne - Ligne `forcage_etat`.
 * @returns Le forçage figé.
 */
function mapperForcage(ligne: LigneForcage): ForcageStocke {
  return Object.freeze({
    id: ligne.id,
    sentierId: ligne.sentier_id,
    etatForce: ligne.etat_force as EtatSentierSignalable,
    poseLe: ligne.pose_le,
    expireLe: ligne.expire_le,
    retireLe: ligne.retire_le,
    motif: ligne.motif,
    auteurId: ligne.auteur_id,
  });
}

/**
 * Crée le dépôt des forçages d'état de sentiers.
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé.
 */
export function creerTrailForcingRepository(
  dependances: DependancesTrailForcingRepository,
): DepotForcage {
  const { accesBdd } = dependances;

  const poserForcage = async (forcage: ForcageStocke): Promise<void> => {
    await accesBdd.query(
      `INSERT INTO forcage_etat (
         id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [
        forcage.id,
        forcage.sentierId,
        forcage.etatForce,
        forcage.poseLe,
        forcage.expireLe,
        forcage.retireLe,
        forcage.motif,
        forcage.auteurId,
      ],
    );
  };

  const leverForcagesSentier = async (sentierId: string, retireLe: Date): Promise<number> => {
    const r = await accesBdd.query(
      `UPDATE forcage_etat
       SET retire_le = $2
       WHERE sentier_id = $1 AND retire_le IS NULL`,
      [sentierId, retireLe],
    );
    return r.rowCount ?? 0;
  };

  const listerForcagesSentier = async (sentierId: string): Promise<readonly ForcageStocke[]> => {
    const r = await accesBdd.query<LigneForcage>(
      `SELECT id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
       FROM forcage_etat
       WHERE sentier_id = $1 AND retire_le IS NULL
       ORDER BY pose_le ASC`,
      [sentierId],
    );
    return Object.freeze(r.rows.map(mapperForcage));
  };

  const lireForcageActif = async (sentierId: string): Promise<ForcageStocke | null> => {
    const r = await accesBdd.query<LigneForcage>(
      `SELECT id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
       FROM forcage_etat
       WHERE sentier_id = $1 AND retire_le IS NULL
       ORDER BY pose_le DESC
       LIMIT 1`,
      [sentierId],
    );
    const ligne = r.rows[0];
    return ligne === undefined ? null : mapperForcage(ligne);
  };

  const listerForcagesNonLeves = async (): Promise<readonly ForcageStocke[]> => {
    const r = await accesBdd.query<LigneForcage>(
      `SELECT id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
       FROM forcage_etat
       WHERE retire_le IS NULL
       ORDER BY sentier_id ASC, pose_le ASC`,
    );
    return Object.freeze(r.rows.map(mapperForcage));
  };

  const listerHistoriqueForcages = async (sentierId: string): Promise<readonly ForcageStocke[]> => {
    const r = await accesBdd.query<LigneForcage>(
      `SELECT id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
       FROM forcage_etat
       WHERE sentier_id = $1
       ORDER BY pose_le DESC, retire_le DESC NULLS FIRST`,
      [sentierId],
    );
    return Object.freeze(r.rows.map(mapperForcage));
  };

  return Object.freeze({
    listerHistoriqueForcages,
    poserForcage,
    leverForcagesSentier,
    listerForcagesSentier,
    lireForcageActif,
    listerForcagesNonLeves,
  });
}
