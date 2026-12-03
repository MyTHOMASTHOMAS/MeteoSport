/**
 * [SRV-TYP-008] Interface d'une source externe datée (`ADR-005`,
 * `SPEC-METEO-01`, `REQ-103`) : collecte pour un secteur, réponse toujours
 * datée, échecs typés et distincts (panne, délai dépassé, réponse illisible,
 * quota) pour que la matrice des pannes puisse tous les simuler (`ADR-011`
 * point 8). Chaque fournisseur de `libs/sources/` valide la réponse brute par
 * Zod puis la convertit dans cette forme.
 *
 * @packageDocumentation
 */
import type { NatureDate } from "@meteosport/shared/constants/weather.constants.js";
import type { DateHeureIso } from "@meteosport/shared/types/common.types.js";

/** Catégorie de données livrée par une source (registre des sources). */
export type TypeDonneeSource =
  "previsions" | "marines" | "vigilances" | "etat_sentiers" | "points_eau";

/** Nature du secteur collecté : zone météo, spot de pêche ou sentier. */
export type TypeSecteurCollecte = "zone" | "spot" | "sentier";

/** Secteur pour lequel une source est interrogée (alias de type : journalisable comme `ChampsJournal`). */
export type SecteurCollecte = {
  /** Nature du secteur. */
  readonly type: TypeSecteurCollecte;
  /** Identifiant stable du secteur (identifiant de zone, UUID de spot ou de sentier). */
  readonly id: string;
  /** Nom lisible du secteur (journaux). */
  readonly nom: string;
  /** Latitude WGS 84 du point représentatif du secteur. */
  readonly latitude: number;
  /** Longitude WGS 84 du point représentatif du secteur. */
  readonly longitude: number;
  /** Alias du secteur chez la source, quand la source l'identifie ainsi (`ADR-007`). */
  readonly aliasSource?: string;
};

/**
 * Réponse datée d'une source. Quand le producteur ne fournit pas de date, la
 * date de réception est reprise comme date de mise à jour et `natureDate` vaut
 * `reception` (`SPEC-METEO-06` cas limite 6).
 */
export interface ReponseSourceDatee<D = unknown> {
  /** Date de mise à jour de la donnée (producteur ou, à défaut, réception). */
  readonly dateMiseAJour: DateHeureIso;
  /** Date de réception de la réponse, lue sur l'horloge injectée. */
  readonly dateReception: DateHeureIso;
  /** Origine de `dateMiseAJour`. */
  readonly natureDate: NatureDate;
  /** Données converties dans la forme du port (jamais la réponse brute). */
  readonly donnees: D;
}

/** Issue d'échec d'une collecte, chacune distincte (`REQ-103`). */
export type CodeEchecSource =
  "source_en_erreur" | "delai_depasse" | "reponse_illisible" | "quota_refuse";

/**
 * Échec typé d'une collecte. Une source rejette sa promesse avec une erreur
 * portant ces champs ; le message ne contient ni clé d'API ni réponse brute.
 */
export interface EchecSource {
  /** Issue d'échec. */
  readonly code: CodeEchecSource;
  /** Identifiant de la source en échec. */
  readonly sourceId: string;
  /** Message neutre destiné aux journaux. */
  readonly message: string;
  /**
   * Instant de reprise éventuel après un refus de quota (`Retry-After`), en
   * ISO 8601 ; absent si la source ne l'indique pas (`P-18`).
   */
  readonly heureReprise?: string;
}

/** Source externe datée, implémentée par un fournisseur de `libs/sources/`. */
export interface SourceExterne<D = unknown> {
  /** Code de la source (table `source`, `code_source`). */
  readonly id: string;
  /** Catégorie de données livrée. */
  readonly typeDonnee: TypeDonneeSource;
  /**
   * Collecte les données du secteur ; rejette avec un `EchecSource` en cas de
   * panne, de délai dépassé, de réponse illisible ou de quota refusé.
   */
  readonly collecter: (
    secteur: SecteurCollecte,
  ) => Promise<ReponseSourceDatee<D>>;
}
