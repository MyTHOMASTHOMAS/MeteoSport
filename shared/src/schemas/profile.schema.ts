/**
 * [SHD-SCH-003] Schémas du profil facultatif (âge, poids, taille, VMA), de ses
 * plages plausibles, du classement des sports favoris et du consentement aux
 * données de forme physique (`SPEC-AUTH-05`, `SPEC-AUTH-06`, `SPEC-AUTH-07`,
 * `ADR-004`).
 *
 * Les plages plausibles sont des paramètres réglables (`SPEC-ARCH-05`, MPD
 * `profil.plages_plausibles`) : aucune borne métier n'est écrite ici. Le schéma
 * de mise à jour du profil est construit à partir des plages lues par le
 * backend (`creerSchemaMiseAJourProfil`).
 *
 * @packageDocumentation
 */
import { z } from 'zod';

import { ACTIVITES } from '../constants/sport.constants.js';
import { schemaDateHeureIso } from './common.schema.js';

/** Données de forme physique du profil facultatif. */
export const schemaChampForme = z.enum(['age', 'poids', 'taille', 'vma']);

/** Libellés et unités des données de forme, utilisés dans les messages de refus. */
const LIBELLES_FORME = Object.freeze({
  age: Object.freeze({ libelle: "L'âge", unite: 'ans' }),
  poids: Object.freeze({ libelle: 'Le poids', unite: 'kg' }),
  taille: Object.freeze({ libelle: 'La taille', unite: 'cm' }),
  vma: Object.freeze({ libelle: 'La VMA', unite: 'km/h' }),
} as const);

/** Plage plausible d'une donnée de forme, bornes incluses (`SPEC-AUTH-06` cas limite 1). */
export const schemaPlage = z
  .object({
    basse: z.number().finite().positive(),
    haute: z.number().finite().positive(),
  })
  .refine((plage) => plage.basse <= plage.haute, {
    message: 'La borne basse doit être inférieure ou égale à la borne haute.',
  });

/** Plages plausibles des quatre données de forme (paramètre `REQ-016`). */
export const schemaPlagesPlausibles = z.object({
  age: schemaPlage,
  poids: schemaPlage,
  taille: schemaPlage,
  vma: schemaPlage,
});

/** Valeur stockée d'une donnée de forme : nombre positif, ou `null` si non renseignée. */
const schemaValeurFormeStockee = z.number().finite().positive().nullable();

/** Valeurs de forme telles qu'enregistrées (non arrondies, `null` = non renseignée). */
export const schemaValeursForme = z.object({
  age: z.number().int().positive().nullable(),
  poids: schemaValeurFormeStockee,
  taille: schemaValeurFormeStockee,
  vma: schemaValeurFormeStockee,
});

/**
 * Construit le schéma d'une saisie bornée d'une donnée de forme.
 *
 * @param champ - Donnée de forme visée.
 * @param plage - Plage plausible paramétrée, bornes incluses.
 * @returns Schéma acceptant un nombre dans la plage, `null` (effacement) ou l'absence.
 */
function creerSchemaSaisieForme(
  champ: z.infer<typeof schemaChampForme>,
  plage: Readonly<z.infer<typeof schemaPlage>>,
): z.ZodOptional<z.ZodNullable<z.ZodNumber>> {
  const { libelle, unite } = LIBELLES_FORME[champ];
  const messagePlage = `${libelle} doit se situer entre ${plage.basse} et ${plage.haute} ${unite} (bornes incluses).`;
  const base = z
    .number({ invalid_type_error: `${libelle} doit être un nombre.` })
    .finite({ message: `${libelle} doit être un nombre.` })
    .min(plage.basse, { message: messagePlage })
    .max(plage.haute, { message: messagePlage });
  const bornee =
    champ === 'age' ? base.int({ message: "Saisissez l'âge en nombre entier d'années." }) : base;
  return bornee.nullable().optional();
}

/**
 * Construit le schéma de mise à jour du profil (`PUT /api/moi/profil`) à
 * partir des plages plausibles paramétrées. Chaque donnée est facultative :
 * absente = inchangée, `null` = effacée (`SPEC-AUTH-06` AC-1, cas limite 4).
 *
 * @param plages - Plages plausibles lues du paramétrage, validées par `schemaPlagesPlausibles`.
 * @returns Schéma Zod de la demande, exigeant au moins une donnée de forme.
 * @throws {ZodError} Si `plages` ne respecte pas `schemaPlagesPlausibles`.
 */
