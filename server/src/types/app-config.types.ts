/**
 * [SRV-TYP-014] Forme de la configuration **technique** validée et figée au
 * démarrage (`SPEC-ARCH-05`, `ADR-003`) : réglages techniques issus de
 * l'environnement, plafonds de quota des sources, découpage météo et tables
 * de règles. Le jeu de paramètres métier n'en fait pas partie : il est fourni
 * par `parameters.service.ts` au début de chaque calcul (`ADR-003` point 5).
 * L'objet est figé en profondeur (`Object.freeze`) avant injection.
 *
 * @packageDocumentation
 */
import type { TypeZone } from "@meteosport/shared/constants/weather.constants.js";
import type { MultiPolygone } from "@meteosport/shared/types/common.types.js";

import type { NiveauJournal } from "./logger.types.js";

/** Réglages du serveur SMTP local (Mailpit, `ADR-004`). */
export interface ReglagesSmtp {
  /** Hôte SMTP. */
  readonly hote: string;
  /** Port SMTP. */
  readonly port: number;
  /** Adresse d'expédition des courriels. */
  readonly expediteur: string;
}

/** Réglages de l'IA locale optionnelle (`ADR-009`). */
export interface ReglagesIa {
  /** Option activée ; désactivée par défaut. */
  readonly isActive: boolean;
  /** Adresse de base du serveur Ollama. */
  readonly urlBase: string;
  /** Modèle utilisé, chaîne vide si non configuré. */
  readonly modele: string;
  /** Délai maximal d'attente, en millisecondes. */
  readonly delaiAttenteMs: number;
}

/** Chemins des fichiers de données (relatifs au dossier de lancement ou absolus). */
export interface CheminsDonnees {
  /** Découpage météo GeoJSON. */
  readonly decoupageMeteo: string;
  /** Dossier des tables de règles JSON. */
  readonly tablesRegles: string;
  /** Schéma XSD GPX 1.1 embarqué. */
  readonly schemaXsdGpx: string;
  /** Dossier d'écriture des rapports. */
  readonly rapports: string;
}

/** Réglages techniques validés depuis l'environnement (`config/env.config.ts`). */
export interface ReglagesTechniques {
  /** Mode d'exécution. */
  readonly environnement: "development" | "production" | "test";
  /** Chaîne de connexion PostgreSQL (jamais journalisée). */
  readonly urlBaseDeDonnees: string;
  /** Port d'écoute HTTP. */
  readonly port: number;
  /** Origine de l'application (contrôle de l'en-tête `Origin`). */
  readonly origineApplication: string;
  /** Secret de signature du cookie de session (jamais journalisé). */
  readonly secretSession: string;
  /** Cookie de session marqué `Secure` (HTTPS). */
  readonly isCookieSecurise: boolean;
  /** Niveau minimal de journalisation. */
  readonly niveauJournal: NiveauJournal;
  /** Serveur SMTP. */
  readonly smtp: ReglagesSmtp;
  /** IA locale optionnelle. */
  readonly ia: ReglagesIa;
  /** Clé de l'API Météo-France, `null` si absente (source alors indisponible). */
  readonly cleApiMeteoFrance: string | null;
  /** Chemins des fichiers de données. */
  readonly chemins: CheminsDonnees;
}

/** Plafond appliqué à une source externe (`ADR-005` point 5). */
export interface QuotaSource {
  /** Nombre maximal d'appels par jour, marge de sécurité déduite. */
  readonly quotaMax: number;
  /** Marge de sécurité appliquée au quota publié, entre 0 et 1. */
  readonly margeSecurite: number;
}

/** Propriétés d'une zone du découpage météo. */
export interface ProprietesZoneMeteo {
  /** Identifiant stable de la zone. */
  readonly identifiant: string;
  /** Nom de la zone. */
  readonly nom: string;
  /** Type de zone. */
  readonly type: TypeZone;
  /** Altitude minimale incluse ; absente ou `null` : sans limite. */
  readonly altitudeMin?: number | null;
  /** Altitude maximale exclue ; absente ou `null` : sans limite. */
  readonly altitudeMax?: number | null;
}

/** Polygone GeoJSON (anneau extérieur puis trous éventuels). */
export interface PolygoneGeoJson {
  /** Type GeoJSON. */
  readonly type: "Polygon";
  /** Anneaux du polygone. */
  readonly coordinates: MultiPolygone["coordinates"][number];
}

/** Zone du découpage météo (`Feature` GeoJSON validée). */
export interface ZoneDecoupage {
  /** Type GeoJSON. */
  readonly type: "Feature";
  /** Identifiant GeoJSON facultatif (égal à `properties.identifiant`). */
  readonly id?: string;
  /** Propriétés de la zone. */
  readonly properties: ProprietesZoneMeteo;
  /** Emprise WGS 84. */
  readonly geometry: PolygoneGeoJson | MultiPolygone;
}

/**
 * Découpage météo validé (`FeatureCollection` GeoJSON du fichier de données),
 * contrôlé sans chevauchement au démarrage (`SPEC-METEO-02` AC-3).
 */
export interface DecoupageMeteo {
  /** Type GeoJSON. */
  readonly type: "FeatureCollection";
  /** Zones du découpage. */
  readonly features: readonly ZoneDecoupage[];
}

/** En-tête commun à toute table de règles (`ADR-008` point 5, `R-05`). */
export interface EnTeteTableRegles {
  /** Identifiant de la table. */
  readonly identifiant: string;
  /** Version de la table. */
  readonly version: string;
  /** Référence publique des seuils. */
  readonly referencePublique: string;
  /** Date de validation par le client (`AAAA-MM-JJ`), `null` si provisoire. */
  readonly dateValidationClient: string | null;
}

/** Noms des tables de règles chargées au démarrage. */
export type NomTableRegles =
  | "verdict"
  | "equipement"
  | "tempsParcours"
  | "ravitaillement"
  | "baremePeche"
  | "comparateur";

/** Tables de règles validées, indexées par nom (en-têtes au minimum). */
export type TablesRegles = {
  readonly [nom in NomTableRegles]: EnTeteTableRegles;
};

/**
 * Configuration technique figée. Le paramètre de type permet aux services de
 * porter le type précis de chaque table produit par les schémas de `config/`.
 */
export interface AppConfig<T extends TablesRegles = TablesRegles> {
  /** Réglages techniques. */
  readonly reglages: ReglagesTechniques;
  /** Plafonds de quota par code de source. */
  readonly quotas: Readonly<Record<string, QuotaSource>>;
  /** Découpage météo. */
  readonly decoupageMeteo: DecoupageMeteo;
  /** Tables de règles. */
  readonly tablesRegles: T;
}
