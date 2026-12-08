/**
 * [SRV-CFG-004] Schémas des fichiers d'import des référentiels
 * (`SPEC-REF-04`, `ADR-007`) : jonctions, sentiers (`LineString` à altitude),
 * spots de pêche, points d'eau, parcours pilotes et retraits.
 *
 * Les schémas vérifient la **forme** de chaque élément ; les contrôles de
 * cohérence (doublons, territoire, jonctions communes, panel pilote fermé,
 * critères réservés au panel, zones existantes, alias uniques) sont faits par
 * `domain/referential/import-check.engine.ts`. Le fichier est validé en deux
 * temps : la structure générale (`schemaFichierImportReferentiels`), puis
 * chaque élément séparément, pour refuser un élément sans bloquer les autres
 * (`ADR-007` : refus motivé élément par élément). Les critères de sécurité
 * d'un sentier sont gardés bruts ici et validés élément par élément par le
 * schéma de critère de `rule-tables.config.ts`.
 *
 * Un spot de pêche est une entité générique sans attribut de technique
 * (`SPEC-REF-02` cas limite 4) : toute clé non déclarée est retirée.
 *
 * @packageDocumentation
 */
import { z } from "zod";

import {
  schemaIdentifiantReferentiel,
  schemaLigneZ,
  schemaPositionReunion,
} from "@meteosport/shared/schemas/common.schema.js";

/** Longueur maximale d'un nom (MPD `activite.nom`, `parcours_pilote.nom` : `VARCHAR(200)`). */
export const LONGUEUR_MAX_NOM_IMPORT = 200;

/** Longueur maximale d'une cotation officielle (MPD `sentier.cotation VARCHAR(50)`). */
export const LONGUEUR_MAX_COTATION_IMPORT = 50;

/** Longueur maximale d'une commune (MPD `spot_peche.commune VARCHAR(100)`). */
export const LONGUEUR_MAX_COMMUNE_IMPORT = 100;

/** Longueur maximale d'un alias de source (MPD `alias_source.alias VARCHAR(100)`). */
export const LONGUEUR_MAX_ALIAS_IMPORT = 100;

/** Longueur maximale d'un identifiant de zone (MPD `VARCHAR(50)`). */
export const LONGUEUR_MAX_ZONE_IMPORT = 50;

/** Natures d'élément pouvant être retirées par un import (`ADR-007`). */
export const TYPES_ELEMENT_RETIRABLE = [
  "sentier",
  "jonction",
  "point_eau",
  "spot",
  "parcours",
] as const;

/** Nom obligatoire d'un élément importé. */
const schemaNomImport = z
  .string({ required_error: "Nom manquant." })
  .trim()
  .min(1, { message: "Nom vide." })
  .max(LONGUEUR_MAX_NOM_IMPORT, { message: "Nom trop long." });

/** Alias attribué par une source (`SPEC-REF-04` AC-9), facultatif. */
const schemaAliasImport = z
  .string()
  .trim()
  .min(1, { message: "Alias de source vide." })
  .max(LONGUEUR_MAX_ALIAS_IMPORT, { message: "Alias de source trop long." })
  .optional();

/** Référence à une zone du découpage météo, facultative. */
const schemaReferenceZoneImport = z
  .string()
  .trim()
  .min(1, { message: "Identifiant de zone vide." })
  .max(LONGUEUR_MAX_ZONE_IMPORT, { message: "Identifiant de zone trop long." })
  .nullable()
  .default(null);

/** Point de jonction entre sentiers (position à La Réunion, altitude facultative). */
export const schemaImportJonction = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNomImport.nullable().default(null),
  position: schemaPositionReunion,
});

/**
 * Sentier importé : tracé à altitude complète, cotation officielle, jonctions
 * de départ et d'arrivée, alias facultatif et critères de sécurité bruts
 * (réservés au panel pilote, contrôlés à part).
 */
export const schemaImportSentier = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNomImport,
  cotationOfficielle: z
    .string({ required_error: "Cotation officielle manquante." })
    .trim()
    .min(1, { message: "Cotation officielle vide." })
    .max(LONGUEUR_MAX_COTATION_IMPORT, {
      message: "Cotation officielle trop longue.",
    }),
  jonctionDepartId: schemaIdentifiantReferentiel,
  jonctionArriveeId: schemaIdentifiantReferentiel,
  trace: schemaLigneZ,
  aliasSource: schemaAliasImport,
  criteresSecurite: z
    .array(z.record(z.unknown()), {
      invalid_type_error: "Critères de sécurité : liste attendue.",
    })
    .default([]),
});

