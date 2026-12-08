/**
 * [SHD-CST-005] Énumérations figées des données externes : types de données,
 * types de zone météo, états de fraîcheur, niveaux de vigilance et horizon de
 * prévision (`SPEC-METEO-02`, `SPEC-METEO-03`, `SPEC-METEO-06`, `ADR-003`, `ADR-005`).
 *
 * Les types de donnée météo et de zone reprennent exactement les contraintes
 * `CHECK` du MPD (`serie_meteo.type_donnee`, `zone_meteo.type_zone`).
 *
 * @packageDocumentation
 */

/** Cumul de pluie horaire. */
export const TYPE_DONNEE_PLUIE = "pluie" as const;

/** Vent horaire. */
export const TYPE_DONNEE_VENT = "vent" as const;

/** Rafales de vent horaires. */
export const TYPE_DONNEE_RAFALES = "rafales" as const;

/** Température horaire. */
export const TYPE_DONNEE_TEMPERATURE = "temperature" as const;

/** Ensoleillement horaire. */
export const TYPE_DONNEE_ENSOLEILLEMENT = "ensoleillement" as const;

/** Types de série météo horaire (contrainte MPD `serie_meteo_type_ck`), réutilisés par `z.enum(...)`. */
export const TYPES_DONNEE_METEO = Object.freeze([
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_VENT,
  TYPE_DONNEE_RAFALES,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_ENSOLEILLEMENT,
] as const);

/** Type de série météo horaire admis. */
export type TypeDonneeMeteo = (typeof TYPES_DONNEE_METEO)[number];

/** Hauteur de houle (donnée marine). */
export const TYPE_DONNEE_HOULE = "houle" as const;

/** Hauteur de marée (donnée marine). */
export const TYPE_DONNEE_MAREE = "maree" as const;

/** Vigilance officielle. */
export const TYPE_DONNEE_VIGILANCE = "vigilance" as const;

/** État d'un sentier reçu d'une source externe. */
export const TYPE_DONNEE_ETAT_SENTIER = "etat_sentier" as const;

/** Ensemble fermé des types de données externes suivis en fraîcheur, réutilisé par `z.enum(...)`. */
export const TYPES_DONNEE_EXTERNE = Object.freeze([
  ...TYPES_DONNEE_METEO,
  TYPE_DONNEE_HOULE,
  TYPE_DONNEE_MAREE,
  TYPE_DONNEE_VIGILANCE,
  TYPE_DONNEE_ETAT_SENTIER,
] as const);

/** Type de donnée externe admis. */
export type TypeDonneeExterne = (typeof TYPES_DONNEE_EXTERNE)[number];

/** Zone météo de type commune. */
export const TYPE_ZONE_COMMUNE = "commune" as const;

/** Zone météo de type secteur d'altitude. */
export const TYPE_ZONE_SECTEUR_ALTITUDE = "secteur_altitude" as const;

/** Zone météo rattachée à une station. */
export const TYPE_ZONE_STATION = "station" as const;

/** Types de zone météo (contrainte MPD `zone_meteo_type_ck`), réutilisés par `z.enum(...)`. */
export const TYPES_ZONE = Object.freeze([
  TYPE_ZONE_COMMUNE,
  TYPE_ZONE_SECTEUR_ALTITUDE,
  TYPE_ZONE_STATION,
] as const);

/** Type de zone météo admis. */
export type TypeZone = (typeof TYPES_ZONE)[number];

/** Donnée présente et à jour. */
export const ETAT_FRAICHEUR_COURANTE = "courante" as const;

/** Donnée présente mais dépassant son âge maximal : jamais présentée comme courante. */
export const ETAT_FRAICHEUR_PERIMEE = "perimee" as const;

/** Donnée absente ou source indisponible : aucune valeur inventée (`R-07`, `REQ-103`). */
export const ETAT_FRAICHEUR_INDISPONIBLE = "indisponible" as const;

/** Ensemble fermé des états de fraîcheur, réutilisé par `z.enum(...)`. */
export const ETATS_FRAICHEUR = Object.freeze([
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_PERIMEE,
  ETAT_FRAICHEUR_INDISPONIBLE,
] as const);

/** État de fraîcheur admis. */
export type EtatFraicheur = (typeof ETATS_FRAICHEUR)[number];

/** Date fournie par le producteur de la donnée (mise à jour à la source). */
export const NATURE_DATE_PRODUCTEUR = "producteur" as const;

