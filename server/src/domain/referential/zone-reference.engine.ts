/**
 * [SRV-DOM-018] Liste des spots et critères du panel pilote qui désignent
 * une zone absente du découpage météo actif (`SPEC-REF-05` cas limite 6,
 * `SPEC-REF-02` cas limite 6, `R-07`, `ADR-003`).
 *
 * Moteur pur : aucune I/O, aucune horloge, aucune invention de zone.
 *
 * @packageDocumentation
 */
import { lireCriteresSentier } from "./import-check-coherence.helper.js";
import type {
  CritereImportBrut,
  SentierImportBrut,
  SpotImportBrut,
} from "./import-check.types.js";

/** Référence invalide à une zone absente du découpage. */
export interface ReferenceZoneAbsente {
  /** Identifiant de la zone absente. */
  readonly zoneId: string;
  /** Sentier porteur du critère, si applicable. */
  readonly sentierId?: string;
  /** Critère en cause, si applicable. */
  readonly critereId?: string;
  /** Spot porteur du secteur de pluie, si applicable. */
  readonly spotId?: string;
}

/** Entrée du vérificateur de références de zones. */
export interface EntreeReferencesZones {
  /** Sentiers (critères éventuellement embarqués). */
  readonly sentiers?: readonly SentierImportBrut[];
  /** Critères fournis à part. */
  readonly criteres?: readonly CritereImportBrut[];
  /** Spots (secteur de pluie). */
  readonly spots?: readonly SpotImportBrut[];
  /** Identifiants des zones du découpage actif. */
  readonly zonesActives: readonly string[];
}

/**
 * Indique si une zone est absente du découpage (non nulle et hors liste).
 *
 * @param zoneId - Zone candidate.
 * @param zonesActives - Découpage actif.
 * @returns `true` si la référence est invalide.
 */
function zoneAbsente(
  zoneId: string | null | undefined,
  zonesActives: readonly string[],
): zoneId is string {
  if (zoneId === undefined || zoneId === null || zoneId === "") {
    return false;
  }
  return !zonesActives.includes(zoneId);
}

/**
 * Ajoute une référence critère → zone absente.
 *
 * @param accumulateur - Liste mutable locale.
 * @param critere - Critère.
 * @param sentierId - Sentier porteur.
 * @param zonesActives - Découpage.
 */
function collecterCritere(
  accumulateur: ReferenceZoneAbsente[],
  critere: Readonly<CritereImportBrut>,
  sentierId: string | undefined,
  zonesActives: readonly string[],
): void {
  const zoneId = critere.zoneId;
  if (!zoneAbsente(zoneId, zonesActives)) {
    return;
  }
  accumulateur.push(
    Object.freeze({
      zoneId,
      sentierId:
        typeof critere.sentierId === "string" ? critere.sentierId : sentierId,
      critereId: typeof critere.id === "string" ? critere.id : undefined,
    }),
  );
}

/**
 * Collecte les références de zones absentes portées par les critères de sentiers.
 *
 * @param sentiers - Sentiers candidats.
 * @param zonesActives - Identifiants des zones actives.
 * @param criteresVus - Ensemble des critères déjà vus.
 * @param resultats - Accumulateur des références absentes.
 */
function collecterZonesSentiers(
  sentiers: readonly NonNullable<EntreeReferencesZones["sentiers"]>[number][],
  zonesActives: ReadonlySet<string>,
  criteresVus: Set<string>,
  resultats: ReferenceZoneAbsente[],
): void {
  for (const sentier of sentiers) {
    const sentierId = typeof sentier.id === "string" ? sentier.id : undefined;
    for (const critere of lireCriteresSentier(sentier)) {
      if (typeof critere.id === "string") {
        criteresVus.add(critere.id);
      }
      collecterCritere(resultats, critere, sentierId, zonesActives);
    }
  }
}

/**
 * Liste les références de zones absentes du découpage (critères et spots).
 * Un `secteurPluieId` / `zoneId` à `null` est légitime et n'est pas signalé.
 *
 * @param entree - Sentiers, critères, spots et zones actives.
 * @returns Les références invalides à signaler à l'équipe.
 */
export function listerReferencesZonesAbsentes(
  entree: Readonly<EntreeReferencesZones>,
): readonly ReferenceZoneAbsente[] {
  const zonesActives = entree.zonesActives;
  const resultats: ReferenceZoneAbsente[] = [];
  const criteresVus = new Set<string>();

  collecterZonesSentiers(
    entree.sentiers ?? [],
    zonesActives,
    criteresVus,
    resultats,
  );

  for (const critere of entree.criteres ?? []) {
    if (typeof critere.id === "string" && criteresVus.has(critere.id)) {
      continue;
    }
    const sentierId =
      typeof critere.sentierId === "string" ? critere.sentierId : undefined;
    collecterCritere(resultats, critere, sentierId, zonesActives);
  }

  for (const spot of entree.spots ?? []) {
    const zoneId = spot.secteurPluieZoneId ?? spot.secteurPluieId;
    if (!zoneAbsente(zoneId, zonesActives)) {
      continue;
    }
    resultats.push(
      Object.freeze({
        zoneId,
        spotId: typeof spot.id === "string" ? spot.id : undefined,
      }),
    );
  }

  return Object.freeze(resultats);
}
