/**
 * [SHD-SCH-006] Schéma d'un itinéraire trail : sentiers empruntés avec leur
 * état, leur cotation et leurs alertes en cours, tronçons et passages aller
 * et retour avec la météo à l'heure de passage, difficulté globale,
 * contraintes bloquantes, parcours proche et trajet conseillé. Chaque trajet
 * embarque ses résultats de calcul (`SHD-SCH-007`) (`SPEC-TRAIL-02` à
 * `SPEC-TRAIL-07`, `SPEC-METEO-04`, `ADR-007`).
 *
 * Réponse de `POST /api/trail/recherche`, `/suggestion`, `/ajustement` et
 * `/trajet-conseille`. L'auteur et le motif d'un forçage (`R-08`) n'y
 * figurent jamais.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  CONTRAINTES_BLOQUANTES,
  ETATS_SENTIER_SIGNALABLES,
  SENS_PASSAGE,
  TYPE_TRAJET_CONSEILLE,
  TYPES_SORTIE,
  TYPES_TRAJET,
} from "../constants/trail.constants.js";
import {
  schemaCoordonnee3d,
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaIdentifiantReferentiel,
} from "./common.schema.js";
import { schemaResultatsCalcul } from "./assessment.schema.js";
import {
  schemaAlertesAffichees,
  schemaEtatSentierAffiche,
} from "./referential.schema.js";
import { schemaJourCivil, schemaMeteoPassage } from "./weather.schema.js";

/** Mention accompagnant la difficulté globale d'un parcours (`SPEC-TRAIL-06` AC-1). */
export const MENTION_DIFFICULTE_DEDUITE = "difficulté déduite" as const;

/** Longueur maximale d'un nom ou d'une cotation (MPD `VARCHAR(200)`). */
const LONGUEUR_MAX_LIBELLE = 200;

/** Longueur maximale d'un message. */
const LONGUEUR_MAX_MESSAGE = 2000;

/** Libellé court. */
const schemaLibelle = z.string().trim().min(1).max(LONGUEUR_MAX_LIBELLE);

/** Message lisible. */
const schemaMessage = z.string().trim().min(1).max(LONGUEUR_MAX_MESSAGE);

/** Longueur, durée ou dénivelé positif ou nul. */
const schemaGrandeur = z.number().finite().nonnegative();

/** Coordonnée 2D `[longitude, latitude]` d'un point sans altitude connue. */
const schemaCoordonnee2d = z.tuple([
  z.number().finite().min(-180).max(180),
  z.number().finite().min(-90).max(90),
]);

/**
 * Géométrie d'un tronçon : l'altitude du référentiel quand elle existe,
 * jamais supposée sinon (`SPEC-CALC-01` cas limite 5, `SPEC-GPX-02` AC-3).
 */
export const schemaLigneTroncon = z.object({
  type: z.literal("LineString"),
  coordinates: z
    .array(z.union([schemaCoordonnee3d, schemaCoordonnee2d]))
    .min(2, { message: "Un tronçon compte au moins 2 points." }),
});

/**
 * Tronçon parcouru : portion d'un sentier dans une zone pendant un créneau
 * horaire, pour un passage aller ou retour, avec son heure estimée de
 * passage et sa météo (`SPEC-METEO-04` cas limite 6, `SPEC-CALC-01`).
 */
export const schemaTroncon = z.object({
  ordre: z.number().int().nonnegative(),
  sentierId: schemaIdentifiantReferentiel,
  sens: z.enum(SENS_PASSAGE),
  longueurM: schemaGrandeur,
  denivelePositifM: schemaGrandeur.nullable(),
  deniveleNegatifM: schemaGrandeur.nullable(),
  altitudeConnue: z.boolean(),
  heurePassage: schemaDateHeureIso.nullable(),
  dureeMinutes: schemaGrandeur.nullable(),
  meteo: schemaMeteoPassage,
  trace: schemaLigneTroncon,
});

/** Forçage en cours affiché sans auteur ni motif (`R-08`, `SPEC-TRAIL-05` AC-2). */
export const schemaForcageAffiche = z.object({
  etat: z.enum(ETATS_SENTIER_SIGNALABLES),
  depuis: schemaDateHeureIso,
});

/** Règle de sécurité citée par l'état d'un sentier. */
export const schemaRegleCitee = z.object({
  code: schemaLibelle,
  libelle: schemaLibelle,
  sens: z.enum(SENS_PASSAGE).nullable(),
  heurePassage: schemaDateHeureIso.nullable(),
  dateDonnee: schemaDateDonnee.nullable(),
});

