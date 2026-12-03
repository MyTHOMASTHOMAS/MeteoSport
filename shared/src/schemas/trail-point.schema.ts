/**
 * Point de départ ou d'arrivée d'une demande trail : formes admises (point
 * d'accès du référentiel ou point saisi à La Réunion), normalisation et
 * comparaison (`SPEC-TRAIL-01` cas limites 1, 2 et 6, contrainte 4).
 *
 * Sous-module de `trail-search.schema.ts` (`SHD-SCH-005`), extrait pour
 * respecter la limite de 300 lignes physiques (`SPEC-ARCH-07`).
 *
 * @pendingAudit decoupe-volumetrie-SHD-SCH-005-a-inscrire-dans-signature-shared
 * @packageDocumentation
 */
import { z } from "zod";

import {
  schemaIdentifiantReferentiel,
  schemaPointSaisi,
} from "./common.schema.js";

/** Point de recherche désigné par un point d'accès du référentiel. */
const schemaPointReference = z.object({
  type: z.literal("reference"),
  id: schemaIdentifiantReferentiel,
});

/** Point de recherche désigné par une position saisie à La Réunion. */
const schemaPointPosition = z.object({
  type: z.literal("position"),
  position: z.object({ lat: z.number(), lon: z.number() }),
  libelle: z.string().nullable(),
});

/** Point de recherche normalisé transmis au service. */
export const schemaPointRecherche = z.discriminatedUnion("type", [
  schemaPointReference,
  schemaPointPosition,
]);

/** Point de recherche normalisé. */
export type PointRecherche = z.infer<typeof schemaPointRecherche>;

/** Valeur brute d'un point : identifiant (ou libellé d'accès) ou point saisi. */
export const schemaPointBrut = z.union([
  schemaIdentifiantReferentiel,
  schemaPointSaisi,
]);

/** Valeur brute validée d'un point. */
export type PointBrut = z.infer<typeof schemaPointBrut>;

/**
 * Normalise un point : l'identifiant explicite prime, puis le point saisi,
 * puis la chaîne brute tenue pour un identifiant d'accès.
 *
 * @param id - Identifiant explicite (`departId`, `arriveeId`) éventuel.
 * @param brut - Valeur brute (`depart`, `arrivee`) éventuelle.
 * @returns Le point normalisé, ou `null` si aucun n'est renseigné.
 */
export function normaliserPoint(
  id: string | undefined,
  brut: Readonly<PointBrut> | undefined,
): PointRecherche | null {
  if (id !== undefined) {
    return { type: "reference", id };
  }
  if (brut === undefined) {
    return null;
  }
  if (typeof brut === "string") {
    return { type: "reference", id: brut };
  }
  return {
    type: "position",
    position: { lat: brut.latitude, lon: brut.longitude },
    libelle: brut.libelle,
  };
}

/**
 * Indique si deux points normalisés désignent le même lieu.
 *
 * @param a - Premier point.
 * @param b - Second point.
 * @returns `true` si même identifiant ou mêmes coordonnées.
 */
export function memePoint(
  a: Readonly<PointRecherche>,
  b: Readonly<PointRecherche>,
): boolean {
  if (a.type === "reference" && b.type === "reference") {
    return a.id === b.id;
  }
  if (a.type === "position" && b.type === "position") {
    return (
      a.position.lat === b.position.lat && a.position.lon === b.position.lon
    );
  }
  return false;
}
