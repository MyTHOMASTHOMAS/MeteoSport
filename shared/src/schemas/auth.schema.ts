/**
 * [SHD-SCH-002] Schémas d'authentification : inscription, connexion,
 * réinitialisation et changement du mot de passe, confirmation de suppression
 * du compte, état de session (`SPEC-AUTH-01..04`, `SPEC-AUTH-10`,
 * `SPEC-AUTH-11`, `ADR-004`).
 *
 * La longueur minimale du mot de passe est un paramètre technique
 * (`ADR-003`, `ADR-004`, `SPEC-AUTH-04` AC-4) : les schémas qui contrôlent
 * la robustesse sont construits à partir des règles lues par le backend.
 * Les saisies du mot de passe actuel (connexion, confirmation) ne vérifient
 * jamais la robustesse : elles sont seulement non vides.
 *
 * @packageDocumentation
 */
import { z } from 'zod';

import { ROLES_COMPTE } from '../constants/role.constants.js';
import { schemaChoixConsentement, schemaClassementSports } from './profile.schema.js';

/** Longueur maximale d'une adresse électronique (MPD `compte.email VARCHAR(254)`). */
const LONGUEUR_MAX_IDENTIFIANT = 254;

/** Borne technique d'une saisie de mot de passe (coût de hachage maîtrisé). */
const LONGUEUR_MAX_MOT_DE_PASSE = 1024;

/** Borne technique d'un jeton de réinitialisation transmis dans le lien. */
const LONGUEUR_MAX_JETON = 512;

/** Message de refus d'un identifiant invalide. */
const MESSAGE_IDENTIFIANT = "L'identifiant doit être une adresse électronique valide.";

/** Message de refus d'un mot de passe absent. */
const MESSAGE_MOT_DE_PASSE_REQUIS = 'Le mot de passe est obligatoire.';

/** Identifiant du compte : adresse électronique, non modifiable en v1 (`SPEC-AUTH-01`). */
export const schemaIdentifiantCompte = z
  .string({
    required_error: MESSAGE_IDENTIFIANT,
    invalid_type_error: MESSAGE_IDENTIFIANT,
  })
  .trim()
  .min(1, { message: MESSAGE_IDENTIFIANT })
  .max(LONGUEUR_MAX_IDENTIFIANT, { message: MESSAGE_IDENTIFIANT })
  .email({ message: MESSAGE_IDENTIFIANT });

/** Mot de passe saisi pour s'authentifier ou confirmer une action : non vide, jamais réécrit. */
export const schemaMotDePasseSaisi = z
  .string({
    required_error: MESSAGE_MOT_DE_PASSE_REQUIS,
    invalid_type_error: MESSAGE_MOT_DE_PASSE_REQUIS,
  })
  .min(1, { message: MESSAGE_MOT_DE_PASSE_REQUIS })
  .max(LONGUEUR_MAX_MOT_DE_PASSE, {
    message: 'Le mot de passe est trop long.',
  });

/** Règles de robustesse du mot de passe, issues du paramétrage technique (`SPEC-AUTH-04`). */
export const schemaReglesMotDePasse = z.object({
  longueurMinimale: z.number().int().min(1).max(LONGUEUR_MAX_MOT_DE_PASSE),
});

/**
 * Construit le schéma d'un nouveau mot de passe conforme à la règle de
 * robustesse (inscription, réinitialisation, changement).
 *
 * @param regles - Règles de robustesse paramétrées.
 * @returns Schéma refusant un mot de passe trop court avec un message indiquant le critère.
 * @throws {ZodError} Si `regles` ne respecte pas `schemaReglesMotDePasse`.
 */
export function creerSchemaMotDePasseRobuste(
  regles: Readonly<z.infer<typeof schemaReglesMotDePasse>>,
): z.ZodString {
  const { longueurMinimale } = schemaReglesMotDePasse.parse(regles);
  const messageRobustesse = `Le mot de passe doit contenir au moins ${longueurMinimale} caractères.`;
  return z
    .string({
      required_error: messageRobustesse,
      invalid_type_error: messageRobustesse,
    })
    .min(longueurMinimale, { message: messageRobustesse })
    .max(LONGUEUR_MAX_MOT_DE_PASSE, {
      message: 'Le mot de passe est trop long.',
    });
}

/** Attestation déclarative d'avoir 15 ans ou plus, obligatoire (`REQ-015`). */
const schemaAttestationAge = z.literal(true, {
  errorMap: () => ({
    message:
      "L'inscription est réservée aux personnes de 15 ans ou plus : l'attestation est obligatoire.",
  }),
});

/** Acceptation des conditions générales d'utilisation, obligatoire (`SPEC-AUTH-01` AC-2). */
const schemaAcceptationCgu = z.literal(true, {
  errorMap: () => ({
    message: "L'acceptation des conditions générales d'utilisation (CGU) est obligatoire.",
  }),
});

