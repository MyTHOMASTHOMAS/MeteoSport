/**
 * [SRV-LIB-027] Validation d'un document XML contre le schéma XSD GPX 1.1
 * embarqué, via `xmllint-wasm` (`SPEC-ARCH-03`, `SPEC-GPX-03`, `REQ-110`,
 * `ADR-010`, `ADR-011`). Le chemin du schéma est reçu par injection ; la
 * lecture disque est cantonnée à ce connecteur.
 *
 * @packageDocumentation
 */
import { readFile } from "node:fs/promises";

import { validateXML } from "xmllint-wasm";

import type {
  ResultatValidationXsdGpx,
  ValidateurXsdGpx,
} from "../../types/gpx-tools.types.js";

/** Options du validateur XSD GPX. */
export interface OptionsValidateurXsdGpx {
  /** Chemin absolu ou déjà résolu du fichier `gpx-1.1.xsd`. */
  readonly cheminSchema: string;
}

/**
 * Uniformise la charge utile d'erreurs de `xmllint-wasm` en liste.
 *
 * @param erreurs - Valeur brute (`errors`) renvoyée par le validateur.
 * @returns Une liste d'éléments d'erreur (éventuellement vide).
 */
function listerErreurs(erreurs: unknown): readonly unknown[] {
  if (erreurs === null || erreurs === undefined) {
    return [];
  }
  if (Array.isArray(erreurs)) {
    return erreurs;
  }
  return [erreurs];
}

/**
 * Normalise la liste d'écarts renvoyée par `xmllint-wasm`.
 *
 * @param erreurs - Valeurs brutes d'erreur.
 * @returns Les messages d'écart en chaînes.
 */
function normaliserEcarts(erreurs: readonly unknown[]): readonly string[] {
  return Object.freeze(
    erreurs.map((erreur) =>
      typeof erreur === "string" ? erreur : JSON.stringify(erreur),
    ),
  );
}

/**
 * Crée le validateur XSD GPX 1.1. Le schéma est chargé paresseusement au
 * premier appel de `valider` (aucun effet de bord à l'import ni à la création).
 *
 * @param options - Chemin du schéma embarqué dans le dépôt.
 * @returns Le validateur figé (`valider` asynchrone).
 */
export function creerValidateurXsdGpx(
  options: OptionsValidateurXsdGpx,
): ValidateurXsdGpx {
  let schemaCache: string | undefined;

  async function chargerSchema(): Promise<string> {
    if (schemaCache !== undefined) {
      return schemaCache;
    }
    try {
      schemaCache = await readFile(options.cheminSchema, "utf8");
      return schemaCache;
    } catch (cause) {
      const detail =
        cause instanceof Error ? cause.message : "lecture impossible";
      throw new Error(
        `Schéma XSD GPX illisible : ${options.cheminSchema} (${detail})`,
        { cause },
      );
    }
  }

  const valider = async (xml: string): Promise<ResultatValidationXsdGpx> => {
    const schema = await chargerSchema();
    const brut = await validateXML({
      xml: [{ fileName: "document.gpx", contents: xml }],
      schema: [{ fileName: "gpx-1.1.xsd", contents: schema }],
    });
    const ecarts = normaliserEcarts(listerErreurs(brut.errors));
    const isConforme = brut.valid === true && ecarts.length === 0;
    return Object.freeze({ isConforme, ecarts });
  };

  return Object.freeze({ valider });
}
