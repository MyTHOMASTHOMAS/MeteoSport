/**
 * [SRV-SVC-015] Service d'ajout et de retrait du rôle `administrateur` sur un
 * compte existant (`SPEC-ADMIN-01`, `ADR-004`) : appelé uniquement par la
 * commande en ligne de l'équipe (`SRV-CLI-004`). L'ajout et le retrait sont
 * idempotents et conservent les autres rôles du compte (notamment `pratiquant`).
 *
 * @packageDocumentation
 */
import {
  ROLE_ADMINISTRATEUR,
  type RoleCompte,
} from "@meteosport/shared/constants/role.constants.js";
import { schemaIdentifiantCompte } from "@meteosport/shared/schemas/auth.schema.js";

import type { DepotComptes } from "../../types/account-repository.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import {
  ErreurIntrouvable,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";

/** Résultat d'une attribution ou d'un retrait du rôle `administrateur`. */
export interface ResultatModificationRoleAdmin {
  /** Identifiant du compte ciblé. */
  readonly compteId: string;
  /** Adresse électronique normalisée du compte. */
  readonly identifiant: string;
  /** Rôles courants du compte après l'opération. */
  readonly roles: readonly RoleCompte[];
  /** `true` si la liste des rôles a été modifiée, `false` si déjà dans l'état cible. */
  readonly modifie: boolean;
}

/** Dépendances injectées du service de gestion du rôle administrateur. */
export interface DependancesServiceRoleAdmin {
  /** Dépôt des comptes (lecture par courriel, ajout et retrait de rôle). */
  readonly depotComptes: Pick<
    DepotComptes,
    "lireCompteParEmail" | "ajouterRole" | "retirerRole"
  >;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service de gestion du rôle administrateur. */
export interface ServiceRoleAdmin {
  /**
   * Ajoute le rôle `administrateur` à un compte existant identifié par son
   * adresse électronique. Idempotent si le rôle est déjà présent.
   *
   * @param identifiant - Adresse électronique du compte cible.
   * @returns État résultant des rôles du compte.
   * @throws {ErreurRequeteInvalide} Si l'identifiant est invalide (`400`).
   * @throws {ErreurIntrouvable} Si aucun compte ne correspond (`404`).
   */
  readonly ajouterRoleAdministrateur: (
    identifiant: string,
  ) => Promise<ResultatModificationRoleAdmin>;

  /**
   * Retire le rôle `administrateur` d'un compte existant identifié par son
   * adresse électronique. Idempotent si le rôle est déjà absent.
   *
   * @param identifiant - Adresse électronique du compte cible.
   * @returns État résultant des rôles du compte.
   * @throws {ErreurRequeteInvalide} Si l'identifiant est invalide (`400`).
   * @throws {ErreurIntrouvable} Si aucun compte ne correspond (`404`).
   */
  readonly retirerRoleAdministrateur: (
    identifiant: string,
  ) => Promise<ResultatModificationRoleAdmin>;
}

/**
 * Valide l'identifiant et lit le compte cible en base.
 *
 * @param depotComptes - Dépôt des comptes.
 * @param identifiant - Adresse électronique brute.
 * @returns Le compte trouvé en base.
 * @throws {ErreurRequeteInvalide} Si l'identifiant est invalide (`400`).
 * @throws {ErreurIntrouvable} Si le compte n'existe pas (`404`).
 */
async function chargerCompteCible(
  depotComptes: Pick<DepotComptes, "lireCompteParEmail">,
  identifiant: string,
) {
  const analyse = schemaIdentifiantCompte.safeParse(identifiant);
  if (!analyse.success) {
    const motif = analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
    throw new ErreurRequeteInvalide(motif);
  }

  const compte = await depotComptes.lireCompteParEmail(analyse.data);
  if (compte === null) {
    throw new ErreurIntrouvable(
      "Aucun compte ne correspond à cet identifiant.",
    );
  }
  return compte;
}

/**
 * Crée le service d'ajout et de retrait du rôle administrateur.
 *
 * @param dependances - Dépôt des comptes et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceRoleAdmin(
  dependances: DependancesServiceRoleAdmin,
): ServiceRoleAdmin {
  const { depotComptes, journaliseur } = dependances;

  const ajouterRoleAdministrateur = async (
    identifiant: string,
  ): Promise<ResultatModificationRoleAdmin> => {
    const compte = await chargerCompteCible(depotComptes, identifiant);
    if (compte.roles.includes(ROLE_ADMINISTRATEUR)) {
      return Object.freeze({
        compteId: compte.id,
        identifiant: compte.email,
        roles: compte.roles,
        modifie: false,
      });
    }

    await depotComptes.ajouterRole(compte.id, ROLE_ADMINISTRATEUR);
    journaliseur?.info({ compteId: compte.id }, "Rôle administrateur ajouté.");
    return Object.freeze({
      compteId: compte.id,
      identifiant: compte.email,
      roles: Object.freeze([...compte.roles, ROLE_ADMINISTRATEUR]),
      modifie: true,
    });
  };

  const retirerRoleAdministrateur = async (
    identifiant: string,
  ): Promise<ResultatModificationRoleAdmin> => {
    const compte = await chargerCompteCible(depotComptes, identifiant);
    if (!compte.roles.includes(ROLE_ADMINISTRATEUR)) {
      return Object.freeze({
        compteId: compte.id,
        identifiant: compte.email,
        roles: compte.roles,
        modifie: false,
      });
    }

    await depotComptes.retirerRole(compte.id, ROLE_ADMINISTRATEUR);
    journaliseur?.info({ compteId: compte.id }, "Rôle administrateur retiré.");
    return Object.freeze({
      compteId: compte.id,
      identifiant: compte.email,
      roles: Object.freeze(
        compte.roles.filter((role) => role !== ROLE_ADMINISTRATEUR),
      ),
      modifie: true,
    });
  };

  return Object.freeze({
    ajouterRoleAdministrateur,
    retirerRoleAdministrateur,
  });
}
