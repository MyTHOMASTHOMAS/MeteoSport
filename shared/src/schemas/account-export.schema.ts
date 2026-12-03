/**
 * [SHD-SCH-004] Format JSON de l'export des données personnelles
 * (`GET /api/moi/export`, `SPEC-AUTH-09`, `ADR-004` « Export JSON »).
 *
 * L'export est construit champ par champ à partir de cette liste explicite :
 * tout champ non déclaré (haché du mot de passe, jeton, compteur d'échecs…)
 * est retiré au passage du schéma (`SPEC-AUTH-09` AC-2). Une donnée absente
 * vaut `null`, jamais une valeur par défaut (AC-3). Dates ISO 8601, clés en
 * français lisibles.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { schemaIdentifiantCompte } from "./auth.schema.js";
import { schemaDateHeureIso } from "./common.schema.js";
import {
  schemaChampForme,
  schemaClassementSports,
  schemaEtatConsentement,
  schemaHistoriqueConsentement,
  schemaValeursForme,
} from "./profile.schema.js";

/** Version du format d'export, incrémentée à toute évolution de la liste des champs. */
export const VERSION_FORMAT_EXPORT = "1" as const;

/** Bloc du consentement : état courant et historique daté des accords et retraits. */
export const schemaExportConsentement = z
  .object({
    etat: schemaEtatConsentement,
    historique: schemaHistoriqueConsentement,
  })
  .refine(
    (consentement) =>
      consentement.etat !== "non_accorde" ||
      consentement.historique.length === 0,
    {
      message: "Un consentement jamais accordé n'a pas d'historique.",
      path: ["historique"],
    },
  );

/** Fichier JSON d'export des données personnelles du compte de la session. */
export const schemaExportCompte = z
  .object({
    versionFormat: z.literal(VERSION_FORMAT_EXPORT),
    identifiant: schemaIdentifiantCompte,
    dateInscription: schemaDateHeureIso,
    attestationAge: z.boolean(),
    versionCgu: z.string().min(1).max(20),
    dateAcceptationCgu: schemaDateHeureIso,
    consentement: schemaExportConsentement,
    donneesForme: schemaValeursForme,
    classementSports: schemaClassementSports,
  })
  .refine(
    (exportCompte) =>
      exportCompte.consentement.etat === "accorde" ||
      schemaChampForme.options.every(
        (champ) => exportCompte.donneesForme[champ] === null,
      ),
    {
      message: "Aucune donnée de forme sans consentement en cours (R-13).",
      path: ["donneesForme"],
    },
  );
