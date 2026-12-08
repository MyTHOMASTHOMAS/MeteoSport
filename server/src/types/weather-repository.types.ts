/**
 * [SRV-TYP-006] Port du dépôt météo (`SPEC-METEO-01`, `SPEC-METEO-05`,
 * `SPEC-METEO-06`, `ADR-002`, `ADR-005`) : copie du découpage en zones, cache
 * daté par secteur et par source (prévisions horaires, vigilances, données
 * marines, états de sentier reçus), historique horaire des pluies (unicité
 * zone × heure, purge), compteurs de quota par source et par jour, et
 * informations reçues sans correspondance. Aucune règle de fraîcheur ni de
 * quota n'est décidée ici : le dépôt lit et écrit.
 *
 * @packageDocumentation
 */
import type { EtatSentierSignalable } from "@meteosport/shared/constants/trail.constants.js";
import type {
  NatureDate,
  TypeDonneeMeteo,
  TypeZone,
} from "@meteosport/shared/constants/weather.constants.js";
import type { MultiPolygone } from "@meteosport/shared/types/common.types.js";

import type { TypeDonneeSource } from "./weather-source.types.js";

/** Période de lecture `[depuis ; jusqua[` ; une borne absente n'est pas appliquée. */
export interface PeriodeLecture {
  /** Début inclus. */
  readonly depuis?: Date;
  /** Fin exclue. */
  readonly jusqua?: Date;
}

/** Zone météo copiée du découpage GeoJSON au démarrage (table `zone_meteo`). */
export interface ZoneMeteoStockee {
  /** Identifiant stable de la zone. */
  readonly zoneId: string;
  /** Nom de la zone. */
  readonly nom: string;
  /** Type de zone. */
  readonly typeZone: TypeZone;
  /** Emprise WGS 84. */
  readonly emprise: MultiPolygone;
  /** Altitude minimale incluse, `null` si non bornée. */
  readonly altitudeMin: number | null;
  /** Altitude maximale exclue, `null` si non bornée. */
  readonly altitudeMax: number | null;
}

/** Valeur horaire prévue pour une zone (table `serie_meteo`). */
export interface PrevisionHoraireStockee {
  /** Zone météo. */
  readonly zoneId: string;
  /** Début du créneau horaire (heure pleine). */
  readonly creneau: Date;
  /** Grandeur prévue. */
  readonly typeDonnee: TypeDonneeMeteo;
  /** Valeur dans l'unité de la grandeur. */
  readonly valeur: number;
  /** Code de la source. */
  readonly source: string;
  /** Date de mise à jour de la donnée. */
  readonly majLe: Date;
  /** Nature de `majLe` (producteur par défaut, `REQ-104`). */
  readonly natureDate?: NatureDate;
}

/** Relevé horaire de pluie d'une zone (table `historique_pluie`). */
export interface RelevePluieStocke {
  /** Zone météo. */
  readonly zoneId: string;
  /** Début de l'heure terminée (heure pleine). */
  readonly creneau: Date;
  /** Hauteur de pluie en millimètres (positive ou nulle). */
  readonly hauteur: number;
  /** Code de la source. */
  readonly source: string;
  /** Date de mise à jour de la donnée. */
  readonly majLe: Date;
  /** Nature de `majLe` (producteur par défaut, `REQ-104`). */
  readonly natureDate?: NatureDate;
}

/** Vigilance officielle d'une zone (table `vigilance`). */
export interface VigilanceStockee {
  /** Identifiant de la vigilance. */
  readonly id: string;
  /** Zone météo concernée. */
  readonly zoneId: string;
  /** Niveau publié par la source (liste non fermée, `SPEC-METEO-06`). */
  readonly niveau: string;
  /** Début de validité. */
  readonly debut: Date;
  /** Fin de validité, `null` si non publiée. */
  readonly fin: Date | null;
  /** Code de la source. */
  readonly source: string;
  /** Date de mise à jour de la donnée. */
  readonly majLe: Date;
  /** Nature de `majLe` (producteur par défaut, `REQ-104`). */
  readonly natureDate?: NatureDate;
}

