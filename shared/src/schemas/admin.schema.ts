/**
 * [SHD-SCH-013] Schémas de l'espace d'administration : forçage de l'état d'un
 * sentier, alertes rattachées à des activités précises, lecture et
 * modification motivée des paramètres (`SPEC-ADMIN-02`, `SPEC-ADMIN-03`,
 * `ADR-003`, `ADR-004`).
 *
 * Les demandes d'administration sont strictes : toute clé non prévue (par
 * exemple un secteur géographique global, `SPEC-ADMIN-03` cas limite 4) est
 * refusée. La partie « paramètres » est conditionnelle au point ouvert A-01
 * (option C d'`ADR-003`).
 *
 * @packageDocumentation
 */
import { z } from 'zod';

import { ETATS_SENTIER_SIGNALABLES } from '../constants/trail.constants.js';
import { schemaDateHeureIso, schemaUuid, schemaValeurJson } from './common.schema.js';

/** Longueur maximale d'un motif (MPD `forcage_etat.motif`, `historique_parametre.motif`). */
const LONGUEUR_MAX_MOTIF = 500;

/** Longueur maximale du contenu d'une alerte. */
const LONGUEUR_MAX_CONTENU_ALERTE = 2000;

/** Longueur maximale d'une clé de paramètre (MPD `parametre.cle VARCHAR(100)`). */
const LONGUEUR_MAX_CLE_PARAMETRE = 100;

/** Motif obligatoire d'une action d'administration journalisée (`R-08`). */
const schemaMotif = z
  .string({
    required_error: 'Le motif est obligatoire.',
    invalid_type_error: 'Le motif est obligatoire.',
  })
  .trim()
  .min(1, { message: 'Le motif est obligatoire.' })
  .max(LONGUEUR_MAX_MOTIF, { message: 'Le motif est trop long.' });

/** Échéance : date ISO 8601, ou `null` pour une durée sans limite. */
const schemaEcheance = schemaDateHeureIso.nullable();

/**
 * Demande de forçage de l'état d'un sentier (`PUT /api/admin/sentiers/:id/forcage`) :
 * état posé, échéance ou sans limite, motif (`R-08`).
 */
export const schemaDemandeForcage = z
  .object({
    etat: z.enum(ETATS_SENTIER_SIGNALABLES, {
      errorMap: () => ({
        message: "L'état forcé doit être « ouvert » ou « ferme ».",
      }),
    }),
    expireLe: schemaEcheance,
    motif: schemaMotif,
  })
  .strict();

/** Forçage enregistré, tel que lu par l'administration (auteur et motif internes). */
export const schemaForcage = z.object({
  id: schemaUuid,
  sentierId: schemaUuid,
  etat: z.enum(ETATS_SENTIER_SIGNALABLES),
  poseLe: schemaDateHeureIso,
  expireLe: schemaEcheance,
  retireLe: schemaDateHeureIso.nullable(),
  motif: z.string(),
  auteurId: schemaUuid.nullable(),
});

/** Historique des forçages d'un sentier (`GET /api/admin/sentiers/:id/forcage`). */
export const schemaListeForcages = z.object({
  forcages: z.array(schemaForcage),
});

/** Sentiers et spots présentés à l'administration (`GET /api/admin/activites`). */
export const schemaActivitesAdmin = z.object({
  sentiers: z.array(
    z.object({
      id: schemaUuid,
      nom: z.string().min(1),
      cotation: z.string(),
      panelPilote: z.boolean(),
      etatRecu: z
        .object({
          etat: z.enum(ETATS_SENTIER_SIGNALABLES),
          source: z.string(),
          majLe: schemaDateHeureIso,
        })
        .nullable(),
      forcage: schemaForcage.nullable(),
    }),
  ),
  spots: z.array(
    z.object({ id: schemaUuid, nom: z.string().min(1), commune: z.string().nullable() }),
  ),
});

/** Activités précises rattachées à une alerte, choisies une par une (`R-11`). */
const schemaActivitesRattachees = z
  .array(schemaUuid, {
    required_error: 'Une alerte est rattachée à au moins une activité.',
    invalid_type_error: 'Une alerte est rattachée à au moins une activité.',
  })
  .min(1, { message: 'Une alerte est rattachée à au moins une activité.' })
  .refine((ids) => new Set(ids).size === ids.length, {
    message: "Une activité ne peut être rattachée qu'une fois.",
  });

/**
 * Demande de création ou de modification d'une alerte
 * (`POST /api/admin/alertes`, `PUT /api/admin/alertes/:id`).
 * Le début vaut l'instant de la demande s'il est omis.
 */
export const schemaDemandeAlerte = z
  .object({
    activiteIds: schemaActivitesRattachees,
    expireLe: schemaEcheance,
    debut: schemaDateHeureIso.optional(),
    contenu: z
      .string()
      .trim()
      .max(LONGUEUR_MAX_CONTENU_ALERTE, {
        message: "Le contenu de l'alerte est trop long.",
      })
      .default(''),
  })
  .strict()
  .refine(
    (demande) =>
      demande.debut === undefined ||
      demande.expireLe === null ||
      Date.parse(demande.expireLe) > Date.parse(demande.debut),
    {
      message: "L'échéance doit suivre le début de l'alerte.",
      path: ['expireLe'],
    },
  );

/** Alerte telle que lue par l'administration. */
export const schemaAlerteAdmin = z.object({
  id: schemaUuid,
  debut: schemaDateHeureIso,
  expireLe: schemaEcheance,
  retireLe: schemaDateHeureIso.nullable(),
  contenu: z.string(),
  activiteIds: z.array(schemaUuid).min(1),
});

/** Liste des alertes (`GET /api/admin/alertes`). */
export const schemaListeAlertesAdmin = z.object({
  alertes: z.array(schemaAlerteAdmin),
});

/** Domaines des paramètres métier (contrainte MPD `parametre_domaine_ck`). */
export const schemaDomaineParametre = z.enum(['CALC', 'GPX', 'METEO', 'TRAIL', 'AUTH']);

/** Clé d'un paramètre métier. */
const schemaCleParametre = z.string().trim().min(1).max(LONGUEUR_MAX_CLE_PARAMETRE);

/** Paramètre métier tel que lu par l'administration (conditionnel A-01). */
export const schemaParametre = z
  .object({
    cle: schemaCleParametre,
    domaine: schemaDomaineParametre,
    valeur: schemaValeurJson,
    unite: z.string().max(20).nullable(),
    borneMin: z.number().finite().nullable(),
    borneMax: z.number().finite().nullable(),
    libelle: z.string().min(1).max(200),
  })
  .refine(
    (parametre) =>
      parametre.borneMin === null ||
      parametre.borneMax === null ||
      parametre.borneMax >= parametre.borneMin,
    { message: 'Bornes du paramètre incohérentes.', path: ['borneMax'] },
  );

/** Liste des paramètres (`GET /api/admin/parametres`, conditionnel A-01). */
export const schemaListeParametres = z.object({
  parametres: z.array(schemaParametre),
});

/** Demande de modification motivée d'un paramètre (`PUT /api/admin/parametres`, conditionnel A-01). */
export const schemaDemandeModificationParametre = z
  .object({
    cle: schemaCleParametre,
    valeur: schemaValeurJson,
    motif: schemaMotif,
  })
  .strict();
