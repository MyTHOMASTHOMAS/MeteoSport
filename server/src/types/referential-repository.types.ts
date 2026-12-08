/**
 * [SRV-TYP-005] Port du dépôt des référentiels (`SPEC-REF-01..06`, `ADR-002`,
 * `ADR-007`) : lecture des sentiers, jonctions, points d'eau, spots et parcours
 * pilotes ; critères de sécurité des sentiers pilotes (zone, condition,
 * statut de validation à la recette) et alias de sources lus et écrits avec
 * sentiers et spots ; écriture transactionnelle d'un import et des retraits.
 * Les contrôles de cohérence sont faits dans `domain/referential/`, jamais ici.
 *
 * @packageDocumentation
 */
import type { LigneZ, PointZ } from "@meteosport/shared/types/common.types.js";

/** Rectangle de recherche en longitude / latitude WGS 84 (bornes incluses). */
export interface EmpriseRecherche {
  /** Longitude minimale (ouest). */
  readonly minLongitude: number;
  /** Latitude minimale (sud). */
  readonly minLatitude: number;
  /** Longitude maximale (est). */
  readonly maxLongitude: number;
  /** Latitude maximale (nord). */
  readonly maxLatitude: number;
}

/** Identifiant donné par une source externe à un sentier ou un spot (`alias_source`). */
export interface AliasSource {
  /** Code de la source. */
  readonly source: string;
  /** Alias chez la source (unique par source). */
  readonly alias: string;
}

/** Critère de sécurité d'un sentier pilote (table `critere_securite`, `R-06`). */
export interface CritereSecuriteStocke {
  /** Identifiant du critère. */
  readonly id: string;
  /** Sensibilité du terrain. */
  readonly sensibilite: string;
  /** Condition (donnée, agrégation, période, opérateur, seuil), validée par `config/`. */
  readonly condition: unknown;
  /** Zone météo surveillée, `null` si le critère n'en désigne pas. */
  readonly zoneId: string | null;
  /** Critère validé à la recette ; inactif tant qu'il ne l'est pas. */
  readonly isValideRecette: boolean;
}

/** Sentier du référentiel, avec ses mesures calculées à l'import (EPSG:2975). */
export interface SentierStocke {
  /** Identifiant du sentier. */
  readonly id: string;
  /** Nom du sentier (homonymes distingués par l'identifiant). */
  readonly nom: string;
  /** Cotation officielle. */
  readonly cotationOfficielle: string;
  /** Tracé à altitude. */
  readonly trace: LigneZ;
  /** Longueur en mètres. */
  readonly longueurMetres: number;
  /** Dénivelé positif dans le sens du tracé, en mètres. */
  readonly denivelePositifM: number;
  /** Dénivelé négatif dans le sens du tracé, en mètres. */
  readonly deniveleNegatifM: number;
  /** Date de mise à jour de l'activité. */
  readonly majLe: Date;
  /** Appartenance à au moins un parcours pilote. */
  readonly estPanelPilote: boolean;
  /** Jonctions reliées, triées par identifiant. */
  readonly jonctionIds: readonly string[];
  /** Critères de sécurité (vide hors panel pilote). */
  readonly criteresSecurite: readonly CritereSecuriteStocke[];
  /** Alias de sources. */
  readonly alias: readonly AliasSource[];
}

/** Point de jonction entre au moins deux sentiers. */
export interface JonctionStockee {
  /** Identifiant de la jonction. */
  readonly id: string;
  /** Position à altitude. */
  readonly position: PointZ;
  /** Sentiers reliés, triés par identifiant. */
  readonly sentierIds: readonly string[];
}

/** Point d'eau jalonnant au moins un sentier. */
export interface PointEauStocke {
  /** Identifiant du point d'eau. */
  readonly id: string;
  /** Nom, `null` si inconnu. */
  readonly nom: string | null;
  /** Position à altitude. */
  readonly position: PointZ;
  /** Instant de mise à jour de la source (ISO 8601), `null` si inconnu. */
  readonly sourceMajLe: string | null;
  /** Sentiers jalonnés, triés par identifiant. */
  readonly sentierIds: readonly string[];
}

/** Spot de pêche. */
export interface SpotStocke {
  /** Identifiant du spot. */
  readonly id: string;
  /** Nom du spot. */
  readonly nom: string;
  /** Position précise (`REQ-032`). */
  readonly position: PointZ;
  /** Commune (information descriptive facultative). */
  readonly commune: string | null;
  /** Zone météo du secteur de pluie, `null` si aucune. */
  readonly secteurPluieZoneId: string | null;
  /** Date de mise à jour de l'activité. */
  readonly majLe: Date;
  /** Alias de sources. */
  readonly alias: readonly AliasSource[];
}

