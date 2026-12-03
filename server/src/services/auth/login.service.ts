/**
 * [SRV-SVC-007] Service de connexion et de déconnexion (`SPEC-AUTH-02`,
 * `SPEC-AUTH-04`, `ADR-004`) : délègue la vérification au point d'entrée
 * unique `password-verification.service.ts`, renvoie un message neutre en
 * `403` quel que soit le motif de refus (identifiant inconnu, mot de passe
 * erroné ou compte bloqué) et renvoie le compte à placer en session sans
 * toucher au cookie HTTP.
 *
 * @packageDocumentation
 */
import type { RoleCompte } from "@meteosport/shared/constants/role.constants.js";
import { schemaConnexion } from "@meteosport/shared/schemas/auth.schema.js";

import type { Journaliseur } from "../../types/logger.types.js";
import {
  ErreurInterdit,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";
import type { ServiceVerificationMotDePasse } from "./password-verification.service.js";

/**
 * Message neutre unique pour tout refus de connexion (`SPEC-AUTH-02` AC-2,
 * `SPEC-AUTH-04` AC-7, `ADR-004`).
 */
export const MESSAGE_CONNEXION_REFUSEE =
  "Identifiant ou mot de passe incorrect.";

/** Compte authentifié renvoyé au contrôleur pour ouvrir la session. */
export interface CompteConnecte {
  /** Identifiant interne du compte. */
  readonly id: string;
  /** Adresse électronique normalisée. */
  readonly identifiant: string;
  /** Rôles du compte. */
  readonly roles: readonly RoleCompte[];
}

/** Dépendances injectées du service de connexion. */
export interface DependancesServiceConnexion {
  /** Point d'entrée unique de vérification du mot de passe. */
  readonly verificationMotDePasse: Pick<
    ServiceVerificationMotDePasse,
    "verifierParEmail"
  >;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** API publique du service de connexion. */
export interface ServiceConnexion {
  /**
   * Authentifie un utilisateur par identifiant et mot de passe.
   *
   * @param demande - Corps brut de la demande de connexion.
   * @returns Le compte authentifié (`id`, `identifiant`, `roles`).
   * @throws {ErreurRequeteInvalide} Si le format de la demande est invalide (`400`).
   * @throws {ErreurInterdit} Si la connexion est refusée (`403`, message neutre).
   */
  readonly connecter: (demande: unknown) => Promise<CompteConnecte>;

  /**
   * Trace la déconnexion d'un compte (la destruction de session et l'en-tête
   * `Clear-Site-Data` relèvent du contrôleur HTTP).
   *
   * @param compteId - Identifiant du compte déconnecté, si disponible.
   */
  readonly deconnecter: (compteId?: string) => void;
}

/**
 * Crée le service de connexion et de déconnexion.
 *
 * @param dependances - Service de vérification et journaliseur injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceConnexion(
  dependances: DependancesServiceConnexion,
): ServiceConnexion {
  const { verificationMotDePasse, journaliseur } = dependances;

  const connecter = async (demande: unknown): Promise<CompteConnecte> => {
    const analyse = schemaConnexion.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const resultat = await verificationMotDePasse.verifierParEmail(
      analyse.data.identifiant,
      analyse.data.motDePasse,
    );
    if (!resultat.ok) {
      journaliseur?.info("Connexion refusée.");
      throw new ErreurInterdit(MESSAGE_CONNEXION_REFUSEE);
    }

    const { compte } = resultat;
    journaliseur?.info({ compteId: compte.id }, "Connexion réussie.");
    return Object.freeze({
      id: compte.id,
      identifiant: compte.email,
      roles: compte.roles,
    });
  };

  const deconnecter = (compteId?: string): void => {
    if (compteId !== undefined) {
      journaliseur?.info({ compteId }, "Déconnexion.");
      return;
    }
    journaliseur?.info("Déconnexion.");
  };

  return Object.freeze({ connecter, deconnecter });
}
