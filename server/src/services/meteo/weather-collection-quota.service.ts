/** @fileExemption Sous-module de gestion des quotas et cadences déjà découpé depuis weather-collection.service.ts.
 * @pendingAudit Sous-module extrait de `weather-collection.service.ts`
 * (SRV-SVC-021) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * résolution des secteurs à collecter, vérification des quotas partagés et
 * contrôle de cadence par source et secteur.
 *
 * @packageDocumentation
 */
import { jourReunion } from "@meteosport/shared/utils/datetime.utils.js";

import {
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
} from "../../config/index.js";
import type { AppConfig } from "../../types/app-config.types.js";
import type { AccesBdd } from "../../types/database.types.js";
import type { DepotMeteo } from "../../types/weather-repository.types.js";
import type {
  SecteurCollecte,
  TypeDonneeSource,
} from "../../types/weather-source.types.js";

import type { EntreeRegistreSource } from "./source-registry.service.js";

/** Millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/** Groupes de sources partageant un même compteur quotidien (`ADR-005`). */
const GROUPES_PARTAGE_QUOTA: Readonly<Record<string, readonly string[]>> =
  Object.freeze({
    openMeteoForecast: [
      CODE_SOURCE_OPEN_METEO_FORECAST,
      CODE_SOURCE_OPEN_METEO_MARINE,
      "openMeteoForecast",
      "openMeteoMarine",
    ],
    openMeteoMarine: [
      CODE_SOURCE_OPEN_METEO_FORECAST,
      CODE_SOURCE_OPEN_METEO_MARINE,
      "openMeteoForecast",
      "openMeteoMarine",
    ],
    "open-meteo": [
      CODE_SOURCE_OPEN_METEO_FORECAST,
      CODE_SOURCE_OPEN_METEO_MARINE,
    ],
  });

/**
 * Retourne la requête SQL de lecture de `MAX(maj_le)` selon le type de donnée.
 *
 * @param typeDonnee - Type de donnée externe.
 * @returns Requête SQL paramétrée `($1=source, $2=secteurId)` ou `null`.
 */
function requeteMajParType(typeDonnee: TypeDonneeSource): string | null {
  if (typeDonnee === "previsions") {
    return `SELECT MAX(maj_le) AS maj_le FROM serie_meteo WHERE source = $1 AND zone_id = $2`;
  }
  if (typeDonnee === "vigilances") {
    return `SELECT MAX(maj_le) AS maj_le FROM vigilance WHERE source = $1 AND zone_id = $2`;
  }
  if (typeDonnee === "marines") {
    return `SELECT MAX(maj_le) AS maj_le FROM donnees_marines WHERE source = $1 AND spot_id = $2`;
  }
  if (typeDonnee === "etat_sentiers") {
    return `SELECT MAX(maj_le) AS maj_le FROM etat_sentier_recu WHERE source = $1 AND sentier_id = $2`;
  }
  if (typeDonnee === "points_eau") {
    // point_eau ne garde pas sa source : seule la date du sentier compte.
    return `SELECT MAX(pe.source_maj_le) AS maj_le
            FROM point_eau pe
            JOIN point_eau_sentier pes ON pes.point_eau_id = pe.id
            WHERE $1::text IS NOT NULL AND pes.sentier_id = $2`;
  }
  return null;
}

/**
 * Lit la dernière date de mise à jour persistée en base pour une source et un
 * secteur donné, afin que la cadence survive aux redémarrages (`P-5`, `P-17`).
 *
 * @param accesBdd - Accès BDD.
 * @param typeDonnee - Type de donnée de la source.
 * @param sourceId - Code de la source.
 * @param secteurId - Identifiant du secteur (zone, spot ou sentier).
 * @returns La date la plus récente, ou `null` si aucune donnée n'existe.
 */
