/**
 * [SRV-SVC-008] Service de réinitialisation du mot de passe (`SPEC-AUTH-03`,
 * `ADR-004`) : demande avec réponse identique et envoi non attendu, jeton
 * unique remplacé à chaque demande, confirmation qui met à jour l'empreinte,
 * supprime le jeton et lève le blocage éventuel.
 *
 * @packageDocumentation
 */
import {
  creerSchemaConfirmationReinitialisation,
  schemaDemandeReinitialisation,
} from "@meteosport/shared/schemas/auth.schema.js";
import { ajouterDuree } from "@meteosport/shared/utils/datetime.utils.js";

import { verifierRobustesseMotDePasse } from "../../domain/auth/index.js";
import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import type { DepotComptes } from "../../types/account-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { TransportCourriel } from "../../types/mailer.types.js";
import type { HacheurMotDePasse } from "../../types/password-hasher.types.js";
import {
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";
import type { ServiceParametres } from "../config/parameters.service.js";

/** Longueur minimale par défaut du mot de passe (`SPEC-AUTH-04`). */
const LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT = 8;

/** Durée de validité par défaut du lien de réinitialisation, en minutes. */
const DUREE_LIEN_REINIT_MIN_DEFAUT = 30;

/** Message identique renvoyé pour toute demande de réinitialisation (`SPEC-AUTH-03`). */
export const MESSAGE_DEMANDE_REINITIALISATION =
  "Si un compte correspond à cette adresse, un lien de réinitialisation vient d'être envoyé.";

/** Message renvoyé après réinitialisation réussie. */
export const MESSAGE_REINITIALISATION_EFFECTUEE =
  "Votre mot de passe a été réinitialisé.";

/** Message de refus d'un jeton inconnu, expiré ou déjà utilisé. */
export const MESSAGE_JETON_INVALIDE =
  "Lien de réinitialisation invalide ou expiré : refaites une demande.";

/** Réponse textuelle neutre. */
export interface ReponseMessage {
  /** Message destiné à l'utilisateur. */
  readonly message: string;
}

/** Dépendances injectées du service de réinitialisation. */
export interface DependancesServiceReinitialisationMotDePasse {
  /** Dépôt des comptes et jetons. */
  readonly depotComptes: Pick<
    DepotComptes,
    | "lireCompteParEmail"
    | "remplacerJetonReinitialisation"
    | "lireJetonParEmpreinte"
    | "modifierEmpreinteMotDePasse"
    | "reinitialiserEchecsConnexion"
    | "supprimerJetonReinitialisation"
  >;
  /** Hacheur Argon2id et générateur de jetons SHA-256. */
  readonly hacheur: Pick<
    HacheurMotDePasse,
    "hacher" | "genererJeton" | "empreinteJeton"
  >;
  /** Transport de courriel SMTP. */
  readonly transportCourriel: TransportCourriel;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Origine publique de l'application pour construire le lien. */
  readonly origineApplication: string;
  /** Service de paramètres (lecture de `AUTH.duree_lien_reinitialisation_min`). */
  readonly serviceParametres?: Pick<ServiceParametres, "lireJeuCourant">;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'identifiants UUID (défaut : `genererUuidV4`). */
  readonly genererIdentifiant?: () => string;
  /** Longueur minimale du mot de passe (défaut : 8). */
  readonly longueurMinMotDePasse?: number;
}

/** API publique du service de réinitialisation du mot de passe. */
export interface ServiceReinitialisationMotDePasse {
  /**
   * Traite une demande de réinitialisation : si le compte existe, remplace
   * son jeton unique et déclenche l'envoi du courriel sans bloquer la réponse.
   *
   * @param demande - Corps brut contenant `identifiant`.
   * @returns Message neutre identique que l'adresse existe ou non.
   * @throws {ErreurRequeteInvalide} Si l'identifiant est mal formé (`400`).
   */
  readonly demanderReinitialisation: (
    demande: unknown,
  ) => Promise<ReponseMessage>;

  /**
   * Confirme la réinitialisation avec un jeton valide et un nouveau mot de passe,
   * lève le blocage éventuel et invalide le jeton utilisé.
   *
   * @param demande - Corps brut contenant `jeton` et `nouveauMotDePasse`.
   * @returns Message de confirmation.
   * @throws {ErreurRequeteInvalide} Si le mot de passe est non conforme ou le jeton invalide/expiré (`400`).
   */
  readonly confirmerReinitialisation: (
    demande: unknown,
  ) => Promise<ReponseMessage>;
}

/**
 * Crée le service de réinitialisation du mot de passe.
 *
 * @param dependances - Ports, origine et paramètres injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceReinitialisationMotDePasse(
  dependances: DependancesServiceReinitialisationMotDePasse,
): ServiceReinitialisationMotDePasse {
  const {
    depotComptes,
    hacheur,
    transportCourriel,
    horloge,
    origineApplication,
    serviceParametres,
    journaliseur,
    genererIdentifiant = genererUuidV4,
    longueurMinMotDePasse = LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT,
  } = dependances;

  const baseOrigine = origineApplication.replace(/\/+$/, "");
  const schemaConfirmation = creerSchemaConfirmationReinitialisation({
    longueurMinimale: longueurMinMotDePasse,
  });

  const lireDureeLienMinutes = async (): Promise<number> => {
    if (serviceParametres === undefined) {
      return DUREE_LIEN_REINIT_MIN_DEFAUT;
    }
    const jeu = await serviceParametres.lireJeuCourant();
    return jeu["AUTH.duree_lien_reinitialisation_min"];
  };

  const demanderReinitialisation = async (
    demande: unknown,
  ): Promise<ReponseMessage> => {
    const analyse = schemaDemandeReinitialisation.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const maintenant = horloge.maintenant();
    const email = analyse.data.identifiant.trim().toLowerCase();
    const compte = await depotComptes.lireCompteParEmail(email);

    if (compte === null) {
      return Object.freeze({ message: MESSAGE_DEMANDE_REINITIALISATION });
    }

    const dureeMinutes = await lireDureeLienMinutes();
    const { jeton, empreinte } = await hacheur.genererJeton();
    const expireLe = ajouterDuree(maintenant, dureeMinutes);

    await depotComptes.remplacerJetonReinitialisation({
      id: genererIdentifiant(),
      compteId: compte.id,
      empreinte,
      expireLe,
    });

    const lien = `${baseOrigine}/reinitialisation?jeton=${encodeURIComponent(jeton)}`;
    const texte = [
      "Bonjour,",
      "",
      "Vous avez demandé la réinitialisation de votre mot de passe MeteoSport.",
      `Utilisez le lien suivant (valable ${dureeMinutes} minutes) :`,
      lien,
      "",
      "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.",
    ].join("\n");

    void transportCourriel
      .envoyer({
        destinataire: compte.email,
        objet: "Réinitialisation de votre mot de passe MeteoSport",
        texte,
      })
      .catch(() => {
        journaliseur?.error(
          { compteId: compte.id },
          "Échec de l'envoi du courriel de réinitialisation.",
        );
      });

    journaliseur?.info(
      { compteId: compte.id },
      "Jeton de réinitialisation émis.",
    );
    return Object.freeze({ message: MESSAGE_DEMANDE_REINITIALISATION });
  };

  const confirmerReinitialisation = async (
    demande: unknown,
  ): Promise<ReponseMessage> => {
    const analyse = schemaConfirmation.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const { jeton, nouveauMotDePasse } = analyse.data;
    const verifMdp = verifierRobustesseMotDePasse(
      nouveauMotDePasse,
      longueurMinMotDePasse,
    );
    if (!verifMdp.ok) {
      throw new ErreurRequeteInvalide(verifMdp.motif);
    }

    const maintenant = horloge.maintenant();
    const empreinte = hacheur.empreinteJeton(jeton);
    const jetonStocke = await depotComptes.lireJetonParEmpreinte(empreinte);

    if (
      jetonStocke === null ||
      jetonStocke.expireLe.getTime() <= maintenant.getTime()
    ) {
      throw new ErreurRequeteInvalide(MESSAGE_JETON_INVALIDE);
    }

    const nouvelHash = await hacheur.hacher(nouveauMotDePasse);
    await depotComptes.modifierEmpreinteMotDePasse(
      jetonStocke.compteId,
      nouvelHash,
    );
    await depotComptes.reinitialiserEchecsConnexion(jetonStocke.compteId);
    await depotComptes.supprimerJetonReinitialisation(jetonStocke.compteId);

    journaliseur?.info(
      { compteId: jetonStocke.compteId },
      "Mot de passe réinitialisé.",
    );
    return Object.freeze({ message: MESSAGE_REINITIALISATION_EFFECTUEE });
  };

  return Object.freeze({ demanderReinitialisation, confirmerReinitialisation });
}