/** Parcours pilote : suite ordonnée de sentiers. */
export interface ParcoursPiloteStocke {
  /** Identifiant du parcours. */
  readonly id: string;
  /** Nom unique du parcours. */
  readonly nom: string;
  /** Sentiers dans l'ordre du parcours. */
  readonly sentierIds: readonly string[];
}

/** Activité désignée par un alias de source. */
export interface ActiviteDesignee {
  /** Identifiant de l'activité. */
  readonly activiteId: string;
  /** Nature de l'activité. */
  readonly typeActivite: "sentier" | "spot_peche";
}

/** Sentier à écrire par un import (mesures déjà calculées par `domain/`). */
export type SentierAEcrire = Omit<SentierStocke, "estPanelPilote">;

/** Nature d'un élément retiré par un import. */
export type TypeElementReferentiel =
  "sentier" | "jonction" | "point_eau" | "spot" | "parcours";

/** Élément retiré par un import (forçages et alertes rattachés conservés). */
export interface RetraitReferentiel {
  /** Nature de l'élément. */
  readonly type: TypeElementReferentiel;
  /** Identifiant de l'élément. */
  readonly id: string;
}

/** Lot d'import contrôlé, écrit en une seule transaction. */
export interface LotImportReferentiel {
  /** Sentiers ajoutés ou mis à jour, avec critères et alias. */
  readonly sentiers: readonly SentierAEcrire[];
  /** Jonctions ajoutées ou mises à jour. */
  readonly jonctions: readonly JonctionStockee[];
  /** Points d'eau ajoutés ou mis à jour. */
  readonly pointsEau: readonly PointEauStocke[];
  /** Spots ajoutés ou mis à jour, avec alias. */
  readonly spots: readonly SpotStocke[];
  /** Parcours pilotes ajoutés ou mis à jour. */
  readonly parcours: readonly ParcoursPiloteStocke[];
  /** Éléments retirés. */
  readonly retraits: readonly RetraitReferentiel[];
}

/** Identifiants touchés par l'écriture d'un import, par opération. */
export interface BilanEcritureImport {
  /** Éléments ajoutés. */
  readonly ajouts: readonly string[];
  /** Éléments mis à jour. */
  readonly misesAJour: readonly string[];
  /** Éléments retirés. */
  readonly retraits: readonly string[];
}

/** État d'un sentier lu depuis `etat_sentier_recu` pour consultation référentielle. */
export interface InformationEtatSentierStockee {
  readonly source: string;
  readonly etat: string;
  readonly majLe: Date;
  readonly dateInfoEtat: Date;
}

/** Dépôt des référentiels, implémenté par `libs/db/referential*.repository.ts`. */
export interface DepotReferentiel {
  /** Lit un sentier, `null` s'il n'existe pas. */
  readonly lireSentier: (id: string) => Promise<SentierStocke | null>;
  /** Liste tous les sentiers, triés par identifiant. */
  readonly listerSentiers: () => Promise<readonly SentierStocke[]>;
  /** Liste les sentiers dont le tracé coupe l'emprise, triés par identifiant. */
  readonly rechercherSentiersParSecteur: (
    emprise: EmpriseRecherche,
  ) => Promise<readonly SentierStocke[]>;
  /** Liste toutes les jonctions, triées par identifiant. */
  readonly listerJonctions: () => Promise<readonly JonctionStockee[]>;
  /** Liste les points d'eau d'un sentier, ou tous sans argument. */
  readonly listerPointsEau: (
    sentierId?: string,
  ) => Promise<readonly PointEauStocke[]>;
  /** Lit un spot, `null` s'il n'existe pas. */
  readonly lireSpot: (id: string) => Promise<SpotStocke | null>;
  /** Liste tous les spots, triés par identifiant. */
  readonly listerSpots: () => Promise<readonly SpotStocke[]>;
  /** Lit un parcours pilote, `null` s'il n'existe pas. */
  readonly lireParcoursPilote: (
    id: string,
  ) => Promise<ParcoursPiloteStocke | null>;
  /** Liste tous les parcours pilotes, triés par identifiant. */
  readonly listerParcoursPilotes: () => Promise<
    readonly ParcoursPiloteStocke[]
  >;
  /** Résout un alias de source, `null` s'il est inconnu. */
  readonly resoudreAlias: (
    alias: AliasSource,
  ) => Promise<ActiviteDesignee | null>;
  /** Écrit un lot d'import en une transaction (tout ou rien). */
  readonly ecrireImport: (
    lot: LotImportReferentiel,
  ) => Promise<BilanEcritureImport>;
  /** Lit les informations d'état reçues d'un sentier (`etat_sentier_recu`). */
  readonly lireInformationsEtatSentier?: (
    sentierId: string,
  ) => Promise<readonly InformationEtatSentierStockee[]>;
}
