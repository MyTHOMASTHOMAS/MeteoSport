/**
 * [SHD-SCH-011] Schémas de la validation du tracé GPX : demande (tracé
 * affiché par la dernière recherche, confirmation explicite), issue de la
 * validation (validé ; confirmation requise avec rappel des alertes et du
 * verdict, état « inconnu » compris ; refusé avec trajet conseillé
 * recalculé) et état du tracé validé (`SPEC-GPX-01`, `R-02`, `R-11`,
 * `R-19`, `ADR-010`).
 *
 * Aucun identifiant de compte ni de tracé n'est lu dans la demande : le
 * tracé est celui de la session (`ADR-011` point 19).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  ETATS_SENTIER,
  ISSUE_VALIDATION_CONFIRMATION_REQUISE,
  ISSUE_VALIDATION_REFUSE,
  ISSUE_VALIDATION_VALIDE,
  TYPES_SORTIE,
  TYPES_TRAJET,
} from "../constants/trail.constants.js";
import { NIVEAUX_VERDICT } from "../constants/verdict.constants.js";
import {
  schemaDateHeureIso,
  schemaIdentifiantReferentiel,
} from "./common.schema.js";
import { schemaTrajet } from "./itinerary.schema.js";
import { schemaAlerteAffichee } from "./referential.schema.js";
import { schemaAlertePrioritaire } from "./weather.schema.js";

/** Longueur maximale d'un nom ou d'un message. */
const LONGUEUR_MAX_TEXTE = 2000;

/** Texte lisible. */
const schemaTexte = z.string().trim().min(1).max(LONGUEUR_MAX_TEXTE);

/**
 * Demande de validation (`POST /api/gpx/validation`) : type du tracé affiché
 * à valider et confirmation explicite après rappel (absente = non confirmée).
 */
export const schemaDemandeValidationTrace = z.object({
  type: z.enum(TYPES_TRAJET, {
    errorMap: () => ({ message: "Type de tracé à valider invalide." }),
  }),
  confirmation: z.boolean().optional().default(false),
});

/** Sentier rappelé avant confirmation : fermé, désactivé ou à état inconnu. */
export const schemaSentierRappele = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaTexte,
  etat: z.enum(ETATS_SENTIER),
});

/**
 * Rappel présenté avant confirmation (`SPEC-GPX-01` AC-3, AC-6) : verdict,
 * sentiers fermés ou désactivés, sentiers à état inconnu, alertes en cours
 * et alerte prioritaire `R-19`.
 */
export const schemaRappelValidation = z.object({
  verdict: z.enum(NIVEAUX_VERDICT),
  sentiersDesactives: z.array(schemaSentierRappele),
  sentiersEtatInconnu: z.array(schemaSentierRappele),
  alertes: z.array(schemaAlerteAffichee),
  alertePrioritaire: schemaAlertePrioritaire.nullable(),
  message: schemaTexte,
});

/**
 * État du tracé validé conservé en session : type, sortie, sentiers dans
 * l'ordre du parcours, nom du parcours (départ et arrivée) et instant de
 * validation. Aucune donnée personnelle ni temps estimé.
 */
export const schemaTraceValide = z.object({
  type: z.enum(TYPES_TRAJET),
  typeSortie: z.enum(TYPES_SORTIE),
  nomParcours: schemaTexte,
  sentierIds: z.array(schemaIdentifiantReferentiel).min(1),
  valideLe: schemaDateHeureIso,
});

/** Issue « validé » : le tracé peut être téléchargé, avertissements éventuels. */
const schemaIssueValide = z.object({
  issue: z.literal(ISSUE_VALIDATION_VALIDE),
  traceValide: schemaTraceValide,
  avertissements: z.array(schemaTexte),
});

/** Issue « confirmation requise » : rien n'est validé avant confirmation. */
const schemaIssueConfirmationRequise = z.object({
  issue: z.literal(ISSUE_VALIDATION_CONFIRMATION_REQUISE),
  rappel: schemaRappelValidation,
});

/**
 * Issue « refusé » : tracé non validable (trajet conseillé devenu
 * indisponible, aucun tracé proposé par la dernière recherche), avec le
 * trajet conseillé recalculé s'il existe.
 */
const schemaIssueRefuse = z.object({
  issue: z.literal(ISSUE_VALIDATION_REFUSE),
  message: schemaTexte,
  trajetConseilleRecalcule: schemaTrajet.nullable(),
});

/** Issue de la validation d'un tracé (réponse `200` de `POST /api/gpx/validation`). */
export const schemaIssueValidation = z.discriminatedUnion("issue", [
  schemaIssueValide,
  schemaIssueConfirmationRequise,
  schemaIssueRefuse,
]);
