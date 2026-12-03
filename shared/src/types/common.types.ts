/**
 * [SHD-TYP-001] Types dérivés de `common.schema.ts` (`SPEC-ARCH-01` AC-5).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */
import type { z } from "zod";

import type {
  schemaCoordonnee3d,
  schemaCorpsErreur,
  schemaCorpsMessage,
  schemaDateDonnee,
  schemaDateHeureIso,
  schemaFraicheur,
  schemaIdentifiantReferentiel,
  schemaLigneZ,
  schemaMultiPolygone,
  schemaPointSaisi,
  schemaPointZ,
  schemaPositionReunion,
  schemaPositionWgs84,
  schemaUuid,
  schemaValeurJson,
} from "../schemas/common.schema.js";

/** Identifiant technique UUID. */
export type Uuid = z.infer<typeof schemaUuid>;

/** Identifiant d'un élément de référentiel. */
export type IdentifiantReferentiel = z.infer<
  typeof schemaIdentifiantReferentiel
>;

/** Date et heure ISO 8601 avec fuseau. */
export type DateHeureIso = z.infer<typeof schemaDateHeureIso>;

/** Position WGS 84. */
export type PositionWgs84 = z.infer<typeof schemaPositionWgs84>;

/** Position WGS 84 située à La Réunion. */
export type PositionReunion = z.infer<typeof schemaPositionReunion>;

/** Coordonnée GeoJSON `[longitude, latitude, altitude]`. */
export type Coordonnee3d = z.infer<typeof schemaCoordonnee3d>;

/** Point GeoJSON à altitude. */
export type PointZ = z.infer<typeof schemaPointZ>;

/** Ligne GeoJSON à altitude. */
export type LigneZ = z.infer<typeof schemaLigneZ>;

/** Multipolygone GeoJSON. */
export type MultiPolygone = z.infer<typeof schemaMultiPolygone>;

/** Corps porteur d'un message. */
export type CorpsMessage = z.infer<typeof schemaCorpsMessage>;

/** Corps unique d'une erreur de l'API. */
export type CorpsErreur = z.infer<typeof schemaCorpsErreur>;

/** Date d'une donnée externe et sa nature. */
export type DateDonnee = z.infer<typeof schemaDateDonnee>;

/** État de fraîcheur d'une donnée externe. */
export type Fraicheur = z.infer<typeof schemaFraicheur>;

/** Valeur JSON quelconque. */
export type ValeurJson = z.infer<typeof schemaValeurJson>;

/** Point saisi par l'utilisateur, situé à La Réunion. */
export type PointSaisi = z.infer<typeof schemaPointSaisi>;