/**
 * Construit le schéma de la demande d'inscription (`POST /api/auth/inscription`) :
 * identifiant, mot de passe robuste, attestation d'âge, acceptation des CGU,
 * choix explicite du consentement et classement des deux sports.
 *
 * @param regles - Règles de robustesse du mot de passe.
 * @returns Schéma Zod de la demande d'inscription.
 * @throws {ZodError} Si `regles` ne respecte pas `schemaReglesMotDePasse`.
 */
export function creerSchemaInscription(regles: Readonly<z.infer<typeof schemaReglesMotDePasse>>) {
  return z.object({
    identifiant: schemaIdentifiantCompte,
    motDePasse: creerSchemaMotDePasseRobuste(regles),
    attestationAge: schemaAttestationAge,
    acceptationCgu: schemaAcceptationCgu,
    consentement: schemaChoixConsentement,
    classementSports: schemaClassementSports,
  });
}

/** Demande de connexion (`POST /api/auth/connexion`). */
export const schemaConnexion = z.object({
  identifiant: schemaIdentifiantCompte,
  motDePasse: schemaMotDePasseSaisi,
});

/** Demande d'un lien de réinitialisation (`POST /api/auth/reinitialisation`). */
export const schemaDemandeReinitialisation = z.object({
  identifiant: schemaIdentifiantCompte,
});

/** Message de refus d'un lien illisible, inconnu, expiré ou déjà utilisé. */
export const MESSAGE_LIEN_REINITIALISATION_INVALIDE =
  'Lien de réinitialisation invalide ou expiré : refaites une demande.';

const MESSAGE_JETON = MESSAGE_LIEN_REINITIALISATION_INVALIDE;

/** Jeton de réinitialisation transmis par le lien (base64url). */
export const schemaJetonReinitialisation = z
  .string({ required_error: MESSAGE_JETON, invalid_type_error: MESSAGE_JETON })
  .min(1, { message: MESSAGE_JETON })
  .max(LONGUEUR_MAX_JETON, { message: MESSAGE_JETON })
  .regex(/^[A-Za-z0-9_-]+$/, { message: MESSAGE_JETON });

/**
 * Construit le schéma de confirmation d'une réinitialisation
 * (`POST /api/auth/reinitialisation/confirmation`) : jeton, nouveau mot de
 * passe robuste et, s'il est fourni, sa ressaisie de contrôle (`motDePasse`).
 *
 * @param regles - Règles de robustesse du mot de passe.
 * @returns Schéma Zod refusant une ressaisie différente du nouveau mot de passe.
 * @throws {ZodError} Si `regles` ne respecte pas `schemaReglesMotDePasse`.
 */
export function creerSchemaConfirmationReinitialisation(
  regles: Readonly<z.infer<typeof schemaReglesMotDePasse>>,
) {
  return z
    .object({
      jeton: schemaJetonReinitialisation,
      nouveauMotDePasse: creerSchemaMotDePasseRobuste(regles),
      motDePasse: schemaMotDePasseSaisi.optional(),
    })
    .refine(
      (demande) =>
        demande.motDePasse === undefined || demande.motDePasse === demande.nouveauMotDePasse,
      {
        message: 'La ressaisie ne correspond pas au nouveau mot de passe.',
        path: ['motDePasse'],
      },
    );
}

/**
 * Construit le schéma du changement de mot de passe en session
 * (`PUT /api/moi/mot-de-passe`, `SPEC-AUTH-11`).
 *
 * @param regles - Règles de robustesse du mot de passe.
 * @returns Schéma Zod : mot de passe actuel non vide et nouveau mot de passe robuste.
 * @throws {ZodError} Si `regles` ne respecte pas `schemaReglesMotDePasse`.
 */
export function creerSchemaChangementMotDePasse(
  regles: Readonly<z.infer<typeof schemaReglesMotDePasse>>,
) {
  return z.object({
    motDePasseActuel: schemaMotDePasseSaisi,
    nouveauMotDePasse: creerSchemaMotDePasseRobuste(regles),
  });
}

/** Confirmation de la suppression du compte par ressaisie du mot de passe (`SPEC-AUTH-10`). */
export const schemaConfirmationSuppression = z.object({
  motDePasse: schemaMotDePasseSaisi,
});

/** Session absente : ni identifiant ni rôle (`GET /api/session` renvoie `200`). */
export const schemaSessionAbsente = z.object({
  connecte: z.literal(false),
  identifiant: z.null(),
  roles: z.array(z.enum(ROLES_COMPTE)).length(0),
});

/** Session ouverte : identifiant du compte et rôles relus en base à chaque requête. */
export const schemaSessionOuverte = z.object({
  connecte: z.literal(true),
  identifiant: schemaIdentifiantCompte,
  roles: z
    .array(z.enum(ROLES_COMPTE))
    .min(1)
    .refine((roles) => new Set(roles).size === roles.length, {
      message: 'Rôle en double.',
    }),
});

/** État de session : réponse de `GET /api/session`. */
export const schemaEtatSession = z.discriminatedUnion('connecte', [
  schemaSessionAbsente,
  schemaSessionOuverte,
]);

/** Réponse d'une inscription ou d'une connexion réussie : la session ouverte. */
export const schemaReponseConnexion = schemaSessionOuverte;
