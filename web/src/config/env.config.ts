/**
 * [WEB-CFG-001] Schéma Zod de validation des variables d'environnement Vite du frontend
 * (`SPEC-ARCH-01`, `SPEC-ARCH-05`, `SPEC-ARCH-08`, `ADR-006`).
 * Aucun accès direct à `import.meta.env` : ce module est purement déclaratif.
 *
 * @packageDocumentation
 */
import { z } from "zod";

/** URL par défaut des tuiles Plan IGN v2 (Géoplateforme sans clé, `ADR-006`). */
const URL_TUILES_IGN_DEFAUT =
  "https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/png&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}";

/** URL par défaut des tuiles OpenStreetMap (secours démo locale, `ADR-006`). */
const URL_TUILES_OSM_DEFAUT = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

/** Schéma Zod des variables d'environnement Vite exposées au frontend. */
export const schemaEnvWeb = z.object({
  VITE_API_PREFIXE: z.string().trim().min(1).default("/api"),
  VITE_IGN_TILES_URL: z.string().trim().url().default(URL_TUILES_IGN_DEFAUT),
  VITE_IGN_ATTRIBUTION: z
    .string()
    .trim()
    .min(1)
    .default("© IGN-F / Géoportail"),
  VITE_OSM_TILES_URL: z.string().trim().url().default(URL_TUILES_OSM_DEFAUT),
  VITE_OSM_ATTRIBUTION: z
    .string()
    .trim()
    .min(1)
    .default("© OpenStreetMap contributors"),
  VITE_CARTE_ZOOM_MAX: z.coerce.number().int().min(1).max(22).default(18),
  VITE_HTTP_TIMEOUT_MS: z.coerce
    .number()
    .int()
    .min(1000)
    .max(60_000)
    .default(15_000),
});

/** Configuration d'environnement frontend validée et typée. */
export type EnvWebValidee = z.infer<typeof schemaEnvWeb>;

/**
 * Valide l'objet brut des variables d'environnement Vite contre `schemaEnvWeb`.
 *
 * @param brute - Dictionnaire brut lu par le connecteur `libs/env`.
 * @returns Configuration validée avec valeurs par défaut appliquées.
 * @throws {Error} Si une variable d'environnement Vite est invalide.
 */
export function validerEnvWeb(
  brute: Readonly<Record<string, unknown>>,
): EnvWebValidee {
  const resultat = schemaEnvWeb.safeParse(brute);
  if (!resultat.success) {
    const details = resultat.error.issues
      .map((issue) => `${issue.path.join(".") || "env"}: ${issue.message}`)
      .join(" ; ");
    throw new Error(`Configuration frontend invalide : ${details}`);
  }
  return Object.freeze(resultat.data);
}