/** Créneau horaire marin d'un spot (table `donnees_marines`). */
export interface CreneauMarinStocke {
  /** Spot de pêche. */
  readonly spotId: string;
  /** Début du créneau horaire (heure pleine). */
  readonly creneau: Date;
  /** Hauteur de houle en mètres, `null` si absente. */
  readonly houle: number | null;
  /** Vent en km/h, `null` si absent. */
  readonly vent: number | null;
  /** Hauteur de marée en mètres, `null` si absente. */
  readonly hauteurMaree: number | null;
  /** Code de la source. */
  readonly source: string;
  /** Date de mise à jour de la donnée. */
  readonly majLe: Date;
  /** Nature de `majLe` (producteur par défaut, `REQ-104`). */
  readonly natureDate?: NatureDate;
}

/** Dernier état reçu d'un sentier pour une source (table `etat_sentier_recu`). */
export interface EtatSentierRecuStocke {
  /** Sentier concerné. */
  readonly sentierId: string;
  /** Code de la source. */
  readonly source: string;
  /** État signalé. */
  readonly etat: EtatSentierSignalable;
  /** Date de mise à jour de la donnée (conservée même périmée). */
  readonly majLe: Date;
  /** Nature de `majLe` (producteur par défaut, `REQ-104`). */
  readonly natureDate?: NatureDate;
}

/** Information reçue d'une source sans élément connu (`SPEC-REF-06` AC-2). */
export interface InfoSansCorrespondance {
  /** Identifiant de l'entrée de journal. */
  readonly id: string;
  /** Code de la source. */
  readonly source: string;
  /** Alias inconnu donné par la source. */
  readonly alias: string;
  /** Contenu reçu, déjà validé par le fournisseur. */
  readonly contenu: unknown;
  /** Date de réception. */
  readonly recueLe: Date;
}