/** Spot de pêche importé : entité générique, sans attribut de technique. */
export const schemaImportSpot = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNomImport,
  position: schemaPositionReunion,
  commune: z
    .string()
    .trim()
    .min(1)
    .max(LONGUEUR_MAX_COMMUNE_IMPORT)
    .nullable()
    .default(null),
  secteurPluieZoneId: schemaReferenceZoneImport,
  aliasSource: schemaAliasImport,
});

/**
 * Date de mise à jour d'une source externe : date (`AAAA-MM-JJ`) ou instant
 * ISO 8601 avec fuseau ; `null` pour un point d'eau sans source externe.
 */
const schemaDateSourceImport = z
  .union([z.string().date(), z.string().datetime({ offset: true })], {
    errorMap: () => ({
      message:
        "Date de mise à jour de la source invalide : AAAA-MM-JJ ou date ISO 8601 avec fuseau attendue.",
    }),
  })
  .nullable()
  .default(null);

/** Point d'eau importé, rattaché à au moins un sentier (`R-09`, `REQ-104`). */
export const schemaImportPointEau = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNomImport.nullable().default(null),
  position: schemaPositionReunion,
  sentierIds: z
    .array(schemaIdentifiantReferentiel)
    .min(1, { message: "Un point d'eau est rattaché à au moins un sentier." }),
  dateMiseAJourSource: schemaDateSourceImport,
});

/** Parcours pilote : liste ordonnée et non vide des sentiers qui le forment (`SPEC-REF-05`). */
export const schemaImportParcoursPilote = z.object({
  id: schemaIdentifiantReferentiel,
  nom: schemaNomImport,
  sentierIds: z
    .array(schemaIdentifiantReferentiel)
    .min(1, { message: "Un parcours pilote compte au moins un sentier." }),
});

/** Retrait d'un élément du référentiel (`ADR-007`). */
export const schemaImportRetrait = z.object({
  type: z.enum(TYPES_ELEMENT_RETIRABLE, {
    errorMap: () => ({
      message: `Type d'élément retiré invalide : ${TYPES_ELEMENT_RETIRABLE.join(", ")} attendu.`,
    }),
  }),
  id: schemaIdentifiantReferentiel,
});

/** Liste d'éléments bruts d'une rubrique du fichier, validés un par un ensuite. */
const schemaRubriqueImport = z
  .array(z.unknown(), {
    invalid_type_error: "Rubrique d'import : liste attendue.",
  })
  .default([]);

/**
 * Structure générale d'un fichier d'import : objet JSON dont chaque rubrique
 * est une liste (absente : liste vide). Les éléments restent bruts et sont
 * validés séparément par les schémas d'élément ci-dessus.
 */
export const schemaFichierImportReferentiels = z.object(
  {
    jonctions: schemaRubriqueImport,
    sentiers: schemaRubriqueImport,
    spots: schemaRubriqueImport,
    pointsEau: schemaRubriqueImport,
    parcoursPilotes: schemaRubriqueImport,
    retraits: schemaRubriqueImport,
  },
  {
    required_error: "Fichier d'import vide.",
    invalid_type_error: "Fichier d'import illisible : objet JSON attendu.",
  },
);

/** Jonction importée validée. */
export type JonctionImportee = z.infer<typeof schemaImportJonction>;

/** Sentier importé validé. */
export type SentierImporte = z.infer<typeof schemaImportSentier>;

/** Spot importé validé. */
export type SpotImporte = z.infer<typeof schemaImportSpot>;

/** Point d'eau importé validé. */
export type PointEauImporte = z.infer<typeof schemaImportPointEau>;

/** Parcours pilote importé validé. */
export type ParcoursPiloteImporte = z.infer<typeof schemaImportParcoursPilote>;

/** Retrait importé validé. */
export type RetraitImporte = z.infer<typeof schemaImportRetrait>;

/** Structure générale d'un fichier d'import validée. */
export type FichierImportReferentiels = z.infer<
  typeof schemaFichierImportReferentiels
>;
