/** @fileExemption SRV-LIB-009 : port DepotComptes (compte) — méthodes atomiques et SQL session ADR-004 regroupés */
/**
 * [SRV-LIB-009] Dépôt des comptes : création, rôles, échecs, jetons et
 * suppression avec sessions (`SPEC-AUTH-01..04`, `SPEC-AUTH-10`, `ADR-002`,
 * `ADR-004`). Aucune règle de blocage ni d'âge : lecture / écriture seule.
 *
 * @packageDocumentation
 */
import type { RoleCompte } from "@meteosport/shared/constants/role.constants.js";

import type {
  CompteStocke,
  DepotComptes,
  IssueCreationCompte,
  JetonReinitialisationStocke,
  NouveauCompte,
} from "../../types/account-repository.types.js";
import type {
  AccesBdd,
  ExecuteurRequetes,
} from "../../types/database.types.js";

/** Dépendances injectées du dépôt des comptes. */
export interface DependancesAccountRepository {
  /** Accès à la base PostgreSQL. */
  readonly accesBdd: AccesBdd;
}

/** Partie « compte » du port `DepotComptes`. */
export type DepotComptesCompte = Pick<
  DepotComptes,
  | "creerCompte"
  | "lireCompteParId"
  | "lireCompteParEmail"
  | "incrementerEchecsConnexion"
  | "bloquerCompte"
  | "reinitialiserEchecsConnexion"
  | "modifierEmpreinteMotDePasse"
  | "ajouterRole"
  | "retirerRole"
  | "remplacerJetonReinitialisation"
  | "lireJetonParEmpreinte"
  | "supprimerJetonReinitialisation"
  | "supprimerSessionsCompte"
  | "supprimerCompte"
>;

type LigneCompte = {
  id: string;
  email: string;
  mot_de_passe_empreinte: string;
  inscrit_le: Date;
  cgu_version: string;
  cgu_acceptees_le: Date;
  echecs_connexion: number;
  bloque_jusqu_a: Date | null;
};

/**
 * Lit les rôles d'un compte, triés par code.
 *
 * @param executeur - Exécuteur de requêtes.
 * @param compteId - Identifiant du compte.
 * @returns Les rôles triés.
 */
async function lireRoles(
  executeur: ExecuteurRequetes,
  compteId: string,
): Promise<readonly RoleCompte[]> {
  const resultat = await executeur.query<{ code_role: string }>(
    `SELECT code_role FROM compte_role WHERE compte_id = $1 ORDER BY code_role ASC`,
    [compteId],
  );
  return Object.freeze(resultat.rows.map((l) => l.code_role as RoleCompte));
}

/**
 * Assemble un `CompteStocke` à partir d'une ligne SQL et de ses rôles.
 *
 * @param ligne - Ligne `compte`.
 * @param roles - Rôles déjà lus.
 * @returns Le compte stocké.
 */
function mapperCompte(
  ligne: LigneCompte,
  roles: readonly RoleCompte[],
): CompteStocke {
  return Object.freeze({
    id: ligne.id,
    email: ligne.email,
    empreinteMotDePasse: ligne.mot_de_passe_empreinte,
    inscritLe: ligne.inscrit_le,
    cguVersion: ligne.cgu_version,
    cguAccepteesLe: ligne.cgu_acceptees_le,
    echecsConnexion: ligne.echecs_connexion,
    bloqueJusquA: ligne.bloque_jusqu_a,
    roles,
  });
}

/**
 * Supprime les sessions d'un compte dans l'exécuteur courant (table
 * `session`, contenu JSON `compteId`, `ADR-004`).
 *
 * @param executeur - Exécuteur (pool ou transaction).
 * @param compteId - Identifiant du compte.
 * @param sidConserve - Identifiant de session à conserver, si fourni.
 */
async function supprimerSessionsSur(
  executeur: ExecuteurRequetes,
  compteId: string,
  sidConserve?: string,
): Promise<void> {
  if (sidConserve !== undefined) {
    await executeur.query(
      `DELETE FROM session
       WHERE sid <> $2
         AND (
           sess->>'compteId' = $1
           OR sess->>'compte_id' = $1
         )`,
      [compteId, sidConserve],
    );
    return;
  }
  await executeur.query(
    `DELETE FROM session
     WHERE sess->>'compteId' = $1
        OR sess->>'compte_id' = $1`,
    [compteId],
  );
}