/** Dépôt météo, implémenté par `libs/db/weather-cache.repository.ts` et `source-quota.repository.ts`. */
export interface DepotMeteo {
  /** Remplace en une transaction la copie des zones météo. */
  readonly remplacerZonesMeteo: (
    zones: readonly ZoneMeteoStockee[],
  ) => Promise<void>;
  /** Insère ou met à jour des prévisions (clé zone × créneau × grandeur). */
  readonly enregistrerPrevisions: (
    previsions: readonly PrevisionHoraireStockee[],
  ) => Promise<void>;
  /** Lit les prévisions d'une zone, triées par créneau puis grandeur. */
  readonly lirePrevisions: (
    zoneId: string,
    periode?: PeriodeLecture,
  ) => Promise<readonly PrevisionHoraireStockee[]>;
  /** Remplace les vigilances d'une zone livrées par une source. */
  readonly remplacerVigilances: (
    zoneId: string,
    source: string,
    vigilances: readonly VigilanceStockee[],
  ) => Promise<void>;
  /** Lit les vigilances d'une zone, triées par début. */
  readonly lireVigilances: (
    zoneId: string,
  ) => Promise<readonly VigilanceStockee[]>;
  /** Insère ou met à jour des créneaux marins (clé spot × créneau). */
  readonly enregistrerDonneesMarines: (
    creneaux: readonly CreneauMarinStocke[],
  ) => Promise<void>;
  /** Lit les créneaux marins d'un spot, triés par créneau. */
  readonly lireDonneesMarines: (
    spotId: string,
    periode?: PeriodeLecture,
  ) => Promise<readonly CreneauMarinStocke[]>;
  /** Insère ou remplace le dernier état reçu (clé sentier × source). */
  readonly enregistrerEtatSentier: (
    etat: EtatSentierRecuStocke,
  ) => Promise<void>;
  /** Lit les derniers états reçus d'un sentier, toutes sources. */
  readonly lireEtatsSentier: (
    sentierId: string,
  ) => Promise<readonly EtatSentierRecuStocke[]>;
  /** Insère ou met à jour des relevés de pluie (clé zone × heure). */
  readonly enregistrerRelevesPluie: (
    releves: readonly RelevePluieStocke[],
  ) => Promise<void>;
  /** Lit l'historique des pluies d'une zone, trié par créneau. */
  readonly lireHistoriquePluies: (
    zoneId: string,
    periode?: PeriodeLecture,
  ) => Promise<readonly RelevePluieStocke[]>;
  /** Supprime les relevés antérieurs à la date ; renvoie le nombre supprimé. */
  readonly purgerHistoriquePluies: (avant: Date) => Promise<number>;
  /** Lit le compteur d'appels d'une source pour un jour (`AAAA-MM-JJ`), 0 si absent. */
  readonly lireCompteurAppels: (
    source: string,
    jour: string,
  ) => Promise<number>;
  /** Incrémente atomiquement le compteur d'appels ; renvoie la nouvelle valeur. */
  readonly incrementerCompteurAppels: (
    source: string,
    jour: string,
  ) => Promise<number>;
  /** Consigne une information reçue sans élément connu. */
  readonly consignerInfoSansCorrespondance: (
    info: InfoSansCorrespondance,
  ) => Promise<void>;
  /**
   * Enregistre les points d'eau reçus d'une source pour un sentier, avec la
   * date de la source, et les rattache à ce sentier (`SPEC-REF-03` AC-4).
   */
  readonly enregistrerPointsEauSource?: (
    sentierId: string,
    points: readonly PointEauRecu[],
    sourceMajLe: Date,
  ) => Promise<void>;
  /** Met une source en panne pour un élément ; garde le début d'une panne en cours (`P-18`). */
  readonly signalerPanne?: (panne: PanneSource) => Promise<void>;
  /** Enregistre un blocage par plafond de quota pour un élément (`P-16`). */
  readonly signalerPlafondAtteint?: (panne: PanneSource) => Promise<void>;
  /** Termine la panne ou le blocage d'une source pour un élément (premier essai réussi). */
  readonly finirPanne?: (source: string, secteurId: string) => Promise<void>;
  /** Indique si une source de ce type est en panne pour l'élément. */
  readonly estEnPanne?: (
    typeDonnee: TypeDonneeSource,
    secteurId: string,
  ) => Promise<boolean>;
  /** Indique si une source de ce type est bloquée par plafond de quota pour l'élément. */
  readonly estPlafondAtteint?: (
    typeDonnee: TypeDonneeSource,
    secteurId: string,
  ) => Promise<boolean>;
  /** Liste les codes des sources en panne pour un élément et un type donnés. */
  readonly listerSourcesEnPanne?: (
    typeDonnee: TypeDonneeSource,
    secteurId: string,
  ) => Promise<readonly string[]>;
  /** Lit les zones météo copiées en base (table `zone_meteo`). */
  readonly lireZonesMeteo?: () => Promise<readonly ZoneMeteoStockee[]>;
}

/** Point d'eau reçu d'une source externe, déjà identifié en base. */
export interface PointEauRecu {
  /** Identifiant stable du point (dérivé de la source et de son identifiant). */
  readonly id: string;
  /** Nom du point, `null` si absent. */
  readonly nom: string | null;
  /** Latitude WGS 84. */
  readonly latitude: number;
  /** Longitude WGS 84. */
  readonly longitude: number;
  /** Altitude en mètres ; absente, elle est lue sur le tracé du sentier. */
  readonly altitude: number | null;
}

/** Panne en cours d'une source pour un élément (table `panne_source`). */
export interface PanneSource {
  /** Code de la source. */
  readonly source: string;
  /** Type de donnée livré par la source. */
  readonly typeDonnee: TypeDonneeSource;
  /** Zone, spot ou sentier concerné. */
  readonly secteurId: string;
  /** Instant du premier échec. */
  readonly depuis: Date;
}
