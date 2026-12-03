/**
 * [SRV-DOM-020] Règles de compte : attestation d'âge minimal (15 ans),
 * robustesse du mot de passe et refus de supprimer un compte portant le
 * rôle administrateur (`SPEC-AUTH-01`, `SPEC-AUTH-04`, `SPEC-AUTH-10`,
 * `ADR-004`).
 *
 * Moteur pur : aucun I/O, aucune horloge, aucun paramètre figé hors de la
 * constante d'âge imposée par `REQ-015`. La longueur minimale du mot de
 * passe est injectée (paramètre technique, `SPEC-AUTH-04` AC-4/AC-5).
 *
 * @packageDocumentation
 */
import {
  ROLE_ADMINISTRATEUR,
  type RoleCompte,
} from "@meteosport/shared/constants/role.constants.js";

import { echec, succes, type Resultat } from "../../utils/result.utils.js";

/** Âge minimal d'inscription en années civiles (`REQ-015`, MPD `attestation_15_ans`). */
export const AGE_MINIMAL_INSCRIPTION_ANS = 15 as const;

/** Motif de refus d'une attestation d'âge absente ou fausse (aligné `auth.schema.ts`). */
export const MESSAGE_ATTESTATION_AGE = `L'inscription est réservée aux personnes de ${AGE_MINIMAL_INSCRIPTION_ANS} ans ou plus : l'attestation est obligatoire.`;

/** Motif de refus d'auto-suppression d'un compte administrateur (`ADR-004`). */
export const MESSAGE_SUPPRESSION_ADMINISTRATEUR =
  "Un compte administrateur ne peut pas être supprimé ainsi. Retirez d'abord le rôle administrateur.";

/**
 * Construit le message de refus d'un mot de passe trop court.
 *
 * @param longueurMinimale - Longueur minimale paramétrée (≥ 1).
 * @returns Le message indiquant le critère de robustesse.
 * @throws {RangeError} Si la longueur minimale n'est pas un entier ≥ 1.
 */
export function messageRobustesseMotDePasse(longueurMinimale: number): string {
  validerLongueurMinimale(longueurMinimale);
  return `Le mot de passe doit contenir au moins ${longueurMinimale} caractères.`;
}

/**
 * Évalue l'attestation déclarative d'avoir au moins 15 ans.
 * Seule la valeur booléenne `true` est acceptée (`SPEC-AUTH-01` AC-3).
 *
 * @param attestation - Valeur saisie (`true`, `false`, absente ou autre).
 * @returns Succès si l'attestation est vraie, sinon le motif d'âge.
 */
export function evaluerAttestationAge(
  attestation: unknown,
): Resultat<true, string> {
  if (attestation === true) {
    return succes(true);
  }
  return echec(MESSAGE_ATTESTATION_AGE);
}

/**
 * Vérifie la robustesse d'un nouveau mot de passe (création, réinitialisation
 * ou changement) : longueur minimale paramétrée, sans autre contrainte
 * (`SPEC-AUTH-04` AC-5).
 *
 * @param motDePasse - Mot de passe candidat (non muté).
 * @param longueurMinimale - Longueur minimale injectée (≥ 1).
 * @returns Succès si conforme, sinon le motif indiquant le critère.
 * @throws {RangeError} Si `motDePasse` n'est pas une chaîne, ou si la longueur
 *   minimale n'est pas un entier ≥ 1.
 */
export function verifierRobustesseMotDePasse(
  motDePasse: string,
  longueurMinimale: number,
): Resultat<true, string> {
  if (typeof motDePasse !== "string") {
    throw new RangeError("motDePasse : chaîne attendue");
  }
  const message = messageRobustesseMotDePasse(longueurMinimale);
  if (motDePasse.length < longueurMinimale) {
    return echec(message);
  }
  return succes(true);
}

/**
 * Indique si la suppression en libre-service est autorisée pour un compte
 * portant les rôles donnés. Un compte qui inclut `administrateur` est refusé
 * (`SPEC-AUTH-10` cas limite 4, `ADR-004`, `CASE-AUTH-79`).
 *
 * @param roles - Rôles du compte (non mutés).
 * @returns Succès si la suppression est autorisée, sinon le motif explicite.
 * @throws {RangeError} Si `roles` n'est pas un tableau.
 */
export function autoriserSuppressionCompte(
  roles: readonly RoleCompte[],
): Resultat<true, string> {
  if (!Array.isArray(roles)) {
    throw new RangeError("roles : tableau attendu");
  }
  if (roles.includes(ROLE_ADMINISTRATEUR)) {
    return echec(MESSAGE_SUPPRESSION_ADMINISTRATEUR);
  }
  return succes(true);
}

/**
 * Contrôle qu'une longueur minimale de mot de passe est un entier ≥ 1.
 *
 * @param longueurMinimale - Valeur candidate.
 * @throws {RangeError} Si la valeur est invalide.
 */
function validerLongueurMinimale(longueurMinimale: number): void {
  if (
    typeof longueurMinimale !== "number" ||
    !Number.isInteger(longueurMinimale) ||
    longueurMinimale < 1
  ) {
    throw new RangeError(
      "longueurMinimale : entier strictement positif attendu",
    );
  }
}
