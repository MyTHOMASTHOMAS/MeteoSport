/**
 * [SHD-SCH-008] Schémas des données météo exposées : prévisions d'une zone
 * heure par heure et par jour sur 3 jours, météo d'un tronçon à l'heure de
 * passage, vigilances officielles et messages d'indisponibilité par secteur
 * (`SPEC-METEO-03`, `SPEC-METEO-04`, `SPEC-METEO-06`, `R-07`, `REQ-103`,
 * `REQ-104`, `ADR-005`).
 *
 * Une valeur absente est toujours `null`, jamais `0` ni une valeur extrapolée
 * (`R-07`) ; une donnée qui n'est pas courante n'est jamais présentée comme
 * prévision courante.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  CRENEAUX_PAR_JOUR,
  ETAT_FRAICHEUR_COURANTE,
  HORIZON_PREVISIONS_JOURS,
  MOTIFS_INDISPONIBILITE_METEO,
  NIVEAUX_VIGILANCE,
  TYPES_DONNEE_EXTERNE,
  TYPES_SECTEUR,
} from "../constants/weather.constants.js";
import {
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaFraicheur,
  schemaIdentifiantReferentiel,
} from "./common.schema.js";

/** Longueur maximale d'un nom de zone, de commune ou de secteur (MPD `VARCHAR(200)`). */
const LONGUEUR_MAX_NOM = 200;

/** Longueur maximale d'un message d'indisponibilité. */
const LONGUEUR_MAX_MESSAGE = 1000;

/** Dernière heure locale d'une journée. */
const DERNIERE_HEURE = CRENEAUX_PAR_JOUR - 1;

/** Nom lisible d'une zone, d'une commune ou d'un secteur. */
const schemaNom = z.string().trim().min(1).max(LONGUEUR_MAX_NOM);

/** Message lisible destiné à l'utilisateur. */
const schemaMessage = z.string().trim().min(1).max(LONGUEUR_MAX_MESSAGE);

/** Jour civil `AAAA-MM-JJ` (heure de La Réunion). */
export const schemaJourCivil = z
  .string()
  .date("Jour invalide : format AAAA-MM-JJ attendu.");

/** Heure locale d'un créneau (0 à 23, heure de La Réunion). */
export const schemaHeureLocale = z.number().int().min(0).max(DERNIERE_HEURE);

/** Mesure horaire : nombre fini, ou `null` si indisponible (jamais inventée). */
const schemaMesure = z.number().finite().nullable();

/** Mesure horaire positive ou nulle (pluie, vent, ensoleillement), ou `null`. */
const schemaMesurePositive = z.number().finite().nonnegative().nullable();

/** Valeurs météo d'un créneau horaire, chacune indisponible (`null`) au besoin. */
const formeMesuresHoraires = {
  temperatureC: schemaMesure,
  pluieMm: schemaMesurePositive,
  ventMoyenKmh: schemaMesurePositive,
  rafalesKmh: schemaMesurePositive,
  ensoleillement: schemaMesurePositive,
};

/** Clés des mesures horaires. */
const CLES_MESURES = Object.freeze([
  "temperatureC",
  "pluieMm",
  "ventMoyenKmh",
  "rafalesKmh",
  "ensoleillement",
] as const satisfies readonly (keyof typeof formeMesuresHoraires)[]);

/**
 * Indique si aucune mesure d'un créneau n'est renseignée.
 *
 * @param creneau - Mesures du créneau.
 * @returns `true` si toutes les mesures valent `null`.
 */
function toutesMesuresAbsentes(
  creneau: Readonly<Record<(typeof CLES_MESURES)[number], number | null>>,
): boolean {
  return CLES_MESURES.every((cle) => creneau[cle] === null);
}

/**
 * Créneau horaire de prévision. `disponible: false` signale une heure non
 * couverte par la source : toutes ses mesures valent alors `null`.
 */
export const schemaCreneauPrevision = z
  .object({
    debutIso: schemaDateHeureIso,
    heureLocale: schemaHeureLocale,
    disponible: z.boolean(),
    ...formeMesuresHoraires,
  })
  .refine((creneau) => creneau.disponible || toutesMesuresAbsentes(creneau), {
    message: "Une heure indisponible ne porte aucune valeur.",
  });

/**
 * Synthèse d'un jour sur les heures affichées : extrêmes de température,
 * cumul de pluie, maxima de vent. `partielle` signale au moins une heure ou
 * une valeur manquante ; un agrégat sans aucune valeur vaut `null`.
 */
export const schemaSyntheseJour = z
  .object({
    premiereHeure: schemaHeureLocale.nullable(),
    temperatureMinC: schemaMesure,
    temperatureMaxC: schemaMesure,
    pluieTotaleMm: schemaMesurePositive,
    ventMoyenMaxKmh: schemaMesurePositive,
    rafalesMaxKmh: schemaMesurePositive,
    partielle: z.boolean(),
  })
  .refine(
    (synthese) =>
      synthese.temperatureMinC === null ||
      synthese.temperatureMaxC === null ||
      synthese.temperatureMinC <= synthese.temperatureMaxC,
    {
      message: "La température minimale dépasse la maximale.",
      path: ["temperatureMinC"],
    },
  );

