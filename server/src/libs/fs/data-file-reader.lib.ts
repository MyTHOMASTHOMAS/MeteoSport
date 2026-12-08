/**
 * [SRV-LIB-004] Lecture des fichiers de données de démarrage (découpage
 * météo, tables de règles, fichiers d'import, schéma XSD) rendus en
 * `unknown` (`SPEC-ARCH-03`, `SPEC-ARCH-05`, `SPEC-REF-04`, `ADR-003`,
 * `ADR-007`, `ADR-008`). Les chemins reçus sont déjà résolus par l'appelant
 * (le `cwd` ne se lit que dans `libs/env/`).
 *
 * @packageDocumentation
 */
import { readFile } from "node:fs/promises";

import type { LecteurDonneesDemarrage } from "../../types/file-store.types.js";

/** Partie « fichiers » du port `LecteurDonneesDemarrage`. */
export type LecteurFichiersDonnees = Pick<
  LecteurDonneesDemarrage,
  "lireFichierTexte" | "lireFichierJson"
>;

/**
 * Lit un fichier texte UTF-8.
 *
 * @param chemin - Chemin absolu ou déjà résolu du fichier.
 * @returns Le contenu texte.
 * @throws {Error} Si le fichier est absent ou illisible.
 */
export async function lireFichierTexte(chemin: string): Promise<string> {
  try {
    return await readFile(chemin, "utf8");
  } catch (cause) {
    const detail =
      cause instanceof Error ? cause.message : "lecture impossible";
    throw new Error(`Fichier illisible : ${chemin} (${detail})`, { cause });
  }
}

/**
 * Lit et analyse un fichier JSON.
 *
 * @param chemin - Chemin absolu ou déjà résolu du fichier.
 * @returns La valeur JSON analysée (`unknown`, à valider par Zod en amont).
 * @throws {Error} Si le fichier est absent, illisible ou si le JSON est invalide.
 */
export async function lireFichierJson(chemin: string): Promise<unknown> {
  const texte = await lireFichierTexte(chemin);
  try {
    return JSON.parse(texte) as unknown;
  } catch (cause) {
    const detail = cause instanceof Error ? cause.message : "JSON invalide";
    throw new Error(`JSON invalide : ${chemin} (${detail})`, { cause });
  }
}

/**
 * Crée le lecteur de fichiers de données injecté dans le service de
 * configuration et les CLI d'import.
 *
 * @returns Le lecteur de fichiers (objet figé).
 */
export function creerLecteurFichiersDonnees(): LecteurFichiersDonnees {
  return Object.freeze({ lireFichierTexte, lireFichierJson });
}
