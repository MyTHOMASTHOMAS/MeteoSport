/**
 * [SRV-SVC-010] Service de relecture du compte de session (`SPEC-AUTH-08`,
 * `SPEC-AUTH-10` AC-4, `REQ-106`, `ADR-004`) : relit le compte et ses rôles
 * courants en base à chaque requête ; un compte absent rend la session
 * invalide (`null`) et l'état de session renvoie toujours un objet conforme
 * à `EtatSession` sans jamais exposer le mot de passe ni les jetons.
 *
 * @packageDocumentation
 */
import type { RoleCompte } from "@meteosport/shared/constants/role.constants.js";
import type { EtatSession } from "@meteosport/shared/types/auth.types.js";

import type { DepotComptes } from "../../types/account-repository.types.js";
import type { CompteAuthentifie } from "../../types/http.types.js";
import type { Journaliseur } from "../../types/logger.types.js";

/** Compte relu en base pour le contexte de requête et l'état de session. */
export interface CompteSessionRelu extends CompteAuthentifie {
  /** Adresse électronique normalisée du compte. */
  readonly identifiant: string;
  /** Rôles courants du compte. */
  readonly roles: readonly RoleCompte[];
}

/** Dépendances injectées du service de relecture du compte de session. */
export interface DependancesServiceCompteSession {
  /** Dépôt des comptes (lecture par identifiant). */
  readonly depotComptes: Pick<DepotComptes, "lireCompteParId">;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service de relecture du compte de session. */
export interface ServiceCompteSession {
  /**
   * Relit le compte et ses rôles courants depuis la base.
   * Renvoie `null` si l'identifiant est absent ou si le compte n'existe plus.
   *
   * @param compteId - Identifiant du compte lu dans le cookie de session.
   * @returns Le compte relu (`id`, `identifiant`, `roles`) ou `null`.
   */
  readonly relireCompte: (
    compteId: string | undefined | null,
  ) => Promise<CompteSessionRelu | null>;

  /**
   * Construit l'état de session public (`GET /api/session`) à partir d'un
   * compte éventuellement relu.
   *
   * @param compte - Compte relu ou `null` si session absente ou invalide.
   * @returns L'état de session conforme à `schemaEtatSession`.
   */
  readonly construireEtatSession: (
    compte: CompteSessionRelu | null,
  ) => EtatSession;
}

/** Etat de session anonyme figé. */
// Gel à l'exécution ; le type partagé (Zod) reste mutable.
const ETAT_SESSION_ABSENTE: EtatSession = Object.freeze({
  connecte: false,
  identifiant: null,
  roles: Object.freeze([] as EtatSession["roles"]) as EtatSession["roles"],
});

/**
 * Crée le service de relecture du compte de session.
 *
 * @param dependances - Dépôt des comptes et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceCompteSession(
  dependances: DependancesServiceCompteSession,
): ServiceCompteSession {
  const { depotComptes, journaliseur } = dependances;

  const relireCompte = async (
    compteId: string | undefined | null,
  ): Promise<CompteSessionRelu | null> => {
    if (typeof compteId !== "string" || compteId.length === 0) {
      return null;
    }

    const compte = await depotComptes.lireCompteParId(compteId);
    if (compte === null) {
      journaliseur?.info(
        { compteId },
        "Compte absent en base : session invalidée.",
      );
      return null;
    }

    return Object.freeze({
      id: compte.id,
      identifiant: compte.email,
      roles: Object.freeze([...compte.roles]),
    });
  };

  const construireEtatSession = (
    compte: CompteSessionRelu | null,
  ): EtatSession => {
    if (compte === null) {
      return ETAT_SESSION_ABSENTE;
    }
    return Object.freeze({
      connecte: true,
      identifiant: compte.identifiant,
      roles: [...compte.roles],
    });
  };

  return Object.freeze({ relireCompte, construireEtatSession });
}
