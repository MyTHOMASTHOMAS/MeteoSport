/**
 * Contrôle des jonctions d'import : présence et distance au tracé
 * (`ADR-007`, tolérance `ADR-003`).
 *
 * @pendingAudit Sous-module extrait de `import-check.engine.ts` (SRV-DOM-017)
 * pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à inscrire à
 * l'inventaire de `signature-server-domain.md`.
 *
 * @packageDocumentation
 */
import type { Coordonnee3d } from "@meteosport/shared/types/common.types.js";

import type { PointAltitude } from "../geo/index.js";

import {
  distanceAuTrace,
  normaliserPosition,
  type PositionNormalisee,
} from "./import-check-geometry.helper.js";
import type {
  DetailRefusImport,
  JonctionImportBrute,
  SentierImportBrut,
} from "./import-check.types.js";

/**
 * Motif si une jonction n'est pas située sur le tracé à la tolérance près.
 *
 * @param position - Position de la jonction.
 * @param trace - Tracé du sentier qui la cite.
 * @param toleranceMetres - Tolérance paramétrée.
 * @returns Le motif, ou `null` si conforme.
 */
export function motifJonctionHorsTrace(
  position: Readonly<PositionNormalisee>,
  trace: readonly Coordonnee3d[] | readonly PointAltitude[],
  toleranceMetres: number,
): string | null {
  const distance = distanceAuTrace(position, trace);
  if (distance === null || distance > toleranceMetres) {
    return "jonction hors du tracé";
  }
  return null;
}

/**
 * Collecte les identifiants de jonction cités par un sentier.
 *
 * @param sentier - Sentier candidat.
 * @returns Identifiants uniques figés.
 */
export function lireJonctionIdsSentier(
  sentier: Readonly<SentierImportBrut>,
): readonly string[] {
  const ids: string[] = [...(sentier.jonctionIds ?? [])];
  if (typeof sentier.jonctionDepartId === "string") {
    ids.push(sentier.jonctionDepartId);
  }
  if (typeof sentier.jonctionArriveeId === "string") {
    ids.push(sentier.jonctionArriveeId);
  }
  return Object.freeze([...new Set(ids)]);
}

/**
 * Refuse un sentier dont une jonction citée est absente ou hors tracé.
 *
 * @param sentier - Sentier (tracé connu).
 * @param trace - Tracé 3D du sentier.
 * @param jonctionsParId - Jonctions du lot indexées.
 * @param toleranceMetres - Tolérance paramétrée ; `undefined` = pas de contrôle.
 * @returns Le refus, ou `null`.
 */
export function motifJonctionSentierInvalide(
  sentier: Readonly<SentierImportBrut>,
  trace: NonNullable<SentierImportBrut["trace"]>,
  jonctionsParId: ReadonlyMap<string, JonctionImportBrute>,
  toleranceMetres: number | undefined,
): DetailRefusImport | null {
  if (typeof toleranceMetres !== "number") {
    return null;
  }
  const sentierId = typeof sentier.id === "string" ? sentier.id : "sentier";
  for (const jonctionId of lireJonctionIdsSentier(sentier)) {
    const jonction = jonctionsParId.get(jonctionId);
    if (jonction === undefined) {
      return Object.freeze({
        id: sentierId,
        motif: `jonction absente : ${jonctionId}`,
        type: "jonction",
      });
    }
    const position = normaliserPosition(jonction.position);
    if (position === null) {
      return Object.freeze({
        id: sentierId,
        motif: `position de jonction manquante : ${jonctionId}`,
        type: "jonction",
      });
    }
    const motif = motifJonctionHorsTrace(position, trace, toleranceMetres);
    if (motif !== null) {
      return Object.freeze({
        id: sentierId,
        motif: `${motif} : ${jonctionId}`,
        type: "jonction",
      });
    }
  }
  return null;
}
