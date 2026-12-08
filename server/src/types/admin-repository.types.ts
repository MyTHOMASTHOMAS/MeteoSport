/**
 * [SRV-TYP-007] Port du dépôt d'administration (`SPEC-ADMIN-02`,
 * `SPEC-ADMIN-03`, `ADR-002`, `ADR-003`) : forçages d'état avec auteur, date
 * et motif ; alertes et leurs rattachements à des activités ; paramètres
 * métier et historique de leurs modifications (partie écriture conditionnelle,
 * revue A-01). Le forçage en vigueur et la visibilité des alertes sont décidés
 * dans `domain/admin/`, jamais ici.
 *
 * @packageDocumentation
 */
import type { EtatSentierSignalable } from '@meteosport/shared/constants/trail.constants.js';
import type { DomaineParametre } from '@meteosport/shared/types/admin.types.js';

/** Forçage d'état d'un sentier (table `forcage_etat`, `R-08`). */
export interface ForcageStocke {
  /** Identifiant du forçage. */
  readonly id: string;
  /** Sentier forcé. */
  readonly sentierId: string;
  /** État imposé. */
  readonly etatForce: EtatSentierSignalable;
  /** Date de pose. */
  readonly poseLe: Date;
  /** Échéance, `null` pour un forçage permanent. */
  readonly expireLe: Date | null;
  /** Date de levée, `null` tant qu'il n'est pas levé. */
  readonly retireLe: Date | null;
  /** Motif saisi par l'administrateur. */
  readonly motif: string;
  /** Auteur, `null` si son compte a été supprimé. */
  readonly auteurId: string | null;
}

/** Alerte administrateur rattachée à des activités (tables `alerte`, `alerte_activite`). */
export interface AlerteStockee {
  /** Identifiant de l'alerte. */
  readonly id: string;
  /** Début de l'alerte. */
  readonly debut: Date;
  /** Échéance, `null` sans échéance. */
  readonly expireLe: Date | null;
  /** Date de retrait, `null` tant qu'elle n'est pas retirée. */
  readonly retireLe: Date | null;
  /** Contenu affiché. */
  readonly contenu: string;
  /** Activités rattachées (au moins une), triées par identifiant. */
  readonly activiteIds: readonly string[];
}

/** Paramètre métier scalaire (table `parametre`). */
export interface ParametreStocke {
  /** Clé unique (`DOMAINE.nom`). */
  readonly cle: string;
  /** Domaine du paramètre. */
  readonly domaine: DomaineParametre;
  /** Valeur JSON, validée par le catalogue de `config/`. */
  readonly valeur: unknown;
  /** Unité, `null` si sans unité. */
  readonly unite: string | null;
  /** Borne minimale, `null` si non bornée. */
  readonly borneMin: number | null;
  /** Borne maximale, `null` si non bornée. */
  readonly borneMax: number | null;
  /** Libellé lisible. */
  readonly libelle: string;
}

/** Modification d'un paramètre (table `historique_parametre`). */
export interface ModificationParametreStockee {
  /** Identifiant de la modification. */
  readonly id: string;
  /** Clé du paramètre modifié. */
  readonly cle: string;
  /** Valeur avant modification. */
  readonly ancienneValeur: unknown;
  /** Valeur après modification. */
  readonly nouvelleValeur: unknown;
  /** Motif saisi. */
  readonly motif: string;
  /** Date de modification. */
  readonly modifieLe: Date;
  /** Auteur, `null` si son compte a été supprimé. */
  readonly auteurId: string | null;
}

/** Dépôt d'administration, implémenté par `libs/db/trail-forcing`, `alert` et `parameter` repositories. */
export interface DepotAdministration {
  /** Enregistre un nouveau forçage. */
  readonly poserForcage: (forcage: ForcageStocke) => Promise<void>;
  /** Lève les forçages non levés d'un sentier ; renvoie le nombre levé. */
  readonly leverForcagesSentier: (sentierId: string, retireLe: Date) => Promise<number>;
  /** Liste tous les forçages d'un sentier, levés compris, du plus récent au plus ancien. */
  readonly listerHistoriqueForcages: (sentierId: string) => Promise<readonly ForcageStocke[]>;
  /** Liste les forçages non levés d'un sentier, triés par date de pose. */
  readonly listerForcagesSentier: (sentierId: string) => Promise<readonly ForcageStocke[]>;
  /** Lit le dernier forçage non levé d'un sentier, ou `null` s'il n'en existe aucun. */
  readonly lireForcageActif?: (sentierId: string) => Promise<ForcageStocke | null>;
  /** Liste les forçages non levés de tous les sentiers. */
  readonly listerForcagesNonLeves: () => Promise<readonly ForcageStocke[]>;
  /** Crée une alerte et ses rattachements en une transaction. */
  readonly creerAlerte: (alerte: AlerteStockee) => Promise<void>;
  /** Remplace une alerte et ses rattachements ; `false` si elle n'existe pas. */
  readonly modifierAlerte: (alerte: AlerteStockee) => Promise<boolean>;
  /** Retire une alerte ; `false` si elle n'existe pas ou est déjà retirée. */
  readonly retirerAlerte: (id: string, retireLe: Date) => Promise<boolean>;
  /** Lit une alerte, `null` si elle n'existe pas. */
  readonly lireAlerte: (id: string) => Promise<AlerteStockee | null>;
  /** Liste toutes les alertes, triées par début puis identifiant. */
  readonly listerAlertes: () => Promise<readonly AlerteStockee[]>;
  /** Liste les alertes rattachées à une activité. */
  readonly listerAlertesActivite: (activiteId: string) => Promise<readonly AlerteStockee[]>;
  /** Liste tous les paramètres, triés par clé. */
  readonly listerParametres: () => Promise<readonly ParametreStocke[]>;
  /** Insère les paramètres absents sans modifier ceux qui existent ; renvoie le nombre inséré. */
  readonly amorcerParametres: (parametres: readonly ParametreStocke[]) => Promise<number>;
  /**
   * Remplace la valeur d'un paramètre et historise la modification dans la
   * même transaction ; `false` si la clé n'existe pas.
   */
  readonly modifierParametre: (modification: ModificationParametreStockee) => Promise<boolean>;
  /** Lit l'historique d'un paramètre, trié par date de modification. */
  readonly lireHistoriqueParametre: (
    cle: string,
  ) => Promise<readonly ModificationParametreStockee[]>;
}
