/**
 * Cohérence d'import : unicité des identifiants et alias, panel / critères,
 * parcours et zones (`SPEC-REF-04`, `SPEC-REF-05`, `R-19`, `ADR-007`).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import {
  IDS_PARCOURS_PANEL_PILOTE,
  MOTIF_ALIAS_AMBIGU,
  MOTIF_ALIAS_EN_BASE,
  MOTIF_CRITERES_RESERVES_PANEL,
  MOTIF_DOUBLON,
  type AliasEnBase,
  type CritereImportBrut,
  type DetailRefusImport,
  type ParcoursPiloteImportBrut,
  type SentierImportBrut,
} from "./import-check.types.js";

/** Liste figée des identifiants de parcours autorisés (aucune collection mutable). */
const PANEL_IDS: readonly string[] = Object.freeze([
  ...IDS_PARCOURS_PANEL_PILOTE,
]);

/**
 * Lit les identifiants de sentiers d'un parcours (formes `sentierIds` / `sentiers`).
 *
 * @param parcours - Parcours candidat.
 * @returns La liste ordonnée, figée.
 */
export function lireSentierIdsParcours(
  parcours: Readonly<ParcoursPiloteImportBrut>,
): readonly string[] {
  return Object.freeze([...(parcours.sentierIds ?? parcours.sentiers ?? [])]);
}

/**
 * Indique si un identifiant de parcours appartient au panel fermé.
 *
 * @param id - Identifiant candidat.
 * @returns `true` s'il est l'un des 3 parcours autorisés.
 */
export function estIdParcoursPanel(id: string): boolean {
  return PANEL_IDS.includes(id);
}

/**
 * Collecte les sentiers du panel à partir des parcours et du marquage explicite.
 *
 * @param sentiers - Sentiers du fichier.
 * @param parcours - Parcours pilotes.
 * @returns Ensemble des identifiants panel.
 */
export function collecterIdsPanel(
  sentiers: readonly SentierImportBrut[],
  parcours: readonly ParcoursPiloteImportBrut[],
): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const p of parcours) {
    for (const sid of lireSentierIdsParcours(p)) {
      ids.add(sid);
    }
  }
  for (const s of sentiers) {
    if (s.estPanelPilote === true && typeof s.id === "string") {
      ids.add(s.id);
    }
  }
  return ids;
}

/**
 * Lit les critères portés par un sentier.
 *
 * @param sentier - Sentier candidat.
 * @returns La liste figée.
 */
export function lireCriteresSentier(
  sentier: Readonly<SentierImportBrut>,
): readonly CritereImportBrut[] {
  return Object.freeze([
    ...(sentier.criteres ?? sentier.criteresSecurite ?? []),
  ]);
}

/**
 * Détecte les identifiants dupliqués dans une liste (les deux occurrences).
 *
 * @param ids - Identifiants dans l'ordre du fichier.
 * @param type - Nature d'élément.
 * @returns Les refus « doublon ».
 */
export function refuserDoublonsIdentifiants(
  ids: readonly string[],
  type: string,
): readonly DetailRefusImport[] {
  const vus = new Map<string, number>();
  for (const id of ids) {
    vus.set(id, (vus.get(id) ?? 0) + 1);
  }
  const refuses: DetailRefusImport[] = [];
  for (const id of ids) {
    if ((vus.get(id) ?? 0) > 1) {
      refuses.push(Object.freeze({ id, motif: MOTIF_DOUBLON, type }));
    }
  }
  return Object.freeze(refuses);
}

/**
 * Indexe les alias du fichier ; signale les ambiguïtés (deux éléments).
 *
 * @param paires - Couples (alias, elementId).
 * @returns Refus d'alias + ensemble des alias ambigus.
 */