/**
 * Crée le dépôt des comptes (hors profil / consentement / classement).
 *
 * @param dependances - Accès BDD injecté.
 * @returns Le dépôt figé (partie compte).
 */
export function creerAccountRepository(
  dependances: DependancesAccountRepository,
): DepotComptesCompte {
  const { accesBdd } = dependances;

  const creerCompte = async (
    compte: NouveauCompte,
  ): Promise<IssueCreationCompte> => {
    try {
      await accesBdd.transaction(async (tx) => {
        await tx.query(
          `INSERT INTO compte (
             id, email, mot_de_passe_empreinte, attestation_15_ans,
             inscrit_le, cgu_version, cgu_acceptees_le, echecs_connexion
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, 0)`,
          [
            compte.id,
            compte.email,
            compte.empreinteMotDePasse,
            compte.hasAttestation15Ans,
            compte.inscritLe,
            compte.cguVersion,
            compte.cguAccepteesLe,
          ],
        );
        for (const role of compte.roles) {
          await tx.query(
            `INSERT INTO compte_role (compte_id, code_role) VALUES ($1, $2)`,
            [compte.id, role],
          );
        }
        for (let i = 0; i < compte.classementSports.length; i += 1) {
          const sport = compte.classementSports[i];
          if (sport === undefined) {
            continue;
          }
          await tx.query(
            `INSERT INTO classement_sport (compte_id, code_sport, rang)
             VALUES ($1, $2, $3)`,
            [compte.id, sport, i + 1],
          );
        }
        if (compte.consentement !== null) {
          await tx.query(
            `INSERT INTO consentement (id, compte_id, recueilli_le, retire_le)
             VALUES ($1, $2, $3, NULL)`,
            [
              compte.consentement.id,
              compte.id,
              compte.consentement.recueilliLe,
            ],
          );
        }
      });
      return "cree";
    } catch (cause) {
      const code =
        cause !== null &&
        typeof cause === "object" &&
        "code" in cause &&
        typeof (cause as { code: unknown }).code === "string"
          ? (cause as { code: string }).code
          : "";
      if (code === "23505") {
        return "email_deja_utilise";
      }
      throw cause;
    }
  };

  const lireCompteParId = async (id: string): Promise<CompteStocke | null> => {
    const resultat = await accesBdd.query<LigneCompte>(
      `SELECT id, email, mot_de_passe_empreinte, inscrit_le, cgu_version,
              cgu_acceptees_le, echecs_connexion, bloque_jusqu_a
       FROM compte WHERE id = $1`,
      [id],
    );
    const ligne = resultat.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return mapperCompte(ligne, await lireRoles(accesBdd, id));
  };

  const lireCompteParEmail = async (
    email: string,
  ): Promise<CompteStocke | null> => {
    const resultat = await accesBdd.query<LigneCompte>(
      `SELECT id, email, mot_de_passe_empreinte, inscrit_le, cgu_version,
              cgu_acceptees_le, echecs_connexion, bloque_jusqu_a
       FROM compte WHERE lower(email) = lower($1)`,
      [email],
    );
    const ligne = resultat.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return mapperCompte(ligne, await lireRoles(accesBdd, ligne.id));
  };

  const incrementerEchecsConnexion = async (
    compteId: string,
  ): Promise<number> => {
    const resultat = await accesBdd.query<{ echecs_connexion: number }>(
      `UPDATE compte
       SET echecs_connexion = echecs_connexion + 1
       WHERE id = $1
       RETURNING echecs_connexion`,
      [compteId],
    );
    const ligne = resultat.rows[0];
    if (ligne === undefined) {
      throw new Error("Compte introuvable pour incrémenter les échecs.");
    }
    return ligne.echecs_connexion;
  };

  const bloquerCompte = async (
    compteId: string,
    jusqua: Date,
  ): Promise<void> => {
    await accesBdd.query(
      `UPDATE compte SET bloque_jusqu_a = $2 WHERE id = $1`,
      [compteId, jusqua],
    );
  };

  const reinitialiserEchecsConnexion = async (
    compteId: string,
  ): Promise<void> => {
    await accesBdd.query(
      `UPDATE compte
       SET echecs_connexion = 0, bloque_jusqu_a = NULL
       WHERE id = $1`,
      [compteId],
    );
  };

  const modifierEmpreinteMotDePasse = async (
    compteId: string,
    empreinte: string,
  ): Promise<void> => {
    await accesBdd.query(
      `UPDATE compte SET mot_de_passe_empreinte = $2 WHERE id = $1`,
      [compteId, empreinte],
    );
  };

  const ajouterRole = async (
    compteId: string,
    role: RoleCompte,
  ): Promise<boolean> => {
    const existe = await accesBdd.query<{ id: string }>(
      `SELECT id FROM compte WHERE id = $1`,
      [compteId],
    );
    if (existe.rows[0] === undefined) {
      return false;
    }
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [compteId, role],
    );
    return true;
  };

  const retirerRole = async (
    compteId: string,
    role: RoleCompte,
  ): Promise<boolean> => {
    const existe = await accesBdd.query<{ id: string }>(
      `SELECT id FROM compte WHERE id = $1`,
      [compteId],
    );
    if (existe.rows[0] === undefined) {
      return false;
    }
    await accesBdd.query(
      `DELETE FROM compte_role WHERE compte_id = $1 AND code_role = $2`,
      [compteId, role],
    );
    return true;
  };

  const remplacerJetonReinitialisation = async (
    jeton: JetonReinitialisationStocke,
  ): Promise<void> => {
    await accesBdd.transaction(async (tx) => {
      await tx.query(
        `DELETE FROM jeton_reinitialisation WHERE compte_id = $1`,
        [jeton.compteId],
      );
      await tx.query(
        `INSERT INTO jeton_reinitialisation (id, compte_id, empreinte, expire_le)
         VALUES ($1, $2, $3, $4)`,
        [jeton.id, jeton.compteId, jeton.empreinte, jeton.expireLe],
      );
    });
  };

  const lireJetonParEmpreinte = async (
    empreinte: string,
  ): Promise<JetonReinitialisationStocke | null> => {
    const resultat = await accesBdd.query<{
      id: string;
      compte_id: string;
      empreinte: string;
      expire_le: Date;
    }>(
      `SELECT id, compte_id, empreinte, expire_le
       FROM jeton_reinitialisation WHERE empreinte = $1`,
      [empreinte],
    );
    const ligne = resultat.rows[0];
    if (ligne === undefined) {
      return null;
    }
    return Object.freeze({
      id: ligne.id,
      compteId: ligne.compte_id,
      empreinte: ligne.empreinte,
      expireLe: ligne.expire_le,
    });
  };

  const supprimerJetonReinitialisation = async (
    compteId: string,
  ): Promise<void> => {
    await accesBdd.query(
      `DELETE FROM jeton_reinitialisation WHERE compte_id = $1`,
      [compteId],
    );
  };

  const supprimerSessionsCompte = async (
    compteId: string,
    sidConserve?: string,
  ): Promise<void> => {
    await supprimerSessionsSur(accesBdd, compteId, sidConserve);
  };

  const supprimerCompte = async (compteId: string): Promise<boolean> => {
    return accesBdd.transaction(async (tx) => {
      const existe = await tx.query<{ id: string }>(
        `SELECT id FROM compte WHERE id = $1`,
        [compteId],
      );
      if (existe.rows[0] === undefined) {
        return false;
      }
      await supprimerSessionsSur(tx, compteId);
      await tx.query(`DELETE FROM compte WHERE id = $1`, [compteId]);
      return true;
    });
  };

  return Object.freeze({
    creerCompte,
    lireCompteParId,
    lireCompteParEmail,
    incrementerEchecsConnexion,
    bloquerCompte,
    reinitialiserEchecsConnexion,
    modifierEmpreinteMotDePasse,
    ajouterRole,
    retirerRole,
    remplacerJetonReinitialisation,
    lireJetonParEmpreinte,
    supprimerJetonReinitialisation,
    supprimerSessionsCompte,
    supprimerCompte,
  });
}
