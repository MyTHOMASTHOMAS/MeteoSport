/**
 * Collectes de lot d'import : doublons, alias, index de jonctions
 * (`SPEC-REF-04`, `ADR-007`).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import { refuserDoublonsIdentifiants } from './import-check-coherence.helper.js';
import type {
  DetailRefusImport,
  JonctionImportBrute,
  SentierImportBrut,
  SpotImportBrut,
} from './import-check.types.js';

/**
 * Collecte les paires alias → élément depuis sentiers et spots du fichier.
 *
 * @param sentiers - Sentiers candidats.
 * @param spots - Spots candidats.
 * @returns Les paires figées.
 */
export function collecterPairesAlias(
  sentiers: readonly SentierImportBrut[],
  spots: readonly SpotImportBrut[],
): readonly { readonly alias: string; readonly elementId: string }[] {
  const paires: { alias: string; elementId: string }[] = [];
  const ajouter = (
    elementId: string,
    aliasSource: string | undefined,
    aliases: readonly string[] | undefined,
  ): void => {
    if (typeof aliasSource === 'string') {
      paires.push({ alias: aliasSource, elementId });
    }
    for (const a of aliases ?? []) {
      paires.push({ alias: a, elementId });
    }
  };
  for (const s of sentiers) {
    if (typeof s.id === 'string') {
      ajouter(s.id, s.aliasSource, s.aliases);
    }
  }
  for (const s of spots) {
    if (typeof s.id === 'string') {
      ajouter(s.id, s.aliasSource, s.aliases);
    }
  }
  return Object.freeze(paires);
}

/**
 * Indexe les jonctions du lot par identifiant.
 *
 * @param jonctions - Jonctions candidates.
 * @returns Map en lecture seule.
 */
export function indexerJonctions(
  jonctions: readonly JonctionImportBrute[],
): ReadonlyMap<string, JonctionImportBrute> {
  const map = new Map<string, JonctionImportBrute>();
  for (const j of jonctions) {
    if (typeof j.id === 'string') {
      map.set(j.id, j);
    }
  }
  return map;
}

/**
 * Identifiants déclarés en doublon dans une liste d'éléments.
 *
 * @param ids - Identifiants extraits.
 * @param type - Nature d'élément.
 * @returns Refus « doublon » + ensemble des ids concernés.
 */
export function collecterDoublons(
  ids: readonly string[],
  type: string,
): {
  readonly refuses: readonly DetailRefusImport[];
  readonly idsDupliques: ReadonlySet<string>;
} {
  const refuses = refuserDoublonsIdentifiants(ids, type);
  return Object.freeze({
    refuses,
    idsDupliques: new Set(refuses.map((r) => r.id)),
  });
}
