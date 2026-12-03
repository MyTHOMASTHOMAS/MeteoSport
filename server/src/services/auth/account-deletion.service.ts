/**
 * [SRV-SVC-014] Service de suppression du compte en libre-service
 * (`SPEC-AUTH-10`, `SPEC-AUTH-04`, `REQ-019`, `ADR-004`) : refuse la
 * suppression pour tout compte portant le rôle `administrateur`, exige la
 * confirmation par ressaisie du mot de passe via le point d'entrée unique
 * `password-verification.service.ts` (refus pendant blocage, incrément
 * partagé des échecs, même message neutre d'action sensible en `403`), puis
 * supprime le compte, ses rôles, ses consentements, son profil, ses jetons
 * et toutes ses sessions dans une même transaction.
 *
 * @packageDocumentation
 */
import { schemaConfirmationSuppression } from "@meteosport/shared/schemas/auth.schema.js";

import { autoriserSuppressionCompte } from "../../domain/auth/index.js";
import type { DepotComptes } from "../../types/account-repository.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import {
  ErreurInterdit,
  ErreurNonAuthentifie,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";
import { MESSAGE_ACTION_SENSIBLE_REFUSEE } from "./password-change.service.js";
import type { ReponseMessage } from "./password-reset.service.js";
import type { ServiceVerificationMotDePasse } from "./password-verification.service.js";

/** Message renvoyé après suppression définitive du compte. */
export const MESSAGE_COMPTE_SUPPRIME =
  "Votre compte et vos données personnelles ont été supprimés.";

/** Dépendances injectées du service de suppression du compte. */
export interface DependancesServiceSuppressionCompte {
  /** Dépôt des comptes (lecture des rôles et suppression transactionnelle). */
  readonly depotComptes: Pick<
    DepotComptes,
    "lireCompteParId" | "supprimerCompte"
  >;
  /** Point d'entrée unique de vérification du mot de passe. */
  readonly verificationMotDePasse: Pick<
    ServiceVerificationMotDePasse,
    "verifierPourCompte"
  >;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service de suppression du compte. */
export interface ServiceSuppressionCompte {
  /**
   * Supprime définitivement le compte de la session et toutes ses données
   * personnelles après vérification des règles d'autorisation et du mot de
   * passe actuel.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @param demande - Corps brut contenant `motDePasse`.
   * @returns Message de confirmation.
   * @throws {ErreurRequeteInvalide} Si le mot de passe est absent ou vide (`400`).
   * @throws {ErreurNonAuthentifie} Si le compte n'existe plus (`401`).
   * @throws {ErreurInterdit} Si le compte porte le rôle `administrateur`, si le
   *   mot de passe est erroné ou si le compte est bloqué (`403`).
   */
  readonly supprimerCompte: (
    compteId: string,
    demande: unknown,
  ) => Promise<ReponseMessage>;
}

/**
 * Crée le service de suppression du compte en libre-service.
 *
 * @param dependances - Dépôt, vérification et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceSuppressionCompte(
  dependances: DependancesServiceSuppressionCompte,
): ServiceSuppressionCompte {
  const { depotComptes, verificationMotDePasse, journaliseur } = dependances;

  const supprimerCompte = async (
    compteId: string,
    demande: unknown,
  ): Promise<ReponseMessage> => {
    const analyse = schemaConfirmationSuppression.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const compte = await depotComptes.lireCompteParId(compteId);
    if (compte === null) {
      throw new ErreurNonAuthentifie();
    }

    const autorisation = autoriserSuppressionCompte(compte.roles);
    if (!autorisation.ok) {
      journaliseur?.info(
        { compteId },
        "Suppression refusée : compte portant le rôle administrateur.",
      );
      throw new ErreurInterdit(autorisation.motif);
    }

    const verification = await verificationMotDePasse.verifierPourCompte(
      compteId,
      analyse.data.motDePasse,
    );
    if (!verification.ok) {
      journaliseur?.info(
        { compteId },
        "Suppression refusée : vérification du mot de passe échouée.",
      );
      throw new ErreurInterdit(MESSAGE_ACTION_SENSIBLE_REFUSEE);
    }

    const estSupprime = await depotComptes.supprimerCompte(compteId);
    if (!estSupprime) {
      throw new ErreurNonAuthentifie();
    }

    journaliseur?.info(
      { compteId },
      "Compte supprimé avec ses données et sessions.",
    );
    return Object.freeze({ message: MESSAGE_COMPTE_SUPPRIME });
  };

  return Object.freeze({ supprimerCompte });
}