export function controlerAliasFichier(
  paires: readonly { readonly alias: string; readonly elementId: string }[],
): {
  readonly refuses: readonly DetailRefusImport[];
  readonly ambigus: ReadonlySet<string>;
} {
  const parAlias = new Map<string, string[]>();
  for (const paire of paires) {
    const liste = parAlias.get(paire.alias) ?? [];
    liste.push(paire.elementId);
    parAlias.set(paire.alias, liste);
  }
  const ambigus = new Set<string>();
  const refuses: DetailRefusImport[] = [];
  for (const [alias, porteurs] of parAlias) {
    const uniques = new Set(porteurs);
    if (uniques.size < 2) {
      continue;
    }
    ambigus.add(alias);
    for (const elementId of uniques) {
      refuses.push(
        Object.freeze({
          id: alias,
          motif: MOTIF_ALIAS_AMBIGU,
          type: `alias:${elementId}`,
        }),
      );
    }
  }
  return Object.freeze({
    refuses: Object.freeze(refuses),
    ambigus,
  });
}

/**
 * Refuse un alias entrant déjà porté en base par un autre élément.
 *
 * @param alias - Alias candidat.
 * @param elementId - Élément entrant.
 * @param aliasEnBase - Alias déjà connus.
 * @returns Le refus, ou `null`.
 */
export function motifAliasConflitBase(
  alias: string,
  elementId: string,
  aliasEnBase: readonly AliasEnBase[],
): DetailRefusImport | null {
  const existant = aliasEnBase.find((a) => a.alias === alias);
  if (existant === undefined) {
    return null;
  }
  if (existant.elementId === elementId) {
    return null;
  }
  return Object.freeze({
    id: alias,
    motif: MOTIF_ALIAS_EN_BASE,
    type: `alias:${elementId}`,
  });
}

/**
 * Refuse un sentier hors panel porteur de critères (`R-19`).
 *
 * @param sentier - Sentier candidat.
 * @param idsPanel - Identifiants panel dérivés.
 * @returns Le refus, ou `null`.
 */
export function motifCriteresHorsPanel(
  sentier: Readonly<SentierImportBrut>,
  idsPanel: ReadonlySet<string>,
): DetailRefusImport | null {
  const id = sentier.id;
  if (typeof id !== "string" || id.length === 0) {
    return null;
  }
  const criteres = lireCriteresSentier(sentier);
  if (criteres.length === 0) {
    return null;
  }
  const estPanel = sentier.estPanelPilote === true || idsPanel.has(id);
  if (estPanel) {
    return null;
  }
  return Object.freeze({
    id,
    motif: MOTIF_CRITERES_RESERVES_PANEL,
    type: "sentier",
  });
}

/**
 * Refuse un critère dont la zone dédiée est absente du découpage.
 *
 * @param critere - Critère.
 * @param sentierId - Sentier porteur.
 * @param zonesActives - Zones connues (`undefined` = pas de contrôle).
 * @returns Le refus, ou `null`.
 */
export function motifZoneCritereAbsente(
  critere: Readonly<CritereImportBrut>,
  sentierId: string,
  zonesActives: readonly string[] | undefined,
): DetailRefusImport | null {
  if (zonesActives === undefined) {
    return null;
  }
  const zoneId = critere.zoneId;
  if (zoneId === undefined || zoneId === null || zoneId === "") {
    return null;
  }
  if (zonesActives.includes(zoneId)) {
    return null;
  }
  return Object.freeze({
    id: typeof critere.id === "string" ? critere.id : sentierId,
    motif: `zone météo inexistante : ${zoneId}`,
    type: "critere",
  });
}

/**
 * Refuse un parcours qui référence un sentier absent.
 *
 * @param parcours - Parcours.
 * @param idsSentiersConnus - Sentiers du fichier + base.
 * @returns Le refus, ou `null`.
 */
export function motifParcoursSentierAbsent(
  parcours: Readonly<ParcoursPiloteImportBrut>,
  idsSentiersConnus: ReadonlySet<string>,
): DetailRefusImport | null {
  const id = parcours.id;
  if (typeof id !== "string") {
    return Object.freeze({
      id: "parcours",
      motif: "identifiant de parcours manquant",
      type: "parcours",
    });
  }
  for (const sid of lireSentierIdsParcours(parcours)) {
    if (!idsSentiersConnus.has(sid)) {
      return Object.freeze({
        id,
        motif: `sentier absent du référentiel : ${sid}`,
        type: "parcours",
      });
    }
  }
  return null;
}
