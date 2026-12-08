/**
 * [SRV-LIB-023] Génération d'un jeton aléatoire d'au moins 128 bits et
 * calcul de son empreinte SHA-256 (`SPEC-ARCH-03`, `SPEC-AUTH-03`,
 * `SPEC-AUTH-04`, `REQ-114`, `ADR-004`). Le jeton en clair n'est jamais
 * stocké : seule l'empreinte hexadécimale (64 caractères) l'est.
 *
 * @packageDocumentation
 */
import { createHash, randomBytes } from "node:crypto";

import type {
  HacheurMotDePasse,
  JetonGenere,
} from "../../types/password-hasher.types.js";

/** Taille minimale d'un jeton aléatoire, en octets (128 bits). */
export const TAILLE_MIN_JETON_OCTETS = 16;

/** Partie « jetons » du port `HacheurMotDePasse`. */
export type GenerateurJeton = Pick<
  HacheurMotDePasse,
  "genererJeton" | "empreinteJeton"
>;

/**
 * Calcule l'empreinte SHA-256 hexadécimale d'un jeton.
 *
 * @param jeton - Jeton en clair (URL-safe).
 * @returns L'empreinte hexadécimale sur 64 caractères.
 */
export function empreinteSha256(jeton: string): string {
  return createHash("sha256").update(jeton, "utf8").digest("hex");
}

/**
 * Génère un jeton aléatoire URL-safe (`base64url`).
 *
 * @param tailleOctets - Nombre d'octets aléatoires (≥ 16).
 * @returns Le jeton encodé en `base64url`.
 * @throws {RangeError} Si la taille est inférieure à 16 octets.
 */
export function genererJetonAleatoire(tailleOctets: number): string {
  if (
    !Number.isInteger(tailleOctets) ||
    tailleOctets < TAILLE_MIN_JETON_OCTETS
  ) {
    throw new RangeError(
      `Taille de jeton invalide : au moins ${TAILLE_MIN_JETON_OCTETS} octets attendus.`,
    );
  }
  return randomBytes(tailleOctets).toString("base64url");
}

/**
 * Crée le générateur de jetons (réinitialisation de mot de passe).
 *
 * @param tailleOctets - Taille des jetons en octets (≥ 16 ; 32 recommandé).
 * @returns Le générateur figé (`genererJeton`, `empreinteJeton`).
 * @throws {RangeError} Si la taille est inférieure à 16 octets.
 */
export function creerGenerateurJeton(tailleOctets: number): GenerateurJeton {
  if (
    !Number.isInteger(tailleOctets) ||
    tailleOctets < TAILLE_MIN_JETON_OCTETS
  ) {
    throw new RangeError(
      `Taille de jeton invalide : au moins ${TAILLE_MIN_JETON_OCTETS} octets attendus.`,
    );
  }
  return Object.freeze({
    genererJeton: (): Promise<JetonGenere> => {
      const jeton = genererJetonAleatoire(tailleOctets);
      return Promise.resolve(
        Object.freeze({ jeton, empreinte: empreinteSha256(jeton) }),
      );
    },
    empreinteJeton: empreinteSha256,
  });
}
