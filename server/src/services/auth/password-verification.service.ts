/**
 * [SRV-SVC-006] Point d'entrée unique de vérification du mot de passe
 * (`SPEC-AUTH-04`, `ADR-004`) : refus pendant le blocage sans toucher au
 * compteur, remise à zéro après expiration du blocage, incrément atomique
 * des échecs, pose de la fin de blocage au seuil et vérification factice pour
 * un identifiant inconnu (anti-énumération temporelle).
 *
 * @packageDocumentation
 */
import {
  deciderApresEchec,
  doitRefuserSansCompter,
  type EtatBlocageCompte,
  type ParametresBlocage,
} from "../../domain/auth/index.js";
import type { HacheurArgon2 } from "../../libs/crypto/argon2-hasher.lib.js";
import type {
  CompteStocke,
  DepotComptes,
} from "../../types/account-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { HacheurMotDePasse } from "../../types/password-hasher.types.js";
import type { ServiceParametres } from "../config/parameters.service.js";

/** Paramètres de blocage par défaut si aucun lecteur n'est injecté. */
const PARAMETRES_BLOCAGE_DEFAUT: ParametresBlocage = Object.freeze({
  seuilEchecs: 5,
  dureeBlocageMinutes: 15,
});

/** Hacheur minimal requis par la vérification de mot de passe. */
export type HacheurVerification = Pick<HacheurMotDePasse, "verifier"> &
  Pick<HacheurArgon2, "verifierFactice">;

/** Dépendances injectées du service de vérification du mot de passe. */
export interface DependancesServiceVerificationMotDePasse {
  /** Dépôt des comptes. */
  readonly depotComptes: Pick<
    DepotComptes,
    | "lireCompteParEmail"
    | "lireCompteParId"
    | "incrementerEchecsConnexion"
    | "bloquerCompte"
    | "reinitialiserEchecsConnexion"
  >;
  /** Hacheur Argon2id avec parade anti-énumération. */
  readonly hacheur: HacheurVerification;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Service de paramètres (lecture de `AUTH.seuil_echecs_connexion` et `AUTH.duree_blocage_min`). */
  readonly serviceParametres?: Pick<ServiceParametres, "lireJeuCourant">;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
}

/** Issue d'une vérification de mot de passe. */
export type ResultatVerificationMotDePasse =
  { readonly ok: true; readonly compte: CompteStocke } | { readonly ok: false };

/** API publique du service de vérification du mot de passe. */
export interface ServiceVerificationMotDePasse {
  /**
   * Vérifie l'identifiant et le mot de passe pour une connexion.
   * Un identifiant inconnu déclenche une vérification factice et aucun compteur.
   *
   * @param email - Adresse électronique saisie.
   * @param motDePasse - Mot de passe saisi en clair.
   * @returns Le compte si authentifié, sinon `{ ok: false }`.
   */
  readonly verifierParEmail: (
    email: string,
    motDePasse: string,
  ) => Promise<ResultatVerificationMotDePasse>;

  /**
   * Vérifie le mot de passe actuel d'un compte déjà authentifié en session
   * (changement de mot de passe, suppression du compte).
   *
   * @param compteId - Identifiant du compte de la session.
   * @param motDePasse - Mot de passe actuel saisi en clair.
   * @returns Le compte si vérifié, sinon `{ ok: false }`.
   */
  readonly verifierPourCompte: (
    compteId: string,
    motDePasse: string,
  ) => Promise<ResultatVerificationMotDePasse>;
}

/**
 * Crée le service unique de vérification du mot de passe.
 *
 * @param dependances - Ports et service de paramètres injectés.
 * @returns L'instance figée du service.
 */
export function creerServiceVerificationMotDePasse(
  dependances: DependancesServiceVerificationMotDePasse,
): ServiceVerificationMotDePasse {
  const { depotComptes, hacheur, horloge, serviceParametres, journaliseur } =
    dependances;

  const lireParametresBlocage = async (): Promise<ParametresBlocage> => {
    if (serviceParametres === undefined) {
      return PARAMETRES_BLOCAGE_DEFAUT;
    }
    const jeu = await serviceParametres.lireJeuCourant();
    return Object.freeze({
      seuilEchecs: jeu["AUTH.seuil_echecs_connexion"],
      dureeBlocageMinutes: jeu["AUTH.duree_blocage_min"],
    });
  };

  const verifierCompte = async (
    compte: CompteStocke,
    motDePasse: string,
    maintenant: Date,
  ): Promise<ResultatVerificationMotDePasse> => {
    const etat: EtatBlocageCompte = {
      echecsConnexion: compte.echecsConnexion,
      bloqueJusquA: compte.bloqueJusquA,
    };

    if (doitRefuserSansCompter(etat, maintenant)) {
      await hacheur.verifierFactice(motDePasse);
      journaliseur?.info(
        { compteId: compte.id },
        "Vérification refusée : compte temporairement bloqué.",
      );
      return Object.freeze({ ok: false });
    }

    if (compte.bloqueJusquA !== null) {
      await depotComptes.reinitialiserEchecsConnexion(compte.id);
    }

    const estValide = await hacheur.verifier(
      compte.empreinteMotDePasse,
      motDePasse,
    );
    if (estValide) {
      if (compte.echecsConnexion > 0 && compte.bloqueJusquA === null) {
        await depotComptes.reinitialiserEchecsConnexion(compte.id);
      }
      return Object.freeze({ ok: true, compte });
    }

    const parametres = await lireParametresBlocage();
    const nouveauCompteur = await depotComptes.incrementerEchecsConnexion(
      compte.id,
    );
    const decision = deciderApresEchec(
      { echecsConnexion: nouveauCompteur - 1, bloqueJusquA: null },
      parametres,
      maintenant,
    );
    if (decision.isBlocageDeclenche && decision.bloqueJusquA !== null) {
      await depotComptes.bloquerCompte(compte.id, decision.bloqueJusquA);
      journaliseur?.warn(
        { compteId: compte.id },
        "Compte temporairement bloqué après échecs répétés.",
      );
    }
    return Object.freeze({ ok: false });
  };

  const verifierParEmail = async (
    email: string,
    motDePasse: string,
  ): Promise<ResultatVerificationMotDePasse> => {
    const maintenant = horloge.maintenant();
    const compte = await depotComptes.lireCompteParEmail(
      email.trim().toLowerCase(),
    );
    if (compte === null) {
      await hacheur.verifierFactice(motDePasse);
      return Object.freeze({ ok: false });
    }
    return verifierCompte(compte, motDePasse, maintenant);
  };

  const verifierPourCompte = async (
    compteId: string,
    motDePasse: string,
  ): Promise<ResultatVerificationMotDePasse> => {
    const maintenant = horloge.maintenant();
    const compte = await depotComptes.lireCompteParId(compteId);
    if (compte === null) {
      await hacheur.verifierFactice(motDePasse);
      return Object.freeze({ ok: false });
    }
    return verifierCompte(compte, motDePasse, maintenant);
  };

  return Object.freeze({ verifierParEmail, verifierPourCompte });
}
