/**
 * [SRV-TYP-004] Port du dépôt des comptes (`SPEC-AUTH-01..11`, `ADR-002`,
 * `ADR-004`) : création avec date d'inscription, version et date des CGU
 * acceptées et attestation d'âge ; rôles ; compteur d'échecs (incrément
 * atomique) et fin de blocage ; profil de forme, classement des sports,
 * consentement et son historique ; jeton de réinitialisation unique par
 * compte ; suppression du compte et des sessions du compte. Aucune règle de
 * blocage ni d'âge n'est décidée ici.
 *
 * @packageDocumentation
 */
import type { RoleCompte } from "@meteosport/shared/constants/role.constants.js";
import type { Activite } from "@meteosport/shared/constants/sport.constants.js";

/** Compte lu en base, avec ses rôles (jamais renvoyé tel quel au client). */
export interface CompteStocke {
  /** Identifiant du compte. */
  readonly id: string;
  /** Adresse électronique (identifiant de connexion). */
  readonly email: string;
  /** Haché Argon2id du mot de passe. */
  readonly empreinteMotDePasse: string;
  /** Date d'inscription. */
  readonly inscritLe: Date;
  /** Version des CGU acceptées. */
  readonly cguVersion: string;
  /** Date d'acceptation des CGU. */
  readonly cguAccepteesLe: Date;
  /** Nombre d'échecs de connexion consécutifs. */
  readonly echecsConnexion: number;
  /** Fin du blocage en cours, `null` si aucun blocage. */
  readonly bloqueJusquA: Date | null;
  /** Rôles du compte, triés par code. */
  readonly roles: readonly RoleCompte[];
}

/** Consentement recueilli à l'inscription ou plus tard. */
export interface RecueilConsentement {
  /** Identifiant du consentement. */
  readonly id: string;
  /** Date de recueil. */
  readonly recueilliLe: Date;
}

/** Données d'un compte à créer, écrites en une seule transaction. */
export interface NouveauCompte {
  /** Identifiant attribué par l'application. */
  readonly id: string;
  /** Adresse électronique (unicité insensible à la casse). */
  readonly email: string;
  /** Haché Argon2id du mot de passe. */
  readonly empreinteMotDePasse: string;
  /** Attestation d'avoir au moins 15 ans (toujours vraie à la création). */
  readonly hasAttestation15Ans: true;
  /** Date d'inscription. */
  readonly inscritLe: Date;
  /** Version des CGU acceptées. */
  readonly cguVersion: string;
  /** Date d'acceptation des CGU. */
  readonly cguAccepteesLe: Date;
  /** Rôles initiaux. */
  readonly roles: readonly RoleCompte[];
  /** Sports classés du rang 1 au rang 2. */
  readonly classementSports: readonly Activite[];
  /** Consentement accordé à l'inscription, `null` sinon. */
  readonly consentement: RecueilConsentement | null;
}

/** Issue de la création d'un compte. */
export type IssueCreationCompte = "cree" | "email_deja_utilise";

/** Valeurs du profil de forme (table `profil_forme`). */
export interface ProfilFormeStocke {
  /** Âge en années, `null` si non renseigné. */
  readonly age: number | null;
  /** Poids en kg, `null` si non renseigné. */
  readonly poids: number | null;
  /** Taille en cm, `null` si non renseignée. */
  readonly taille: number | null;
  /** VMA en km/h, `null` si non renseignée. */
  readonly vma: number | null;
  /** Date de dernière modification. */
  readonly modifieLe: Date;
}

/** Entrée de l'historique des consentements d'un compte. */
export interface ConsentementStocke {
  /** Identifiant du consentement. */
  readonly id: string;
  /** Date de recueil. */
  readonly recueilliLe: Date;
  /** Date de retrait, `null` si en cours. */
  readonly retireLe: Date | null;
}

/** Jeton de réinitialisation stocké (empreinte seule). */
export interface JetonReinitialisationStocke {
  /** Identifiant du jeton. */
  readonly id: string;
  /** Compte concerné. */
  readonly compteId: string;
  /** Empreinte SHA-256 hexadécimale. */
  readonly empreinte: string;
  /** Date d'expiration. */
  readonly expireLe: Date;
}

