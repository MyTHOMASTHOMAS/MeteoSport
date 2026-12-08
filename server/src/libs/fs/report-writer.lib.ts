/**
 * [SRV-LIB-005] Écriture des rapports fichier (zones référencées mais
 * absentes au démarrage, compte rendu d'import) (`SPEC-ARCH-03`,
 * `SPEC-METEO-02` AC-5, `SPEC-REF-04`, `ADR-003`, `ADR-007`). Crée le dossier
 * parent si besoin. Aucune lecture de `process.cwd()` : le chemin est fourni
 * déjà résolu.
 *
 * @packageDocumentation
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import type {
  ContenuRapport,
  LecteurDonneesDemarrage,
} from "../../types/file-store.types.js";

/** Partie « rapports » du port `LecteurDonneesDemarrage`. */
export type EcrivainRapports = Pick<LecteurDonneesDemarrage, "ecrireRapport">;

/**
 * Sérialise le contenu d'un rapport : texte brut conservé, autre valeur en
 * JSON indenté avec saut de ligne final.
 *
 * @param contenu - Texte ou structure à écrire.
 * @returns Le corps du fichier.
 */
function serialiserRapport(contenu: ContenuRapport): string {
  if (typeof contenu === "string") {
    return contenu;
  }
  return `${JSON.stringify(contenu, null, 2)}\n`;
}

/**
 * Écrit un rapport sur le disque, en créant le dossier parent si nécessaire.
 *
 * @param chemin - Chemin absolu ou déjà résolu du fichier de rapport.
 * @param contenu - Contenu à écrire.
 * @returns Une promesse résolue lorsque l'écriture est terminée.
 * @throws {Error} Si le dossier ou le fichier ne peut pas être créé.
 */
export async function ecrireRapport(
  chemin: string,
  contenu: ContenuRapport,
): Promise<void> {
  try {
    await mkdir(dirname(chemin), { recursive: true });
    await writeFile(chemin, serialiserRapport(contenu), "utf8");
  } catch (cause) {
    const detail =
      cause instanceof Error ? cause.message : "écriture impossible";
    throw new Error(`Rapport non écrit : ${chemin} (${detail})`, { cause });
  }
}

/**
 * Crée l'écrivain de rapports injecté dans les services de démarrage et
 * d'import.
 *
 * @returns L'écrivain de rapports (objet figé).
 */
export function creerEcrivainRapports(): EcrivainRapports {
  return Object.freeze({ ecrireRapport });
}
