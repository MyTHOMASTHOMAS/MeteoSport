/**
 * Génération d'identifiants UUID v4 (`SPEC-ARCH-03`, MPD : pas de
 * `DEFAULT gen_random_uuid()`, attribution applicative).
 *
 * @pendingAudit Sous-module crypto pour les services P1 (historique
 * paramètres, etc.) ; à rattacher à l'inventaire `signature-server-libs.md`.
 *
 * @packageDocumentation
 */
import { createHash, randomBytes } from "node:crypto";

/**
 * Produit un UUID v4 (RFC 4122) à partir d'octets aléatoires sûrs.
 *
 * @returns L'identifiant au format canonique `8-4-4-4-12`.
 * @throws {Error} Si le générateur aléatoire renvoie un tampon incomplet.
 */
export function genererUuidV4(): string {
  const octets = randomBytes(16);
  const six = octets[6];
  const huit = octets[8];
  if (six === undefined || huit === undefined) {
    throw new Error("Génération UUID impossible : buffer incomplet.");
  }
  octets[6] = (six & 0x0f) | 0x40;
  octets[8] = (huit & 0x3f) | 0x80;
  const hex = octets.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Produit un UUID stable (forme version 5, SHA-1) dérivé d'un nom : le même
 * nom donne toujours le même identifiant, pour qu'une donnée reçue de
 * nouveau mette à jour la même ligne.
 *
 * @param nom - Texte d'origine (par exemple `source:identifiant`).
 * @returns L'identifiant au format canonique `8-4-4-4-12`.
 */
export function genererUuidStable(nom: string): string {
  const h = createHash("sha1").update(nom).digest("hex");
  const variante = (
    (Number.parseInt(h.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variante}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}
