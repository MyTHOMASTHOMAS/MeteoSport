/**
 * [SHD-SCH-014] Schéma des réglages publics d'affichage servis au frontend
 * (`GET /api/reglages-affichage`) : fonds de carte (adresse des tuiles,
 * attribution, zoom maximal) et mentions des sources de données
 * (`SPEC-ARCH-06`, `SPEC-METEO-01`, `ADR-005`, `ADR-006`).
 *
 * Les valeurs sont des paramètres d'exploitation lus par le backend : aucun
 * fond de carte ni aucune source n'est écrit ici.
 *
 * @packageDocumentation
 */
import { z } from "zod";

/** Zoom maximal admis par les bibliothèques de tuiles usuelles. */
const ZOOM_MAX_TECHNIQUE = 24;

/** Marqueurs obligatoires d'un modèle d'adresse de tuiles XYZ. */
const MARQUEURS_TUILES = Object.freeze(["{z}", "{x}", "{y}"] as const);

/** Code technique : minuscules, chiffres et tirets. */
const schemaCode = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, { message: "Code invalide." })
  .max(50);

/** Modèle d'adresse de tuiles XYZ en HTTP(S), avec ses trois marqueurs. */
const schemaModeleUrlTuiles = z
  .string()
  .url({ message: "Adresse de tuiles invalide." })
  .refine((url) => /^https?:\/\//.test(url), {
    message: "Adresse de tuiles HTTP ou HTTPS attendue.",
  })
  .refine(
    (url) => MARQUEURS_TUILES.every((marqueur) => url.includes(marqueur)),
    {
      message: "L'adresse de tuiles doit contenir {z}, {x} et {y}.",
    },
  );

/** Fond de carte proposé à l'affichage. */
export const schemaFondCarte = z.object({
  code: schemaCode,
  libelle: z.string().trim().min(1).max(100),
  urlTuiles: schemaModeleUrlTuiles,
  attribution: z.string().trim().min(1).max(500),
  zoomMax: z.number().int().min(0).max(ZOOM_MAX_TECHNIQUE),
  parDefaut: z.boolean(),
});

/** Mention d'une source de données affichée à l'utilisateur (licence, attribution). */
export const schemaMentionSource = z.object({
  source: schemaCode,
  libelle: z.string().trim().min(1).max(200),
  licence: z.string().trim().min(1).max(100),
  url: z.string().url().nullable(),
});

/** Réglages publics d'affichage : un seul fond de carte par défaut, codes uniques. */
export const schemaReglagesAffichage = z
  .object({
    fondsCarte: z.array(schemaFondCarte).min(1, {
      message: "Au moins un fond de carte est requis.",
    }),
    mentionsSources: z.array(schemaMentionSource),
  })
  .refine(
    (reglages) =>
      reglages.fondsCarte.filter((fond) => fond.parDefaut).length === 1,
    {
      message: "Exactement un fond de carte doit être proposé par défaut.",
      path: ["fondsCarte"],
    },
  )
  .refine(
    (reglages) =>
      new Set(reglages.fondsCarte.map((fond) => fond.code)).size ===
      reglages.fondsCarte.length,
    { message: "Codes de fonds de carte en double.", path: ["fondsCarte"] },
  );
