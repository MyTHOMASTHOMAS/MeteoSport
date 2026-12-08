/**
 * [SHD-SCH-009] Schémas de la pêche : demande de recommandation (créneau sur
 * place et point de départ), spots recommandés avec les critères qui les
 * expliquent, et prévisions d'un spot (météo de sa zone et données marines)
 * (`SPEC-PECHE-01` à `SPEC-PECHE-03`, `R-07`, `R-10`, `R-19`, `ADR-005`,
 * `ADR-008`).
 *
 * Aucune technique de pêche n'est distinguée (`SPEC-PECHE-02` AC-2) ; la
 * clarté de l'eau est toujours présentée comme une estimation (`R-10`).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  CRITERE_CLARTE,
  CRITERES_PECHE,
  STATUT_CRITERE_EVALUE,
  STATUT_CRITERE_RETIRE,
  STATUTS_CRITERE_PECHE,
  TENDANCES_MAREE,
} from "../constants/fishing.constants.js";
import {
  NIVEAUX_VERDICT,
  VERDICT_FAVORABLE,
} from "../constants/verdict.constants.js";
import { ETAT_FRAICHEUR_COURANTE } from "../constants/weather.constants.js";
import {
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaFraicheur,
  schemaIdentifiantReferentiel,
  schemaPointSaisi,
} from "./common.schema.js";
import { schemaPageSpot } from "./referential.schema.js";
import {
  schemaAlertePrioritaire,
  schemaEtatVigilances,
  schemaHeureLocale,
  schemaIndisponibiliteSecteur,
  schemaJourCivil,
  schemaPrevisionsZone,
} from "./weather.schema.js";

/** Durée maximale d'un créneau sur place : une journée (`R-18`). */
const DUREE_MAX_CRENEAU_MINUTES = 24 * 60;

/** Longueur maximale d'un libellé ou d'un message. */
const LONGUEUR_MAX_TEXTE = 2000;

/** Format `HH:MM` d'une heure locale de début. */
const FORMAT_HEURE_LOCALE = /^(?:[01]\d|2[0-3]):[0-5]\d$/u;

/** Message ou explication lisible. */
const schemaTexte = z.string().trim().min(1).max(LONGUEUR_MAX_TEXTE);

/**
 * Créneau sur place et point de départ (`SPEC-PECHE-01`). Sans heure de
 * début, le créneau commence à l'heure courante ; le trajet s'ajoute au
 * créneau, il n'en fait pas partie (AC-2). Toute date est ignorée (`R-18`).
 */
export const schemaDemandeRecommandation = z.object({
  depart: schemaPointSaisi,
  dureeMinutes: z
    .number({
      required_error: "La durée du créneau est obligatoire.",
      invalid_type_error: "La durée du créneau doit être un nombre.",
    })
    .int({ message: "La durée du créneau s'exprime en minutes entières." })
    .positive({
      message: "La durée du créneau doit être strictement positive.",
    })
    .max(DUREE_MAX_CRENEAU_MINUTES, {
      message: "Le créneau ne peut dépasser la journée.",
    }),
  heureDebut: z
    .string()
    .regex(FORMAT_HEURE_LOCALE, { message: "Heure de début invalide (HH:MM)." })
    .nullable()
    .default(null),
});

/** Créneau effectif, en heure de La Réunion, du jour même. */
export const schemaCreneau = z
  .object({
    debutIso: schemaDateHeureIso,
    finIso: schemaDateHeureIso,
  })
  .refine(
    (creneau) => Date.parse(creneau.debutIso) < Date.parse(creneau.finIso),
    {
      message: "La fin du créneau doit suivre son début.",
      path: ["finIso"],
    },
  );

/**
 * Évaluation d'un critère pour un spot : évalué (favorable ou non), non
 * évaluable faute de donnée à jour, ou retiré faute de source gratuite. Une
 * valeur affichée est toujours datée (`REQ-104`) ; la clarté est une
 * estimation (`R-10`).
 */
export const schemaEvaluationCritere = z
  .object({
    critere: z.enum(CRITERES_PECHE),
    statut: z.enum(STATUTS_CRITERE_PECHE),
    favorable: z.boolean().nullable(),
    valeur: schemaTexte.nullable(),
    estimation: z.boolean(),
    explication: schemaTexte,
    dateDonnee: schemaDateDonnee.nullable(),
  })
  .refine(
    (evaluation) =>
      evaluation.statut === STATUT_CRITERE_EVALUE ||
      (evaluation.favorable === null && evaluation.valeur === null),
    { message: "Un critère non évalué ne porte aucune valeur inventée." },
  )
  .refine(
    (evaluation) =>
      evaluation.critere !== CRITERE_CLARTE || evaluation.estimation,
    {
      message: "La clarté de l'eau est toujours une estimation.",
      path: ["estimation"],
    },
  )
  .refine(
    (evaluation) =>
      evaluation.valeur === null || evaluation.dateDonnee !== null,
    {
      message: "Une valeur externe affichée porte sa date.",
      path: ["dateDonnee"],
    },
  );