export function creerSchemaMiseAJourProfil(
  plages: Readonly<z.infer<typeof schemaPlagesPlausibles>>,
) {
  const valides = schemaPlagesPlausibles.parse(plages);
  return z
    .object({
      age: creerSchemaSaisieForme('age', valides.age),
      poids: creerSchemaSaisieForme('poids', valides.poids),
      taille: creerSchemaSaisieForme('taille', valides.taille),
      vma: creerSchemaSaisieForme('vma', valides.vma),
    })
    .refine((demande) => schemaChampForme.options.some((champ) => demande[champ] !== undefined), {
      message: 'Indiquez au moins une donnée de forme à modifier.',
    });
}

/** Message de refus d'un classement des sports incomplet ou invalide (`SPEC-AUTH-01` cas limite 4). */
const MESSAGE_CLASSEMENT = `Le classement doit ordonner les ${ACTIVITES.length} sports favoris (trail et pêche), chacun à un rang distinct.`;

/**
 * Classement ordonné des sports favoris : le premier élément est au rang 1.
 * Les deux sports sont classés, chacun une seule fois (`SPEC-AUTH-07` AC-2).
 */
export const schemaClassementSports = z
  .array(z.enum(ACTIVITES, { errorMap: () => ({ message: MESSAGE_CLASSEMENT }) }), {
    required_error: MESSAGE_CLASSEMENT,
    invalid_type_error: MESSAGE_CLASSEMENT,
  })
  .length(ACTIVITES.length, { message: MESSAGE_CLASSEMENT })
  .refine((classement) => new Set(classement).size === classement.length, {
    message: MESSAGE_CLASSEMENT,
  });

/** Demande de modification du classement (`PUT /api/moi/classement`). */
export const schemaDemandeClassement = z.object({
  classementSports: schemaClassementSports,
});

/** Message de refus d'un choix de consentement absent ou invalide. */
const MESSAGE_CHOIX_CONSENTEMENT =
  'Indiquez explicitement votre choix de consentement aux données de forme physique.';

/** Choix explicite du consentement, jamais présumé (`SPEC-AUTH-05` cas limite 1). */
export const schemaChoixConsentement = z.boolean({
  required_error: MESSAGE_CHOIX_CONSENTEMENT,
  invalid_type_error: MESSAGE_CHOIX_CONSENTEMENT,
});

/**
 * Octroi du consentement depuis le profil (`PUT /api/moi/consentement`).
 * Le retrait passe par `DELETE /api/moi/consentement`.
 */
export const schemaDemandeConsentement = z.object({
  consentement: z.literal(true, {
    errorMap: () => ({
      message:
        "Le consentement s'accorde par un choix explicite ; son retrait se fait par la fonction de retrait.",
    }),
  }),
});

/** État courant du consentement : accordé, jamais accordé, ou retiré (`SPEC-AUTH-09`). */
export const schemaEtatConsentement = z.enum(['accorde', 'non_accorde', 'retire']);

/** Événement daté de l'historique du consentement (preuve, `SPEC-AUTH-05` cas limite 7). */
export const schemaEvenementConsentement = z.object({
  type: z.enum(['accord', 'retrait']),
  date: schemaDateHeureIso,
});

/** Historique chronologique du consentement. */
export const schemaHistoriqueConsentement = z.array(schemaEvenementConsentement);

/** Consentement du compte de la session (`GET /api/moi/consentement`). */
export const schemaConsentement = z
  .object({
    accorde: z.boolean(),
    etat: schemaEtatConsentement,
    historique: schemaHistoriqueConsentement,
  })
  .refine((consentement) => consentement.accorde === (consentement.etat === 'accorde'), {
    message: "L'indicateur d'accord doit refléter l'état du consentement.",
    path: ['accorde'],
  });

/**
 * Profil du compte de la session (`GET /api/moi/profil`) : valeurs saisies,
 * jamais remplacées par les valeurs par défaut, et liste des données pour
 * lesquelles une valeur par défaut s'applique aux calculs (`SPEC-AUTH-06` AC-3, AC-4).
 */
export const schemaProfil = schemaValeursForme
  .extend({
    consentementActif: z.boolean(),
    defautsAppliques: z.array(schemaChampForme),
    classementSports: schemaClassementSports,
    /** Palier de VMA appliqué aux calculs (`SPEC-CALC-02`, `ECR-CPT-05`). */
    niveauDeduit: z.object({ libelle: z.string(), vmaParDefaut: z.boolean() }).optional(),
    /** Plages acceptées en vigueur, affichées sous les champs (`ECR-CPT-04`). */
    plages: schemaPlagesPlausibles.optional(),
  })
  .refine(
    (profil) =>
      profil.consentementActif || schemaChampForme.options.every((champ) => profil[champ] === null),
    {
      message: 'Aucune donnée de forme sans consentement actif (R-13).',
    },
  );
