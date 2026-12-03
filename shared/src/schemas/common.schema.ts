/**
 * [SHD-SCH-001] Schémas communs des contrats de l'API : identifiants, dates
 * ISO 8601, positions et géométries GeoJSON à altitude, corps `{ message }`,
 * date d'une donnée externe et sa nature, état de fraîcheur, valeur JSON
 * (`SPEC-ARCH-04`, `SPEC-ARCH-08`, `SPEC-METEO-06`, `ADR-001`, `ADR-005`).
 *
 * Ce fichier n'importe aucun autre schéma : il est la racine du sous-graphe
 * `schemas/` (garantie d'acyclicité de `signature-shared.md` §2.2).
 *
 * @packageDocumentation
 */
import { z } from "zod";

import { EMPRISE_REUNION } from "../constants/territory.constants.js";
import {
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETATS_FRAICHEUR,
  NATURES_DATE,
} from "../constants/weather.constants.js";

/** Longueur maximale d'un identifiant attribué par un référentiel ou une source (MPD `alias_source.alias`). */
const LONGUEUR_MAX_IDENTIFIANT_REFERENTIEL = 100;

/** Longueur maximale d'un message lisible renvoyé par l'API. */
const LONGUEUR_MAX_MESSAGE = 2000;

/** Identifiant technique UUID (clés primaires du MPD). */
export const schemaUuid = z
  .string({
    required_error: "Identifiant manquant.",
    invalid_type_error: "Identifiant invalide.",
  })
  .uuid({ message: "Identifiant invalide." });

/**
 * Identifiant d'un élément de référentiel (sentier, spot, point d'eau) :
 * UUID interne ou identifiant fourni par le fichier source à l'import.
 */
export const schemaIdentifiantReferentiel = z
  .string({
    required_error: "Identifiant manquant.",
    invalid_type_error: "Identifiant invalide.",
  })
  .trim()
  .min(1, { message: "Identifiant vide." })
  .max(LONGUEUR_MAX_IDENTIFIANT_REFERENTIEL, {
    message: "Identifiant trop long.",
  });

/** Date et heure ISO 8601 avec décalage explicite (`Z` ou `±hh:mm`). */
export const schemaDateHeureIso = z
  .string({
    required_error: "Date manquante.",
    invalid_type_error: "Date invalide.",
  })
  .datetime({
    offset: true,
    message: "Date invalide : format ISO 8601 avec fuseau attendu.",
  });

/** Latitude WGS 84 en degrés décimaux. */
const schemaLatitude = z
  .number({ invalid_type_error: "La latitude doit être un nombre." })
  .finite()
  .min(-90, { message: "Latitude hors bornes." })
  .max(90, { message: "Latitude hors bornes." });

/** Longitude WGS 84 en degrés décimaux. */
const schemaLongitude = z
  .number({ invalid_type_error: "La longitude doit être un nombre." })
  .finite()
  .min(-180, { message: "Longitude hors bornes." })
  .max(180, { message: "Longitude hors bornes." });

/** Altitude en mètres (référence verticale du MPD : `PointZ`, `LineStringZ`). */
const schemaAltitude = z
  .number({ invalid_type_error: "L'altitude doit être un nombre." })
  .finite();

/** Position WGS 84 (latitude, longitude), altitude facultative. */
export const schemaPositionWgs84 = z.object({
  lat: schemaLatitude,
  lon: schemaLongitude,
  altitude: schemaAltitude.nullable().optional(),
});

/**
 * Indique si une position est contenue dans l'emprise rectangulaire de La Réunion.
 *
 * @param position - Position WGS 84 validée.
 * @returns `true` si la position est dans l'emprise (bords inclus).
 */
function estDansEmpriseReunion(
  position: Readonly<{ lat: number; lon: number }>,
): boolean {
  return (
    position.lon >= EMPRISE_REUNION.ouest &&
    position.lon <= EMPRISE_REUNION.est &&
    position.lat >= EMPRISE_REUNION.sud &&
    position.lat <= EMPRISE_REUNION.nord
  );
}

/** Position WGS 84 située dans l'emprise de La Réunion (contrainte 4). */
export const schemaPositionReunion = schemaPositionWgs84.refine(
  estDansEmpriseReunion,
  { message: "Position hors de La Réunion." },
);

/** Longueur maximale du libellé d'un lieu saisi (nom affiché, non persisté). */
const LONGUEUR_MAX_LIBELLE_LIEU = 200;

/**
 * Point saisi par l'utilisateur (clic sur la carte ou lieu nommé géocodé) :
 * coordonnées nommées en toutes lettres, contrôlées dans l'emprise de La
 * Réunion (contrainte 4), libellé facultatif.
 */