/** Date de réception par MeteoSport, présentée comme telle faute de date producteur. */
export const NATURE_DATE_RECEPTION = "reception" as const;

/** Ensemble fermé des natures de date d'une donnée externe (`REQ-104`), réutilisé par `z.enum(...)`. */
export const NATURES_DATE = Object.freeze([
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
] as const);

/** Nature de date admise. */
export type NatureDate = (typeof NATURES_DATE)[number];

/** Vigilance verte : pas de vigilance particulière. */
export const VIGILANCE_VERTE = "vert" as const;

/** Vigilance jaune. */
export const VIGILANCE_JAUNE = "jaune" as const;

/** Vigilance orange. */
export const VIGILANCE_ORANGE = "orange" as const;

/** Vigilance rouge. */
export const VIGILANCE_ROUGE = "rouge" as const;

/**
 * Échelle des niveaux de vigilance officiels, par sévérité croissante.
 * La qualification « majeure » utilisée par le verdict relève des tables de
 * règles (`SPEC-CALC-06`), pas de cette constante.
 */
export const NIVEAUX_VIGILANCE = Object.freeze([
  VIGILANCE_VERTE,
  VIGILANCE_JAUNE,
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
] as const);

/** Niveau de vigilance admis. */
export type NiveauVigilance = (typeof NIVEAUX_VIGILANCE)[number];

/** Horizon des prévisions exposées : jour même et deux jours suivants (`SPEC-METEO-03`). */
export const HORIZON_PREVISIONS_JOURS = 3 as const;

/** Nombre de créneaux horaires par jour de prévision. */
export const CRENEAUX_PAR_JOUR = 24 as const;

/** Point ou tronçon hors du découpage en zones météo (`SPEC-METEO-02`). */
export const MOTIF_METEO_HORS_ZONE = "hors_zone" as const;

/** Heure non couverte par la période de prévision de la source (`SPEC-METEO-04` cas limite 3). */
export const MOTIF_METEO_HORS_PERIODE = "hors_periode" as const;

/** Donnée dépassant l'âge maximal paramétré pour son type (`SPEC-METEO-06`). */
export const MOTIF_METEO_PERIMEE = "perimee" as const;

/** Source indisponible ou aucune donnée reçue (`R-07`, `REQ-103`). */
export const MOTIF_METEO_SOURCE_INDISPONIBLE = "source_indisponible" as const;

/** Heure de passage non estimable (tronçon sans altitude, `SPEC-CALC-01` cas limite 5). */
export const MOTIF_METEO_HEURE_NON_ESTIMABLE = "heure_non_estimable" as const;

/** Ensemble fermé des motifs d'indisponibilité d'une météo exposée, réutilisé par `z.enum(...)`. */
export const MOTIFS_INDISPONIBILITE_METEO = Object.freeze([
  MOTIF_METEO_HORS_ZONE,
  MOTIF_METEO_HORS_PERIODE,
  MOTIF_METEO_PERIMEE,
  MOTIF_METEO_SOURCE_INDISPONIBLE,
  MOTIF_METEO_HEURE_NON_ESTIMABLE,
] as const);

/** Motif d'indisponibilité météo admis. */
export type MotifIndisponibiliteMeteo =
  (typeof MOTIFS_INDISPONIBILITE_METEO)[number];

/** Secteur nommé par une zone météo (prévisions, vigilances). */
export const SECTEUR_ZONE = "zone" as const;

/** Secteur hors découpage : sentier et portion, ou spot, sans nom de zone. */
export const SECTEUR_HORS_ZONE = "hors_zone" as const;

/** Secteur nommé par un spot de pêche (données marines). */
export const SECTEUR_SPOT = "spot" as const;

/** Secteur nommé par un sentier ou un parcours (état, points d'eau). */
export const SECTEUR_SENTIER = "sentier" as const;

/** Types de secteur d'un message d'indisponibilité (`SPEC-METEO-06`), réutilisés par `z.enum(...)`. */
export const TYPES_SECTEUR = Object.freeze([
  SECTEUR_ZONE,
  SECTEUR_HORS_ZONE,
  SECTEUR_SPOT,
  SECTEUR_SENTIER,
] as const);

/** Type de secteur admis. */
export type TypeSecteur = (typeof TYPES_SECTEUR)[number];