/** Prévisions d'un jour : heures affichées (au plus 24) et synthèse. */
export const schemaJourPrevisions = z.object({
  date: schemaJourCivil,
  heures: z.array(schemaCreneauPrevision).max(CRENEAUX_PAR_JOUR),
  synthese: schemaSyntheseJour,
});

/**
 * Prévisions d'une zone sur l'horizon de 3 jours (`GET /api/meteo/zones/:id/previsions`).
 * Une donnée périmée ou indisponible ne présente aucun jour et porte un
 * message nommant la zone (`SPEC-METEO-06`).
 */
export const schemaPrevisionsZone = z
  .object({
    zoneId: schemaIdentifiantReferentiel,
    nomZone: schemaNom,
    fraicheur: schemaFraicheur,
    jours: z.array(schemaJourPrevisions).max(HORIZON_PREVISIONS_JOURS),
    message: schemaMessage.nullable(),
  })
  .refine(
    (previsions) =>
      previsions.fraicheur.etat === ETAT_FRAICHEUR_COURANTE ||
      (previsions.jours.length === 0 && previsions.message !== null),
    {
      message:
        "Une prévision non courante n'expose aucune valeur et porte un message.",
      path: ["jours"],
    },
  );

/** Paramètre de route `:id` d'une zone météo. */
export const schemaParametresZone = z.object({
  id: schemaIdentifiantReferentiel,
});

/**
 * Météo d'un tronçon à son heure estimée de passage (`SPEC-METEO-04`) : la
 * prévision du créneau commencé de sa zone, datée ; ou l'indisponibilité
 * motivée, sans aucune valeur.
 */
export const schemaMeteoPassage = z
  .object({
    zoneId: schemaIdentifiantReferentiel.nullable(),
    nomZone: schemaNom.nullable(),
    creneauIso: schemaDateHeureIso.nullable(),
    disponible: z.boolean(),
    ...formeMesuresHoraires,
    dateDonnee: schemaDateDonnee.nullable(),
    motifIndisponibilite: z.enum(MOTIFS_INDISPONIBILITE_METEO).nullable(),
  })
  .refine(
    (meteo) =>
      meteo.disponible
        ? meteo.dateDonnee !== null && meteo.motifIndisponibilite === null
        : meteo.motifIndisponibilite !== null && toutesMesuresAbsentes(meteo),
    {
      message:
        "Une météo disponible est datée ; une météo indisponible est motivée et sans valeur.",
    },
  );

/** Vigilance officielle d'une zone ou d'une commune, datée (`R-19`, `REQ-104`). */
export const schemaVigilance = z.object({
  zoneId: schemaIdentifiantReferentiel.nullable(),
  commune: schemaNom.nullable(),
  niveau: z.enum(NIVEAUX_VIGILANCE),
  phenomene: schemaNom.nullable(),
  majeure: z.boolean(),
  dateDonnee: schemaDateDonnee,
});

/**
 * Vigilances d'un secteur et leur fraîcheur. Source indisponible ou
 * périmée : un message le dit, l'absence de vigilance n'est jamais
 * présentée comme confirmée (`SPEC-METEO-06` cas limite 5).
 */
export const schemaEtatVigilances = z
  .object({
    zoneId: schemaIdentifiantReferentiel.nullable().optional(),
    nomZone: schemaNom.nullable().optional(),
    fraicheur: schemaFraicheur,
    vigilances: z.array(schemaVigilance),
    message: schemaMessage.nullable(),
    absenceConfirmee: z.boolean().optional(),
    dateMiseAJour: schemaDateHeureIso.nullable().optional(),
    panne: z.boolean().optional(),
  })
  .refine(
    (etat) =>
      etat.fraicheur.etat === ETAT_FRAICHEUR_COURANTE || etat.message !== null,
    {
      message: "Des vigilances non confirmées portent un message.",
      path: ["message"],
    },
  );

/** Alerte prioritaire affichée en cas de vigilance officielle majeure (`R-19`). */
export const schemaAlertePrioritaire = z.object({
  message: schemaMessage,
  vigilances: z.array(schemaVigilance).min(1),
});

/**
 * Secteur nommé par un message d'indisponibilité (`SPEC-METEO-06`) : zone par
 * son nom, sentier (et portion), ou spot. Hors découpage, aucun nom de zone.
 */
export const schemaSecteur = z.object({
  type: z.enum(TYPES_SECTEUR),
  id: schemaIdentifiantReferentiel.nullable(),
  nom: schemaNom,
  portion: schemaNom.nullable().default(null),
});

/**
 * Indisponibilité d'une donnée externe pour un secteur nommé, avec la date de
 * la dernière donnée connue si elle existe, jamais inventée (`R-07`).
 */
export const schemaIndisponibiliteSecteur = z.object({
  typeDonnee: z.enum(TYPES_DONNEE_EXTERNE),
  secteur: schemaSecteur,
  motif: z.enum(MOTIFS_INDISPONIBILITE_METEO),
  message: schemaMessage,
  derniereDonnee: schemaDateDonnee.nullable(),
});