/**
 * État d'un sentier emprunté (`SPEC-TRAIL-05`) : état et date, alerte
 * d'état, forçage, règles déclenchées ou non évaluables, invitation à
 * vérifier l'état quand il est inconnu ou sans aucune information.
 */
export const schemaEtatSentierItineraire = schemaEtatSentierAffiche.extend({
  libelle: schemaLibelle,
  aucuneInformation: z.boolean(),
  forcage: schemaForcageAffiche.nullable(),
  reglesDeclenchees: z.array(schemaRegleCitee),
  reglesNonEvaluables: z.array(schemaRegleCitee),
  alerte: schemaMessage.nullable(),
  message: schemaMessage.nullable(),
});

/** Sentier emprunté par un trajet, avec sa cotation officielle et ses alertes en cours. */
export const schemaSentierItineraire = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaLibelle,
  cotation: schemaLibelle.nullable(),
  estPilote: z.boolean(),
  passages: z.array(z.enum(SENS_PASSAGE)).min(1).max(SENS_PASSAGE.length),
  etat: schemaEtatSentierItineraire,
  alertes: schemaAlertesAffichees,
});

/**
 * Difficulté globale : cotation la plus élevée des sentiers cotés, mention
 * « difficulté déduite », sentiers sans cotation signalés ; « non
 * renseignée » (`null`) si aucun sentier n'est coté (`SPEC-TRAIL-06`).
 */
export const schemaDifficulte = z.object({
  cotationGlobale: schemaLibelle.nullable(),
  mention: z.literal(MENTION_DIFFICULTE_DEDUITE),
  sentiersSansCotation: z.array(schemaIdentifiantReferentiel),
});

/** Zone météo traversée par un trajet. */
export const schemaZoneTraversee = z.object({
  zoneId: schemaIdentifiantReferentiel,
  nomZone: schemaLibelle,
});

/**
 * Trajet (choisi, conseillé ou parcours proche) : sentiers, tronçons dans
 * l'ordre du parcours (aller puis retour), longueurs et dénivelés sur toute
 * la sortie, difficulté, zones traversées, avertissements non bloquants et
 * résultats de calcul.
 */
export const schemaTrajet = z.object({
  type: z.enum(TYPES_TRAJET),
  typeSortie: z.enum(TYPES_SORTIE),
  sentiers: z.array(schemaSentierItineraire).min(1),
  troncons: z.array(schemaTroncon).min(1),
  longueurTotaleM: schemaGrandeur,
  denivelePositifTotalM: schemaGrandeur.nullable(),
  deniveleNegatifTotalM: schemaGrandeur.nullable(),
  difficulte: schemaDifficulte,
  zones: z.array(schemaZoneTraversee),
  avertissements: z.array(schemaMessage),
  resultats: schemaResultatsCalcul,
});

/**
 * Contrainte bloquante nommée (`SPEC-TRAIL-03`) avec, le cas échéant, la
 * valeur nécessaire (dénivelé minimal, cotation minimale, distance proche).
 */
export const schemaContrainte = z.object({
  code: z.enum(CONTRAINTES_BLOQUANTES),
  message: schemaMessage,
  valeurNecessaire: z.union([z.number().finite(), schemaLibelle]).nullable(),
});

/**
 * Itinéraire d'une recherche : trajet choisi, ou contraintes bloquantes et
 * parcours proche éventuel ; trajet conseillé à côté quand un sentier du
 * panel pilote est désactivé, ou message indicatif (`SPEC-TRAIL-07`).
 */
export const schemaItineraire = z
  .object({
    jour: schemaJourCivil,
    heureDepart: schemaDateHeureIso,
    trajetChoisi: schemaTrajet.nullable(),
    contraintes: z.array(schemaContrainte),
    parcoursProche: schemaTrajet.nullable(),
    trajetConseille: schemaTrajet.nullable(),
    messageTrajetConseille: schemaMessage.nullable(),
  })
  .refine(
    (itineraire) => {
      const hasContrainte = itineraire.contraintes.length > 0;
      return (itineraire.trajetChoisi === null) === hasContrainte;
    },
    {
      message:
        "Sans trajet choisi, au moins une contrainte bloquante est nommée.",
      path: ["contraintes"],
    },
  )
  .refine(
    (itineraire) =>
      itineraire.trajetConseille === null ||
      itineraire.trajetConseille.type === TYPE_TRAJET_CONSEILLE,
    {
      message: "Le trajet conseillé est typé comme tel.",
      path: ["trajetConseille"],
    },
  );

/** Corps de réponse des routes de recherche trail. */
export const schemaReponseItineraire = z.object({
  itineraire: schemaItineraire,
});