export async function lireDerniereMajSecteur(
  accesBdd: AccesBdd,
  typeDonnee: TypeDonneeSource,
  sourceId: string,
  secteurId: string,
): Promise<Date | null> {
  const requete = requeteMajParType(typeDonnee);
  if (requete === null) {
    return null;
  }
  const r = await accesBdd.query<{ maj_le: Date | string | null }>(requete, [
    sourceId,
    secteurId,
  ]);
  const brut = r.rows[0]?.maj_le;
  if (brut === null || brut === undefined) {
    return null;
  }
  const date = brut instanceof Date ? brut : new Date(brut);
  return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Détermine si un secteur est éligible à une collecte à l'instant `maintenant`.
 *
 * @param derniereMaj - Dernière date de mise à jour en cache.
 * @param frequenceHeures - Cadence de mise à jour de la source.
 * @param maintenant - Instant courant (horloge injectée).
 * @returns `true` si aucune donnée n'existe ou si la cadence est atteinte.
 */
export function estCollecteDue(
  derniereMaj: Date | null,
  frequenceHeures: number,
  maintenant: Readonly<Date>,
): boolean {
  if (derniereMaj === null) {
    return true;
  }
  return (
    maintenant.getTime() >=
    derniereMaj.getTime() + frequenceHeures * MS_PAR_HEURE
  );
}

/**
 * Retourne toutes les sources partageant le même compteur quotidien que `entree`.
 *
 * @param entree - Entrée du registre des sources.
 * @returns Ensemble des identifiants de sources liés par quota.
 */
export function listerSourcesPartagees(
  entree: EntreeRegistreSource,
): readonly string[] {
  const groupe = GROUPES_PARTAGE_QUOTA[entree.cleQuota] ?? [];
  const explicites = entree.partageQuotaAvec ?? [];
  return Object.freeze([...new Set([entree.id, ...groupe, ...explicites])]);
}

function listerClesPlafond(entree: EntreeRegistreSource): readonly string[] {
  const cles: string[] = [];
  if (entree.clePlafond !== undefined) {
    cles.push(entree.clePlafond);
  }
  cles.push(
    `quotas.${entree.id}.plafond_jour`,
    `quotas.${entree.id.toLowerCase()}.plafond_jour`,
    `quotas.${entree.cleQuota}.plafond_jour`,
    `quotas.${entree.cleQuota.toLowerCase()}.plafond_jour`,
  );
  if (
    entree.cleQuota === "open-meteo" ||
    entree.id === CODE_SOURCE_OPEN_METEO_FORECAST ||
    entree.id === CODE_SOURCE_OPEN_METEO_MARINE
  ) {
    cles.push("quotas.open-meteo.plafond_jour");
  }
  return cles;
}

/**
 * Résout le plafond quotidien applicable à une entrée du registre.
 *
 * @param entree - Entrée du registre des sources.
 * @param configValidee - Configuration technique éventuelle.
 * @param parametres - Paramètres bruts éventuels (tests / surcharges).
 * @returns Le plafond quotidien, ou `null` si aucun plafond n'est configuré.
 */
export function resoudrePlafondQuotidien(
  entree: EntreeRegistreSource,
  configValidee: Partial<AppConfig> | undefined,
  parametres: Readonly<Record<string, unknown>> | undefined,
): number | null {
  for (const cle of listerClesPlafond(entree)) {
    const val = parametres?.[cle];
    if (typeof val === "number" && Number.isFinite(val) && val >= 0) {
      return val;
    }
  }
  const quotas = configValidee?.quotas;
  const q = quotas?.[entree.cleQuota] ?? quotas?.[entree.id];
  if (q !== undefined && Number.isFinite(q.quotaMax)) {
    return q.quotaMax;
  }
  return null;
}

/**
 * Vérifie si la source dispose encore de quota pour un appel aujourd'hui.
 *
 * @param entree - Entrée du registre.
 * @param depot - Dépôt des compteurs d'appels.
 * @param plafond - Plafond quotidien ou `null`.
 * @param maintenant - Instant courant.
 * @returns `true` si l'appel est autorisé.
 */
export async function aQuotaDisponible(
  entree: EntreeRegistreSource,
  depot: Pick<DepotMeteo, "lireCompteurAppels">,
  plafond: number | null,
  maintenant: Readonly<Date>,
): Promise<boolean> {
  if (plafond === null) {
    return true;
  }
  const jour = jourReunion(maintenant);
  const sourcesUniques = listerSourcesPartagees(entree);
  let total = 0;
  for (const src of sourcesUniques) {
    total += await depot.lireCompteurAppels(src, jour);
  }
  return total < plafond;
}

/**
 * Liste les secteurs en base pour un type de donnée (`zone`, `spot`, `sentier`).
 *
 * @param accesBdd - Accès BDD.
 * @param typeDonnee - Catégorie de donnée.
 * @param configValidee - Configuration technique (repli zones GeoJSON).
 * @returns Les secteurs à collecter.
 */
export async function listerSecteurs(
  accesBdd: AccesBdd,
  typeDonnee: TypeDonneeSource,
  configValidee: Partial<AppConfig> | undefined,
): Promise<readonly SecteurCollecte[]> {
  if (
    typeDonnee === "marines" ||
    typeDonnee === "etat_sentiers" ||
    typeDonnee === "points_eau"
  ) {
    const requete =
      typeDonnee === "marines"
        ? `SELECT s.id, a.nom, ST_Y(s.position) AS lat, ST_X(s.position) AS lon
           FROM spot_peche s JOIN activite a ON a.id = s.id ORDER BY s.id ASC`
        : `SELECT s.id, a.nom, ST_Y(ST_StartPoint(s.trace)) AS lat, ST_X(ST_StartPoint(s.trace)) AS lon
           FROM sentier s JOIN activite a ON a.id = s.id ORDER BY s.id ASC`;
    const typeSecteur = typeDonnee === "marines" ? "spot" : "sentier";
    const r = await accesBdd.query<{
      id: string;
      nom: string;
      lat: number | string;
      lon: number | string;
    }>(requete);
    return Object.freeze(
      r.rows.map((l) =>
        Object.freeze({
          type: typeSecteur,
          id: l.id,
          nom: l.nom,
          latitude: Number(l.lat),
          longitude: Number(l.lon),
        }),
      ),
    );
  }
  return listerZones(accesBdd, configValidee);
}

async function listerZones(
  accesBdd: AccesBdd,
  configValidee: Partial<AppConfig> | undefined,
): Promise<readonly SecteurCollecte[]> {
  const r = await accesBdd.query<{
    zone_id: string;
    nom: string;
    lat: number | string;
    lon: number | string;
  }>(
    `SELECT zone_id, nom, ST_Y(ST_Centroid(emprise)) AS lat, ST_X(ST_Centroid(emprise)) AS lon
     FROM zone_meteo ORDER BY zone_id ASC`,
  );
  // Seules les zones du découpage courant sont collectées : une zone retirée
  // du découpage, encore en table, ne l'est plus (`SPEC-METEO-01`).
  const actives = new Set(
    (configValidee?.decoupageMeteo?.features ?? []).map(
      (f) => f.properties.identifiant,
    ),
  );
  const lignes =
    actives.size === 0 ? r.rows : r.rows.filter((l) => actives.has(l.zone_id));
  if (lignes.length > 0) {
    return Object.freeze(
      lignes.map((l) =>
        Object.freeze({
          type: "zone" as const,
          id: l.zone_id,
          nom: l.nom,
          latitude: Number(l.lat),
          longitude: Number(l.lon),
        }),
      ),
    );
  }
  const features = configValidee?.decoupageMeteo?.features ?? [];
  return Object.freeze(
    features.map((f) => {
      const point = centroideApprox(f.geometry);
      return Object.freeze({
        type: "zone" as const,
        id: f.properties.identifiant,
        nom: f.properties.nom,
        latitude: point.lat,
        longitude: point.lon,
      });
    }),
  );
}

function centroideApprox(geometry: unknown): {
  readonly lat: number;
  readonly lon: number;
} {
  if (geometry === null || typeof geometry !== "object") {
    return { lat: -21.1, lon: 55.5 };
  }
  const g = geometry as { type?: unknown; coordinates?: unknown };
  const anneau =
    g.type === "Polygon"
      ? (
          g.coordinates as readonly (readonly (readonly [number, number])[])[]
        )[0]
      : (
          g.coordinates as readonly (readonly (readonly (readonly [
            number,
            number,
          ])[])[])[]
        )[0]?.[0];
  if (anneau === undefined || anneau.length === 0) {
    return { lat: -21.1, lon: 55.5 };
  }
  let sumLon = 0;
  let sumLat = 0;
  for (const pt of anneau) {
    sumLon += pt[0];
    sumLat += pt[1];
  }
  return { lat: sumLat / anneau.length, lon: sumLon / anneau.length };
}
