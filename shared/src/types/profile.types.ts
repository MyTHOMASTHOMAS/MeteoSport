/**
 * [SHD-TYP-003] Types dérivés de `profile.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  creerSchemaMiseAJourProfil,
  schemaChampForme,
  schemaChoixConsentement,
  schemaClassementSports,
  schemaConsentement,
  schemaDemandeClassement,
  schemaDemandeConsentement,
  schemaEtatConsentement,
  schemaEvenementConsentement,
  schemaHistoriqueConsentement,
  schemaPlage,
  schemaPlagesPlausibles,
  schemaProfil,
  schemaValeursForme,
} from "../schemas/profile.schema.js";

/** Donnée de forme physique. */
export type ChampForme = z.infer<typeof schemaChampForme>;

/** Plage plausible, bornes incluses. */
export type Plage = z.infer<typeof schemaPlage>;

/** Plages plausibles des quatre données de forme. */
export type PlagesPlausibles = z.infer<typeof schemaPlagesPlausibles>;

/** Valeurs de forme enregistrées (`null` = non renseignée). */
export type ValeursForme = z.infer<typeof schemaValeursForme>;

/** Demande de mise à jour du profil validée. */
export type DemandeMiseAJourProfil = z.infer<
  ReturnType<typeof creerSchemaMiseAJourProfil>
>;

/** Classement ordonné des sports favoris. */
export type ClassementSports = z.infer<typeof schemaClassementSports>;

/** Demande de modification du classement. */
export type DemandeClassement = z.infer<typeof schemaDemandeClassement>;

/** Choix explicite du consentement à l'inscription. */
export type ChoixConsentement = z.infer<typeof schemaChoixConsentement>;

/** Demande d'octroi du consentement. */
export type DemandeConsentement = z.infer<typeof schemaDemandeConsentement>;

/** État courant du consentement. */
export type EtatConsentement = z.infer<typeof schemaEtatConsentement>;

/** Événement daté de l'historique du consentement. */
export type EvenementConsentement = z.infer<typeof schemaEvenementConsentement>;

/** Historique du consentement. */
export type HistoriqueConsentement = z.infer<
  typeof schemaHistoriqueConsentement
>;

/** Consentement du compte de la session. */
export type Consentement = z.infer<typeof schemaConsentement>;

/** Profil du compte de la session. */
export type Profil = z.infer<typeof schemaProfil>;