export const schemaPointSaisi = z
  .object({
    latitude: schemaLatitude,
    longitude: schemaLongitude,
    libelle: z
      .string()
      .trim()
      .min(1)
      .max(LONGUEUR_MAX_LIBELLE_LIEU)
      .nullable()
      .default(null),
  })
  .refine(
    (point) =>
      estDansEmpriseReunion({ lat: point.latitude, lon: point.longitude }),
    { message: "Point hors de La Réunion." },
  );

/** Coordonnée GeoJSON 3D `[longitude, latitude, altitude]`. */
export const schemaCoordonnee3d = z.tuple([
  schemaLongitude,
  schemaLatitude,
  schemaAltitude,
]);

/** Coordonnée GeoJSON 2D ou 3D (`[longitude, latitude]` ou avec altitude). */
const schemaCoordonnee = z.union([
  schemaCoordonnee3d,
  z.tuple([schemaLongitude, schemaLatitude]),
]);

/** Point GeoJSON à altitude (MPD `geometry(PointZ, 4326)`). */
export const schemaPointZ = z.object({
  type: z.literal("Point"),
  coordinates: schemaCoordonnee3d,
});

/** Ligne GeoJSON à altitude d'au moins 2 points (MPD `geometry(LineStringZ, 4326)`). */
export const schemaLigneZ = z.object({
  type: z.literal("LineString"),
  coordinates: z
    .array(schemaCoordonnee3d)
    .min(2, { message: "Un tracé compte au moins 2 points." }),
});

/** Anneau linéaire GeoJSON : au moins 4 positions, première et dernière identiques. */
const schemaAnneau = z
  .array(schemaCoordonnee)
  .min(4, { message: "Un anneau compte au moins 4 positions." })
  .refine(
    (anneau) => {
      const premier = anneau[0];
      const dernier = anneau[anneau.length - 1];
      if (premier === undefined || dernier === undefined) {
        return false;
      }
      return (
        premier.length === dernier.length &&
        premier.every((valeur, index) => dernier[index] === valeur)
      );
    },
    { message: "Un anneau doit être fermé." },
  );

/** Multipolygone GeoJSON (MPD `geometry(MultiPolygon, 4326)` des zones météo). */
export const schemaMultiPolygone = z.object({
  type: z.literal("MultiPolygon"),
  coordinates: z
    .array(z.array(schemaAnneau).min(1))
    .min(1, { message: "Un multipolygone compte au moins un polygone." }),
});

/** Corps d'une réponse porteuse d'un seul message lisible. */
export const schemaCorpsMessage = z
  .object({
    message: z.string().trim().min(1).max(LONGUEUR_MAX_MESSAGE),
  })
  .strict();

/**
 * Corps unique de toute erreur de l'API : `{ message }` seul, sans trace
 * d'exécution, détail SQL ni secret (`SPEC-ARCH-04` AC-3).
 */
export const schemaCorpsErreur = schemaCorpsMessage;

/**
 * Date d'une donnée externe et sa nature : mise à jour par le producteur,
 * ou réception par MeteoSport présentée comme telle (`REQ-104`).
 */
export const schemaDateDonnee = z.object({
  date: schemaDateHeureIso,
  nature: z.enum(NATURES_DATE),
});

/**
 * État de fraîcheur d'une donnée externe et date de la dernière donnée connue.
 * Une donnée courante ou périmée porte toujours sa date ; une donnée
 * indisponible n'en porte que si une donnée antérieure existe (`R-07`, `REQ-103`).
 */
export const schemaFraicheur = z
  .object({
    etat: z.enum(ETATS_FRAICHEUR),
    dateDonnee: schemaDateDonnee.nullable(),
  })
  .refine(
    (fraicheur) =>
      fraicheur.etat === ETAT_FRAICHEUR_INDISPONIBLE ||
      fraicheur.dateDonnee !== null,
    {
      message: "Une donnée présente doit porter sa date.",
      path: ["dateDonnee"],
    },
  );

/** Valeur JSON scalaire. */
const schemaScalaireJson = z.union([
  z.string(),
  z.number().finite(),
  z.boolean(),
  z.null(),
]);

/** Valeur JSON quelconque (paramètres scalaires ou structurés, colonnes `JSONB`). */
export type ValeurJson =
  | z.infer<typeof schemaScalaireJson>
  | readonly ValeurJson[]
  | { readonly [cle: string]: ValeurJson };

/** Schéma récursif d'une valeur JSON. */
export const schemaValeurJson: z.ZodType<ValeurJson> = z.lazy(() =>
  z.union([
    schemaScalaireJson,
    z.array(schemaValeurJson),
    z.record(z.string(), schemaValeurJson),
  ]),
);
