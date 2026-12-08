/**
 * Fabriques de données de compte conformes aux schémas partagés : session
 * (`schemaSessionOuverte`), profil (`schemaProfil`) et consentement
 * (`schemaConsentement`). Chaque corps est validé par son schéma.
 */
import type { RoleCompte } from "@meteosport/shared/constants/role.constants.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import {
  ACTIVITE_PECHE,
  ACTIVITE_TRAIL,
} from "@meteosport/shared/constants/sport.constants.js";
import { schemaSessionOuverte } from "@meteosport/shared/schemas/auth.schema.js";
import {
  schemaConsentement,
  schemaProfil,
} from "@meteosport/shared/schemas/profile.schema.js";
import type { z } from "zod";

/** Donnée de forme du profil. */
export type ChampForme = "age" | "poids" | "taille" | "vma";

/**
 * Corps `GET /api/session` d'une session ouverte.
 *
 * @param identifiant - Adresse du compte.
 * @param roles - Rôles du compte (utilisateur par défaut).
 * @returns Session validée par le schéma partagé.
 */
export function creerSessionOuverte(
  identifiant: string,
  roles: readonly RoleCompte[] = [ROLE_UTILISATEUR],
): z.infer<typeof schemaSessionOuverte> {
  return schemaSessionOuverte.parse({ connecte: true, identifiant, roles });
}

/** Valeurs utiles au test pour un profil. */
export interface OptionsProfil {
  readonly consentementActif: boolean;
  readonly age?: number | null;
  readonly poids?: number | null;
  readonly taille?: number | null;
  readonly vma?: number | null;
}

/**
 * Corps `GET /api/moi/profil`. Les données sans valeur saisie sont listées
 * dans `defautsAppliques`, comme le fait le serveur (`SPEC-AUTH-06`).
 *
 * @param o - Consentement et valeurs saisies.
 * @returns Profil validé par le schéma partagé.
 */
export function creerProfil(o: OptionsProfil): z.infer<typeof schemaProfil> {
  const valeurs = {
    age: o.age ?? null,
    poids: o.poids ?? null,
    taille: o.taille ?? null,
    vma: o.vma ?? null,
  };
  const champs: readonly ChampForme[] = ["age", "poids", "taille", "vma"];
  return schemaProfil.parse({
    ...valeurs,
    consentementActif: o.consentementActif,
    defautsAppliques: champs.filter((c) => valeurs[c] === null),
    classementSports: [ACTIVITE_TRAIL, ACTIVITE_PECHE],
  });
}

/**
 * Corps `GET /api/moi/consentement`.
 *
 * @param etat - État courant du consentement.
 * @returns Consentement validé par le schéma partagé.
 */
export function creerConsentement(
  etat: "accorde" | "non_accorde" | "retire",
): z.infer<typeof schemaConsentement> {
  const historique =
    etat === "non_accorde"
      ? []
      : etat === "accorde"
        ? [{ type: "accord", date: "2027-01-10T08:00:00.000Z" }]
        : [
            { type: "accord", date: "2027-01-10T08:00:00.000Z" },
            { type: "retrait", date: "2027-01-12T08:00:00.000Z" },
          ];
  return schemaConsentement.parse({
    accorde: etat === "accorde",
    etat,
    historique,
  });
}
