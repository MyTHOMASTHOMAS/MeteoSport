/**
 * [SRV-SVC-009] Service de changement du mot de passe en session
 * (`SPEC-AUTH-11`, `SPEC-AUTH-04`, `ADR-004`) : valide le mot de passe actuel
 * et la robustesse du nouveau, délègue la vérification au point d'entrée
 * unique `password-verification.service.ts` (compteur d'échecs et blocage
 * partagés, même message neutre d'action sensible en `403`), met à jour
 * l'empreinte Argon2id, supprime le jeton de réinitialisation éventuel et
 * conserve toutes les sessions ouvertes.
 *
 * @packageDocumentation
 */
import { creerSchemaChangementMotDePasse } from "@meteosport/shared/schemas/auth.schema.js";

import { verifierRobustesseMotDePasse } from "../../domain/auth/index.js";
import type { DepotComptes } from "../../types/account-repository.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { HacheurMotDePasse } from "../../types/password-hasher.types.js";
import {
  ErreurInterdit,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";
import type { ReponseMessage } from "./password-reset.service.js";
import type { ServiceVerificationMotDePasse } from "./password-verification.service.js";

/** Longueur minimale par défaut du mot de passe (`SPEC-AUTH-04`). */
const LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT = 8;

/**
 * Message neutre unique pour tout refus d'action sensible en session
 * (`SPEC-AUTH-11` scénario et cas limite 4, distinct de
 * `MESSAGE_CONNEXION_REFUSEE`, `CASE-AUTH-61`).
 */
export const MESSAGE_ACTION_SENSIBLE_REFUSEE =
  "Le mot de passe actuel n'a pas pu être vérifié.";

/** Message renvoyé après changement de mot de passe réussi. */
export const MESSAGE_MOT_DE_PASSE_MODIFIE = "Votre mot de passe a été modifié.";

/** Dépendances injectées du service de changement de mot de passe. */
export interface DependancesServiceChangementMotDePasse {
  /** Dépôt des comptes (mise à jour d'empreinte et suppression de jeton). */
  readonly depotComptes: Pick<
    DepotComptes,
    "modifierEmpreinteMotDePasse" | "supprimerJetonReinitialisation"
  >;
  /** Point d'entrée unique de vérification du mot de passe. */
  readonly verificationMotDePasse: Pick<
    ServiceVerificationMotDePasse,
    "verifierPourCompte"
  >;
  /** Hacheur Argon2id. */
  readonly hacheur: Pick<HacheurMotDePasse, "hacher">;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Longueur minimale du mot de passe (défaut : 8). */
  readonly longueurMinMotDePasse?: number;
}

/** API publique du service de changement de mot de passe. */
export interface ServiceChangementMotDePasse {
  /**
   * Modifie le mot de passe du compte de la session après vérification du
   * mot de passe actuel et contrôle de robustesse du nouveau.
   *
   * @param compteId - Identifiant du compte issu de la session.
   * @param demande - Corps brut contenant `motDePasseActuel` et `nouveauMotDePasse`.
   * @returns Message de confirmation.
   * @throws {ErreurRequeteInvalide} Si le format ou la robustesse est invalide (`400`).
   * @throws {ErreurInterdit} Si le mot de passe actuel est refusé ou le compte bloqué (`403`).
   */
  readonly changerMotDePasse: (
    compteId: string,
    demande: unknown,
  ) => Promise<ReponseMessage>;
}

/**
 * Crée le service de changement de mot de passe en session.
 *
 * @param dependances - Dépôt, vérification, hacheur et réglages injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceChangementMotDePasse(
  dependances: DependancesServiceChangementMotDePasse,
): ServiceChangementMotDePasse {
  const {
    depotComptes,
    verificationMotDePasse,
    hacheur,
    journaliseur,
    longueurMinMotDePasse = LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT,
  } = dependances;

  const schemaChangement = creerSchemaChangementMotDePasse({
    longueurMinimale: longueurMinMotDePasse,
  });

  const changerMotDePasse = async (
    compteId: string,
    demande: unknown,
  ): Promise<ReponseMessage> => {
    const analyse = schemaChangement.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const robustesse = verifierRobustesseMotDePasse(
      analyse.data.nouveauMotDePasse,
      longueurMinMotDePasse,
    );
    if (!robustesse.ok) {
      throw new ErreurRequeteInvalide(robustesse.motif);
    }

    const verification = await verificationMotDePasse.verifierPourCompte(
      compteId,
      analyse.data.motDePasseActuel,
    );
    if (!verification.ok) {
      journaliseur?.info(
        { compteId },
        "Changement de mot de passe refusé : vérification actuelle échouée.",
      );
      throw new ErreurInterdit(MESSAGE_ACTION_SENSIBLE_REFUSEE);
    }

    const empreinte = await hacheur.hacher(analyse.data.nouveauMotDePasse);
    await depotComptes.modifierEmpreinteMotDePasse(compteId, empreinte);
    await depotComptes.supprimerJetonReinitialisation(compteId);

    journaliseur?.info({ compteId }, "Mot de passe modifié en session.");
    return Object.freeze({ message: MESSAGE_MOT_DE_PASSE_MODIFIE });
  };

  return Object.freeze({ changerMotDePasse });
}
