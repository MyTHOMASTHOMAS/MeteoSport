/**
 * [SRV-CFG-003] Schéma GeoJSON du découpage météo (`SPEC-METEO-02`,
 * `REQ-108`, `ADR-003` points 6 à 8) : `FeatureCollection` dont chaque zone
 * porte un identifiant stable, un nom, un type (`commune`, `secteur_altitude`,
 * `station`), une emprise (`Polygon` ou `MultiPolygon`) dans l'emprise de La
 * Réunion et une plage d'altitude semi-ouverte `[altitudeMin ; altitudeMax[`
 * éventuelle (`null` ou absente : sans limite).
 *
 * Le schéma contrôle la forme de chaque zone et l'unicité des identifiants ;
 * le chevauchement (emprise **et** altitude) est un contrôle géométrique de
 * `domain/meteo/zone-overlap.engine.ts`, appelé par le service de
 * configuration (`SPEC-METEO-02` AC-3).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { EMPRISE_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import { TYPES_ZONE } from "@meteosport/shared/constants/weather.constants.js";
import { schemaMultiPolygone } from "@meteosport/shared/schemas/common.schema.js";

/** Longueur maximale d'un identifiant de zone (MPD `zone_id VARCHAR(50)`). */
export const LONGUEUR_MAX_IDENTIFIANT_ZONE = 50;

/** Longueur maximale du nom d'une zone. */
export const LONGUEUR_MAX_NOM_ZONE = 200;

/** Anneaux d'un polygone GeoJSON (anneau extérieur puis trous éventuels). */
const schemaAnneauxPolygone = schemaMultiPolygone.shape.coordinates.element;

/** Polygone GeoJSON. */
const schemaPolygone = z.object({
  type: z.literal("Polygon"),
  coordinates: schemaAnneauxPolygone,
});

/**
 * Indique si toutes les positions d'une liste d'anneaux sont dans l'emprise
 * de La Réunion (contrainte 4).
 *
 * @param anneaux - Anneaux du polygone.
 * @returns `true` si chaque position est dans l'emprise (bords inclus).
 */
function isPolygoneDansEmprise(
  anneaux: readonly (readonly (readonly number[])[])[],
): boolean {
  return anneaux.every((anneau) =>
    anneau.every(([longitude, latitude]) => {
      if (longitude === undefined || latitude === undefined) {
        return false;
      }
      return (
        longitude >= EMPRISE_REUNION.ouest &&
        longitude <= EMPRISE_REUNION.est &&
        latitude >= EMPRISE_REUNION.sud &&
        latitude <= EMPRISE_REUNION.nord
      );
    }),
  );
}

/** Emprise d'une zone : polygone ou multipolygone situé à La Réunion. */
const schemaEmpriseZone = z
  .discriminatedUnion("type", [schemaPolygone, schemaMultiPolygone])
  .refine(
    (geometrie) =>
      geometrie.type === "Polygon"
        ? isPolygoneDansEmprise(geometrie.coordinates)
        : geometrie.coordinates.every(isPolygoneDansEmprise),
    { message: "Emprise de zone hors de La Réunion." },
  );

/** Altitude limite facultative, en mètres (`null` : sans limite). */
const schemaAltitudeLimite = z
  .number({ invalid_type_error: "Altitude de zone invalide : nombre attendu." })
  .finite()
  .nullable()
  .optional();

/** Propriétés d'une zone météo. */
export const schemaProprietesZoneMeteo = z
  .object({
    identifiant: z
      .string({ required_error: "Identifiant de zone manquant." })
      .trim()
      .min(1, { message: "Identifiant de zone vide." })
      .max(LONGUEUR_MAX_IDENTIFIANT_ZONE, {
        message: "Identifiant de zone trop long.",
      }),
    nom: z
      .string({ required_error: "Nom de zone manquant." })
      .trim()
      .min(1, { message: "Nom de zone vide." })
      .max(LONGUEUR_MAX_NOM_ZONE, { message: "Nom de zone trop long." }),
    type: z.enum(TYPES_ZONE, {
      errorMap: () => ({
        message: `Type de zone invalide : ${TYPES_ZONE.join(", ")} attendu.`,
      }),
    }),
    altitudeMin: schemaAltitudeLimite,
    altitudeMax: schemaAltitudeLimite,
  })
  .refine(
    (zone) =>
      zone.altitudeMin === null ||
      zone.altitudeMin === undefined ||
      zone.altitudeMax === null ||
      zone.altitudeMax === undefined ||
      zone.altitudeMin < zone.altitudeMax,
    (zone) => ({
      message: `Zone « ${zone.identifiant} » : plage d'altitude vide ou inversée (altitude minimale >= altitude maximale).`,
      path: ["altitudeMin"],
    }),
  );

/** Zone du découpage météo (`Feature` GeoJSON). */
export const schemaZoneDecoupage = z
  .object({
    type: z.literal("Feature"),
    id: z.string().trim().min(1).optional(),
    properties: schemaProprietesZoneMeteo,
    geometry: schemaEmpriseZone,
  })
  .refine(
    (zone) => zone.id === undefined || zone.id === zone.properties.identifiant,
    (zone) => ({
      message: `Zone « ${zone.properties.identifiant} » : l'identifiant GeoJSON diffère de properties.identifiant.`,
      path: ["id"],
    }),
  );

/**
 * Découpage météo complet : au moins une zone, identifiants uniques.
 * Le motif d'un identifiant dupliqué nomme la zone.
 */
export const schemaDecoupageMeteo = z
  .object({
    type: z.literal("FeatureCollection"),
    features: z.array(schemaZoneDecoupage).min(1, {
      message: "Découpage météo vide : au moins une zone attendue.",
    }),
  })
  .superRefine((decoupage, contexte) => {
    const vus = new Set<string>();
    decoupage.features.forEach((zone, index) => {
      const identifiant = zone.properties.identifiant;
      if (vus.has(identifiant)) {
        contexte.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["features", index, "properties", "identifiant"],
          message: `Identifiant de zone dupliqué : « ${identifiant} ».`,
        });
      }
      vus.add(identifiant);
    });
  });

/** Découpage météo validé par le schéma. */
export type DecoupageMeteoValide = z.infer<typeof schemaDecoupageMeteo>;
