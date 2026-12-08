/**
 * [SHD-SCH-012] Schémas des éléments du référentiel interne et de leurs pages :
 * spot de pêche, point d'eau, état affiché d'un sentier, alertes en cours,
 * invitation réglementaire du littoral, pages sentier et spot
 * (`SPEC-REF-02`, `SPEC-REF-03`, `SPEC-TRAIL-08`, `SPEC-ADMIN-04`,
 * `SPEC-PECHE-03`, `ADR-002`).
 *
 * Un spot de pêche est une entité générique sans attribut de technique
 * (`SPEC-REF-02` cas limite 4) ; un point d'eau est toujours indicatif (`R-09`).
 * L'auteur et le motif d'un forçage (`R-08`) ne figurent sur aucune page.
 *
 * @packageDocumentation
 */
import { z } from 'zod';

import { ETATS_SENTIER } from '../constants/trail.constants.js';
import {
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaIdentifiantReferentiel,
  schemaLigneZ,
  schemaPositionReunion,
  schemaUuid,
} from './common.schema.js';

/** Longueur maximale d'un nom d'activité ou de point d'eau (MPD `VARCHAR(200)`). */
const LONGUEUR_MAX_NOM = 200;

/** Longueur maximale d'un nom de commune (MPD `spot_peche.commune VARCHAR(100)`). */
const LONGUEUR_MAX_COMMUNE = 100;

/** Longueur maximale d'une cotation de sentier (MPD `sentier.cotation VARCHAR(50)`). */
const LONGUEUR_MAX_COTATION = 50;

/** Nom d'un élément du référentiel. */
const schemaNom = z.string().trim().min(1).max(LONGUEUR_MAX_NOM);

/**
 * Texte de l'invitation à vérifier la réglementation locale sur place, portée
 * par les pages des spots du littoral concernés (`REQ-027`, contrainte 10).
 */
export const TEXTE_INVITATION_REGLEMENTATION_LOCALE =
  'Avant toute activité, vérifiez sur place la réglementation locale (Réserve naturelle marine, risque requin).' as const;

/** Spot de pêche : identifiant, nom, position précise et commune facultative (`SPEC-REF-02`). */
export const schemaSpot = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNom,
  position: schemaPositionReunion,
  commune: z.string().trim().min(1).max(LONGUEUR_MAX_COMMUNE).nullable().default(null),
});

/**
 * Point d'eau du référentiel, rattaché à au moins un sentier, toujours
 * marqué indicatif : `estIndicatif: false` est refusé, tout autre statut
 * prétendu (garanti, permanent) est retiré au passage du schéma (`R-09`).
 */
export const schemaPointEau = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNom.nullable().default(null),
  position: schemaPositionReunion,
  sentierIds: z
    .array(schemaIdentifiantReferentiel)
    .min(1, { message: "Un point d'eau est rattaché à au moins un sentier." }),
  sourceMajLe: z
    .union([z.string().date(), z.string().datetime({ offset: true })], {
      errorMap: () => ({
        message:
          'Date de mise à jour de la source invalide : AAAA-MM-JJ ou date ISO 8601 avec fuseau attendue.',
      }),
    })
    .nullable()
    .default(null),
  estIndicatif: z
    .literal(true, {
      errorMap: () => ({
        message: "Un point d'eau est toujours indicatif.",
      }),
    })
    .default(true),
});

/** Point d'eau canonique gelé en profondeur. */
type PointEauGele = Readonly<Omit<z.infer<typeof schemaPointEau>, 'position' | 'sentierIds'>> & {
  readonly position: Readonly<z.infer<typeof schemaPointEau>['position']>;
  readonly sentierIds: readonly string[];
};

/**
 * Construit un point d'eau canonique, gelé, à partir de données brutes du
 * référentiel : le marquage indicatif est imposé.
 *
 * @param brut - Données brutes non typées (ligne lue, enregistrement d'import).
 * @returns Le point d'eau validé, gelé en profondeur, toujours indicatif.
 * @throws {ZodError} Si les données sont invalides ou prétendent un statut non indicatif.
 */
export function mapperPointEau(brut: unknown): PointEauGele {
  const point = schemaPointEau.parse(brut);
  return Object.freeze({
    ...point,
    position: Object.freeze({ ...point.position }),
    sentierIds: Object.freeze([...point.sentierIds]),
  });
}

/** Alerte en cours telle qu'affichée à l'utilisateur, sans donnée d'administration. */
export const schemaAlerteAffichee = z.object({
  id: schemaUuid,
  contenu: z.string(),
  debut: schemaDateHeureIso,
  expireLe: schemaDateHeureIso.nullable(),
});

/** Alertes en cours rattachées à une activité. */
export const schemaAlertesAffichees = z.array(schemaAlerteAffichee);

/**
 * État d'un sentier tel qu'affiché : valeur et date de l'information.
 * Une date est absente seulement si aucune information n'existe (`R-07`).
 */
export const schemaEtatSentierAffiche = z.object({
  etat: z.enum(ETATS_SENTIER),
  miseAJour: schemaDateDonnee.nullable(),
  /**
   * Libellé indicatif de l'état (`R-02`, `R-07`), par exemple « aucune
   * information d'état — disponible par défaut » ; absent si non calculé.
   */
  libelle: z.string().optional(),
});

/** Page d'un sentier (`GET /api/sentiers/:id`, `SPEC-TRAIL-08`). */
export const schemaPageSentier = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNom,
  cotation: z.string().trim().min(1).max(LONGUEUR_MAX_COTATION),
  longueur: z.number().finite().nonnegative(),
  denivelePositif: z.number().finite().nonnegative(),
  deniveleNegatif: z.number().finite().nonnegative(),
  trace: schemaLigneZ,
  etat: schemaEtatSentierAffiche,
  pointsEau: z.array(schemaPointEau),
  alertes: schemaAlertesAffichees,
});

/** Repères de saisie trail (`GET /api/trail/reperes`, `ECR-TRAIL-01`). */
export const schemaReperesTrail = z.object({
  pointsAcces: z.array(schemaNom),
  parcoursPilotes: z.array(
    z.object({
      id: schemaIdentifiantReferentiel,
      nom: schemaNom,
      cotation: z.string().nullable(),
      depart: schemaNom.nullable(),
      arrivee: schemaNom.nullable(),
    }),
  ),
});

/**
 * Page d'un spot de pêche (`GET /api/spots/:id`) : le spot, ses alertes en
 * cours et, pour un spot du littoral concerné, l'invitation réglementaire.
 * Les prévisions du spot relèvent de `fishing.schema.ts`.
 */
export const schemaPageSpot = schemaSpot.extend({
  alertes: schemaAlertesAffichees,
  invitationReglementationLocale: z.literal(TEXTE_INVITATION_REGLEMENTATION_LOCALE).nullable(),
});