/** Dépôt des comptes, implémenté par `libs/db/account.repository.ts` et `profile.repository.ts`. */
export interface DepotComptes {
  /** Crée le compte, ses rôles, son classement et son consentement éventuel. */
  readonly creerCompte: (compte: NouveauCompte) => Promise<IssueCreationCompte>;
  /** Lit un compte par identifiant, `null` s'il n'existe pas. */
  readonly lireCompteParId: (id: string) => Promise<CompteStocke | null>;
  /** Lit un compte par adresse (insensible à la casse), `null` s'il n'existe pas. */
  readonly lireCompteParEmail: (email: string) => Promise<CompteStocke | null>;
  /** Incrémente atomiquement le compteur d'échecs ; renvoie la nouvelle valeur. */
  readonly incrementerEchecsConnexion: (compteId: string) => Promise<number>;
  /** Pose la fin de blocage du compte. */
  readonly bloquerCompte: (compteId: string, jusqua: Date) => Promise<void>;
  /** Remet le compteur d'échecs à zéro et lève le blocage. */
  readonly reinitialiserEchecsConnexion: (compteId: string) => Promise<void>;
  /** Remplace le haché du mot de passe. */
  readonly modifierEmpreinteMotDePasse: (
    compteId: string,
    empreinte: string,
  ) => Promise<void>;
  /** Ajoute un rôle ; renvoie `false` si le compte n'existe pas. */
  readonly ajouterRole: (
    compteId: string,
    role: RoleCompte,
  ) => Promise<boolean>;
  /** Retire un rôle ; renvoie `false` si le compte n'existe pas. */
  readonly retirerRole: (
    compteId: string,
    role: RoleCompte,
  ) => Promise<boolean>;
  /** Lit le profil de forme, `null` s'il n'existe pas. */
  readonly lireProfilForme: (
    compteId: string,
  ) => Promise<ProfilFormeStocke | null>;
  /** Crée ou remplace le profil de forme. */
  readonly enregistrerProfilForme: (
    compteId: string,
    profil: ProfilFormeStocke,
  ) => Promise<void>;
  /** Lit le classement des sports, du rang 1 au rang 2. */
  readonly lireClassementSports: (
    compteId: string,
  ) => Promise<readonly Activite[]>;
  /** Remplace le classement des sports (rang = position + 1). */
  readonly enregistrerClassementSports: (
    compteId: string,
    classement: readonly Activite[],
  ) => Promise<void>;
  /** Lit l'historique des consentements, trié par date de recueil. */
  readonly lireConsentements: (
    compteId: string,
  ) => Promise<readonly ConsentementStocke[]>;
  /** Enregistre un nouveau consentement en cours. */
  readonly recueillirConsentement: (
    compteId: string,
    recueil: RecueilConsentement,
  ) => Promise<void>;
  /**
   * Clôt le consentement en cours et supprime le profil de forme dans la même
   * transaction ; renvoie `false` s'il n'y avait aucun consentement en cours.
   */
  readonly retirerConsentement: (
    compteId: string,
    retireLe: Date,
  ) => Promise<boolean>;
  /** Remplace le jeton de réinitialisation du compte (un seul par compte). */
  readonly remplacerJetonReinitialisation: (
    jeton: JetonReinitialisationStocke,
  ) => Promise<void>;
  /** Lit un jeton par empreinte, `null` s'il n'existe pas. */
  readonly lireJetonParEmpreinte: (
    empreinte: string,
  ) => Promise<JetonReinitialisationStocke | null>;
  /** Supprime le jeton de réinitialisation du compte. */
  readonly supprimerJetonReinitialisation: (compteId: string) => Promise<void>;
  /** Supprime les sessions du compte, sauf celle indiquée éventuellement. */
  readonly supprimerSessionsCompte: (
    compteId: string,
    sidConserve?: string,
  ) => Promise<void>;
  /**
   * Supprime le compte et ses données en cascade, ainsi que ses sessions, dans
   * une même transaction ; renvoie `false` si le compte n'existait pas.
   */
  readonly supprimerCompte: (compteId: string) => Promise<boolean>;
}
