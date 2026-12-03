/**
 * [SHD-TYP-002] Types dérivés de `auth.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  creerSchemaChangementMotDePasse,
  creerSchemaConfirmationReinitialisation,
  creerSchemaInscription,
  schemaConfirmationSuppression,
  schemaConnexion,
  schemaDemandeReinitialisation,
  schemaEtatSession,
  schemaIdentifiantCompte,
  schemaReglesMotDePasse,
  schemaReponseConnexion,
  schemaSessionAbsente,
  schemaSessionOuverte,
} from "../schemas/auth.schema.js";

/** Identifiant du compte (adresse électronique). */
export type IdentifiantCompte = z.infer<typeof schemaIdentifiantCompte>;

/** Règles de robustesse du mot de passe. */
export type ReglesMotDePasse = z.infer<typeof schemaReglesMotDePasse>;

/** Demande d'inscription validée. */
export type DemandeInscription = z.infer<
  ReturnType<typeof creerSchemaInscription>
>;

/** Demande de connexion validée. */
export type DemandeConnexion = z.infer<typeof schemaConnexion>;

/** Demande d'un lien de réinitialisation. */
export type DemandeReinitialisation = z.infer<
  typeof schemaDemandeReinitialisation
>;

/** Confirmation d'une réinitialisation par jeton. */
export type ConfirmationReinitialisation = z.infer<
  ReturnType<typeof creerSchemaConfirmationReinitialisation>
>;

/** Changement du mot de passe en session. */
export type DemandeChangementMotDePasse = z.infer<
  ReturnType<typeof creerSchemaChangementMotDePasse>
>;

/** Confirmation de la suppression du compte. */
export type ConfirmationSuppression = z.infer<
  typeof schemaConfirmationSuppression
>;

/** Session absente. */
export type SessionAbsente = z.infer<typeof schemaSessionAbsente>;

/** Session ouverte. */
export type SessionOuverte = z.infer<typeof schemaSessionOuverte>;

/** État de session renvoyé par `GET /api/session`. */
export type EtatSession = z.infer<typeof schemaEtatSession>;

/** Réponse d'une inscription ou d'une connexion réussie. */
export type ReponseConnexion = z.infer<typeof schemaReponseConnexion>;
