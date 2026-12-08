/**
 * [SRV-SVC-005] Service d'inscription (`SPEC-AUTH-01`, `ADR-004`) :
 * validation Zod et règles d'âge/robustesse, normalisation de l'identifiant,
 * hachage Argon2id, enregistrement du compte, des CGU, du classement initial,
 * du consentement éventuel et du rôle utilisateur (`'pratiquant'`).
 *
 * @packageDocumentation
 */
import {
  ROLE_UTILISATEUR,
  VERSION_CGU_EN_VIGUEUR,
  type RoleCompte,
} from "@meteosport/shared/constants/role.constants.js";
import { creerSchemaInscription } from "@meteosport/shared/schemas/auth.schema.js";

import {
  evaluerAttestationAge,
  verifierRobustesseMotDePasse,
} from "../../domain/auth/index.js";
import { genererUuidV4 } from "../../libs/crypto/uuid.lib.js";
import type {
  DepotComptes,
  NouveauCompte,
} from "../../types/account-repository.types.js";
import type { Horloge } from "../../types/clock.types.js";
import type { Journaliseur } from "../../types/logger.types.js";
import type { HacheurMotDePasse } from "../../types/password-hasher.types.js";
import {
  ErreurConflit,
  ErreurRequeteInvalide,
  MESSAGE_REQUETE_INVALIDE,
} from "../../utils/app-error.utils.js";

/** Longueur minimale par défaut du mot de passe (`SPEC-AUTH-04`). */
const LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT = 8;

/** Message neutre en cas d'identifiant déjà utilisé (`SPEC-AUTH-01` cas limite 2). */
export const MESSAGE_IDENTIFIANT_INDISPONIBLE =
  "Cet identifiant est indisponible.";

/** Compte créé renvoyé au contrôleur pour ouvrir la session. */
export interface CompteInscrit {
  /** Identifiant interne du compte. */
  readonly id: string;
  /** Adresse électronique normalisée. */
  readonly identifiant: string;
  /** Rôles initiaux du compte. */
  readonly roles: readonly RoleCompte[];
}

/** Dépendances injectées du service d'inscription. */
export interface DependancesServiceInscription {
  /** Dépôt des comptes (création transactionnelle). */
  readonly depotComptes: Pick<DepotComptes, "creerCompte">;
  /** Hacheur Argon2id. */
  readonly hacheur: Pick<HacheurMotDePasse, "hacher">;
  /** Horloge unique. */
  readonly horloge: Horloge;
  /** Journaliseur structuré optionnel. */
  readonly journaliseur?: Journaliseur;
  /** Générateur d'identifiants UUID (défaut : `genererUuidV4`). */
  readonly genererIdentifiant?: () => string;
  /** Longueur minimale du mot de passe (défaut : 8). */
  readonly longueurMinMotDePasse?: number;
}

/** API publique du service d'inscription. */
export interface ServiceInscription {
  /**
   * Valide et crée un nouveau compte utilisateur.
   *
   * @param demande - Corps brut de la demande d'inscription.
   * @returns Le compte créé (`id`, `identifiant`, `roles`).
   * @throws {ErreurRequeteInvalide} Si un champ est invalide ou manquant (`400`).
   * @throws {ErreurConflit} Si l'identifiant est déjà utilisé (`409`).
   */
  readonly inscrire: (demande: unknown) => Promise<CompteInscrit>;
}

/**
 * Crée le service d'inscription.
 *
 * @param dependances - Ports et réglages injectés.
 * @returns L'instance figée du service d'inscription.
 */
export function creerServiceInscription(
  dependances: DependancesServiceInscription,
): ServiceInscription {
  const {
    depotComptes,
    hacheur,
    horloge,
    journaliseur,
    genererIdentifiant = genererUuidV4,
    longueurMinMotDePasse = LONGUEUR_MIN_MOT_DE_PASSE_DEFAUT,
  } = dependances;

  const schemaInscription = creerSchemaInscription({
    longueurMinimale: longueurMinMotDePasse,
  });

  const inscrire = async (demande: unknown): Promise<CompteInscrit> => {
    const analyse = schemaInscription.safeParse(demande);
    if (!analyse.success) {
      const motif =
        analyse.error.issues[0]?.message ?? MESSAGE_REQUETE_INVALIDE;
      throw new ErreurRequeteInvalide(motif);
    }

    const donnees = analyse.data;
    const verifAge = evaluerAttestationAge(donnees.attestationAge);
    if (!verifAge.ok) {
      throw new ErreurRequeteInvalide(verifAge.motif);
    }

    const verifMdp = verifierRobustesseMotDePasse(
      donnees.motDePasse,
      longueurMinMotDePasse,
    );
    if (!verifMdp.ok) {
      throw new ErreurRequeteInvalide(verifMdp.motif);
    }

    const maintenant = horloge.maintenant();
    const email = donnees.identifiant.trim().toLowerCase();
    const empreinteMotDePasse = await hacheur.hacher(donnees.motDePasse);
    const compteId = genererIdentifiant();

    const nouveauCompte: NouveauCompte = Object.freeze({
      id: compteId,
      email,
      empreinteMotDePasse,
      hasAttestation15Ans: true,
      inscritLe: maintenant,
      cguVersion: VERSION_CGU_EN_VIGUEUR,
      cguAccepteesLe: maintenant,
      roles: Object.freeze([ROLE_UTILISATEUR]),
      classementSports: Object.freeze([...donnees.classementSports]),
      consentement: donnees.consentement
        ? Object.freeze({ id: genererIdentifiant(), recueilliLe: maintenant })
        : null,
    });

    const issue = await depotComptes.creerCompte(nouveauCompte);
    if (issue === "email_deja_utilise") {
      journaliseur?.info("Inscription refusée : identifiant indisponible.");
      throw new ErreurConflit(MESSAGE_IDENTIFIANT_INDISPONIBLE);
    }

    journaliseur?.info({ compteId }, "Inscription réussie.");
    return Object.freeze({
      id: compteId,
      identifiant: email,
      roles: nouveauCompte.roles,
    });
  };

  return Object.freeze({ inscrire });
}