/**
 * Spot recommandé : page du spot (alertes en cours et invitation
 * réglementaire), distance au départ, rang, verdict, critères et alerte
 * prioritaire `R-19` (jamais favorable sous vigilance majeure).
 */
export const schemaSpotRecommande = schemaPageSpot
  .extend({
    distanceKm: z.number().finite().nonnegative(),
    rang: z.number().int().positive(),
    score: z.number().finite().nullable(),
    verdict: z.enum(NIVEAUX_VERDICT),
    criteres: z.array(schemaEvaluationCritere),
    alertePrioritaire: schemaAlertePrioritaire.nullable(),
  })
  .refine(
    (spot) =>
      spot.alertePrioritaire === null || spot.verdict !== VERDICT_FAVORABLE,
    {
      message: "Sous vigilance majeure, aucun spot n'est favorable.",
      path: ["verdict"],
    },
  );

/**
 * Recommandation de spots pour le jour même (`POST /api/peche/recommandation`) :
 * spots classés, critères retirés faute de source, vigilances,
 * indisponibilités par secteur, message si aucun spot n'est proposé.
 */
export const schemaRecommandationPeche = z
  .object({
    jour: schemaJourCivil,
    creneau: schemaCreneau,
    spots: z.array(schemaSpotRecommande),
    criteresRetires: z.array(z.enum(CRITERES_PECHE)),
    vigilances: schemaEtatVigilances,
    indisponibilites: z.array(schemaIndisponibiliteSecteur),
    message: schemaTexte.nullable(),
  })
  .refine(
    (recommandation) =>
      recommandation.spots.length > 0 || recommandation.message !== null,
    {
      message: "Sans spot proposé, un message explicite s'affiche.",
      path: ["message"],
    },
  )
  .refine(
    (recommandation) =>
      recommandation.spots.every((spot) =>
        spot.criteres.every(
          (evaluation) =>
            evaluation.statut !== STATUT_CRITERE_RETIRE ||
            recommandation.criteresRetires.includes(evaluation.critere),
        ),
      ),
    { message: "Tout critère retiré est signalé.", path: ["criteresRetires"] },
  );

/** Créneau horaire des données marines d'un spot ; valeur absente = `null`. */
export const schemaCreneauMarin = z.object({
  debutIso: schemaDateHeureIso,
  heureLocale: schemaHeureLocale,
  disponible: z.boolean(),
  houleM: z.number().finite().nonnegative().nullable(),
  mareeM: z.number().finite().nullable(),
  tendanceMaree: z.enum(TENDANCES_MAREE).nullable(),
});

/**
 * Données marines d'un spot : datées si courantes ; sinon aucun créneau et
 * un message nommant le spot (`SPEC-METEO-06`, `SPEC-METEO-03` cas limite 3).
 */
export const schemaDonneesMarines = z
  .object({
    fraicheur: schemaFraicheur,
    creneaux: z.array(schemaCreneauMarin),
    message: schemaTexte.nullable(),
  })
  .refine(
    (marines) =>
      marines.fraicheur.etat === ETAT_FRAICHEUR_COURANTE ||
      (marines.creneaux.length === 0 && marines.message !== null),
    {
      message: "Des données marines non courantes ne présentent aucune valeur.",
    },
  );

/**
 * Prévisions d'un spot (`SPEC-PECHE-03`) : météo de sa zone sur 3 jours, ou
 * indisponibilité hors découpage ; données marines ; vigilances et alerte
 * prioritaire `R-19`.
 */
export const schemaPrevisionsSpot = z
  .object({
    spotId: schemaIdentifiantReferentiel,
    meteo: schemaPrevisionsZone.nullable(),
    indisponibiliteMeteo: schemaIndisponibiliteSecteur.nullable(),
    marines: schemaDonneesMarines,
    vigilances: schemaEtatVigilances,
    alertePrioritaire: schemaAlertePrioritaire.nullable(),
  })
  .refine(
    (previsions) =>
      (previsions.meteo === null) !==
      (previsions.indisponibiliteMeteo === null),
    {
      message: "Le spot expose ses prévisions ou leur indisponibilité motivée.",
      path: ["meteo"],
    },
  );

/**
 * Page complète d'un spot (`GET /api/spots/:id`, `SPEC-PECHE-03`) : fiche du
 * référentiel et alertes, prévisions météo et marines datées, autorisation
 * d'une sortie favorable et dates des dernières données (`R-07`).
 */
export const schemaPageSpotComplete = schemaPageSpot.extend({
  previsions: schemaPrevisionsSpot,
  sortieFavorableAutorisee: z.boolean(),
  dateMiseAJourMeteo: schemaDateHeureIso.nullable(),
  dateMiseAJourMarines: schemaDateHeureIso.nullable(),
  dateMiseAJourVigilances: schemaDateHeureIso.nullable(),
});
