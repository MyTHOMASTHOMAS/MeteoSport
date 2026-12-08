/**
 * [SRV-LIB-021] Source vigilance Météo-France (flux Outre-mer), clé d'accès
 * reçue par injection (`SPEC-METEO-01`, `REQ-103`, `R-19`, `ADR-005`,
 * `ADR-011` point 8). Valide la réponse par Zod ; si `update_time` est
 * présent, `natureDate` = producteur, sinon réception.
 *
 * @packageDocumentation
 */
import {
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
  NIVEAUX_VIGILANCE,
  VIGILANCE_JAUNE,
  VIGILANCE_ORANGE,
  VIGILANCE_ROUGE,
  VIGILANCE_VERTE,
  type NiveauVigilance,
} from "@meteosport/shared/constants/weather.constants.js";
import { z } from "zod";

import type { Horloge } from "../../types/clock.types.js";
import type {
  ReponseSourceDatee,
  SecteurCollecte,
  SourceExterne,
} from "../../types/weather-source.types.js";
import { ErreurCollecteSource, type ClientHttpJson } from "./http-json.lib.js";

/** Code MPD de la source. */
const SOURCE_ID = "meteo-france-vigilance";

/** Identifiant départemental La Réunion dans le flux Outre-mer (`ADR-005`). */
const ZONE_ID_REUNION = "974";

/** Domaine du flux Outre-mer pour La Réunion. */
const DOMAIN_REUNION = "REUNION";

/** Correspondance `color_id` Météo-France → niveau applicatif. */
const NIVEAU_PAR_COLOR_ID: Readonly<Record<number, NiveauVigilance>> =
  Object.freeze({
    1: VIGILANCE_VERTE,
    2: VIGILANCE_JAUNE,
    3: VIGILANCE_ORANGE,
    4: VIGILANCE_ROUGE,
  });

/** Options du fournisseur vigilance. */
export interface OptionsMeteoFranceVigilance {
  /** Client HTTP JSON. */
  readonly httpJson: ClientHttpJson;
  /** Horloge injectée (date de réception). */
  readonly horloge: Horloge;
  /** URL de base (`https://public-api.meteofrance.fr`). */
  readonly baseUrl: string;
  /** Clé d'accès (jamais journalisée ni reprise dans les messages). */
  readonly cleApi: string;
}

/** Vigilance convertie. */
export interface VigilanceConvertie {
  /** Zone source (`974`…). */
  readonly zoneIdSource: string;
  /** Nom de zone source. */
  readonly zoneName: string;
  /** Niveau applicatif (`vert`…`rouge`). */
  readonly niveau: NiveauVigilance;
  /** Identifiant couleur brut. */
  readonly colorId: number;
  /** Phénomène. */
  readonly phenomene: string;
  /** Début de validité (UTC ISO). */
  readonly debutUtc: string;
  /** Fin de validité (UTC ISO). */
  readonly finUtc: string;
}

/** Données vigilance converties. */
export interface DonneesMeteoFranceVigilance {
  /** Nom lisible du secteur applicatif. */
  readonly element: string;
  /** Identifiant de zone applicatif. */
  readonly zoneId: string;
  /** Domaine du flux (`REUNION`…). */
  readonly domain: string;
  /** Vigilances de la période. */
  readonly vigilances: readonly VigilanceConvertie[];
}

const schemaTimelaps = z.object({
  zone_id: z.union([z.string(), z.number()]),
  zone_name: z.string().min(1),
  color_id: z.number().finite().int(),
  phenomenon_id: z.number().finite().optional(),
  phenomenon_name: z.string().min(1),
});

const schemaPeriode = z.object({
  begin: z.string().min(1),
  end: z.string().min(1),
  timelaps: z.array(schemaTimelaps).min(1),
});

const schemaReponseVigilance = z.object({
  product: z.string().optional(),
  domain: z.string().min(1),
  update_time: z.string().min(1).optional(),
  // Liste vide = aucun épisode (pas une réponse illisible, pas de niveau inventé).
  periods: z.array(schemaPeriode),
});

/**
 * Normalise l'URL de base (sans slash final).
 *
 * @param baseUrl - URL brute.
 * @returns URL sans slash final.
 */
function normaliserBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/u, "");
}

/**
 * Convertit un instant source en UTC ISO.
 *
 * @param brut - Instant avec ou sans fuseau.
 * @returns Instant UTC ISO.
 * @throws {ErreurCollecteSource} Si la date est illisible.
 */
function versUtcIso(brut: string): string {
  const date = new Date(brut);
  if (Number.isNaN(date.getTime())) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Horodatage de vigilance illisible.",
    });
  }
  return date.toISOString();
}

/**
 * Mappe `color_id` vers un niveau connu.
 *
 * @param colorId - Identifiant couleur.
 * @returns Niveau, ou échec si inconnu.
 * @throws {ErreurCollecteSource} Si le niveau est hors échelle.
 */
function niveauDepuisColorId(colorId: number): NiveauVigilance {
  const niveau = NIVEAU_PAR_COLOR_ID[colorId];
  if (niveau === undefined || !NIVEAUX_VIGILANCE.includes(niveau)) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Niveau de vigilance illisible.",
    });
  }
  return niveau;
}

/**
 * Indique si un timelaps concerne La Réunion (`974` ou domaine).
 *
 * @param zoneId - Identifiant zone source.
 * @param aliasSource - Alias éventuel du secteur collecté.
 * @returns `true` si le timelaps est conservé.
 */
function isTimelapsReunion(
  zoneId: string,
  aliasSource: string | undefined,
): boolean {
  if (zoneId === ZONE_ID_REUNION || zoneId === DOMAIN_REUNION) {
    return true;
  }
  return aliasSource !== undefined && zoneId === aliasSource;
}

/**
 * Convertit les périodes validées (territoire `974` uniquement, `ADR-005`).
 *
 * @param periods - Périodes Zod.
 * @param aliasSource - Alias source éventuel du secteur.
 * @returns Vigilances figées.
 */
function convertirVigilances(
  periods: z.infer<typeof schemaReponseVigilance>["periods"],
  aliasSource: string | undefined,
): readonly VigilanceConvertie[] {
  const resultat: VigilanceConvertie[] = [];
  for (const periode of periods) {
    const debutUtc = versUtcIso(periode.begin);
    const finUtc = versUtcIso(periode.end);
    for (const item of periode.timelaps) {
      const zoneIdSource = String(item.zone_id);
      if (!isTimelapsReunion(zoneIdSource, aliasSource)) {
        continue;
      }
      resultat.push(
        Object.freeze({
          zoneIdSource,
          zoneName: item.zone_name,
          niveau: niveauDepuisColorId(item.color_id),
          colorId: item.color_id,
          phenomene: item.phenomenon_name,
          debutUtc,
          finUtc,
        }),
      );
    }
  }
  return Object.freeze(resultat);
}

/**
 * Valide et convertit le JSON brut.
 *
 * @param brut - Corps JSON.
 * @param secteur - Secteur demandé.
 * @param dateReception - Instant de réception.
 * @returns Réponse datée.
 * @throws {ErreurCollecteSource} Si le schéma échoue.
 */
function convertirReponse(
  brut: unknown,
  secteur: SecteurCollecte,
  dateReception: string,
): ReponseSourceDatee<DonneesMeteoFranceVigilance> {
  const parse = schemaReponseVigilance.safeParse(brut);
  if (!parse.success) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Réponse vigilance Météo-France illisible.",
    });
  }

  const updateTime = parse.data.update_time;
  const hasDateProducteur =
    typeof updateTime === "string" && updateTime.trim().length > 0;
  const dateMiseAJour = hasDateProducteur
    ? versUtcIso(updateTime)
    : dateReception;

  return Object.freeze({
    dateMiseAJour,
    dateReception,
    natureDate: hasDateProducteur
      ? NATURE_DATE_PRODUCTEUR
      : NATURE_DATE_RECEPTION,
    donnees: Object.freeze({
      element: secteur.nom,
      zoneId: secteur.id,
      domain: parse.data.domain,
      vigilances: convertirVigilances(parse.data.periods, secteur.aliasSource),
    }),
  });
}

/**
 * Crée le fournisseur vigilance Météo-France Outre-mer.
 *
 * @param options - Client HTTP, horloge, URL de base et clé d'API.
 * @returns La source externe figée.
 * @throws {RangeError} Si la clé d'API est vide.
 */
export function creerMeteoFranceVigilanceProvider(
  options: OptionsMeteoFranceVigilance,
): SourceExterne<DonneesMeteoFranceVigilance> {
  if (options.cleApi.trim() === "") {
    throw new RangeError("Clé d'API Météo-France manquante.");
  }

  const baseUrl = normaliserBaseUrl(options.baseUrl);
  // Contrat CASE-METEO-44/45 + fixtures (`/v1/vigilance/outremer`).
  const url = `${baseUrl}/v1/vigilance/outremer`;
  const cleApi = options.cleApi;

  return Object.freeze({
    id: SOURCE_ID,
    typeDonnee: "vigilances",
    collecter: async (
      secteur: SecteurCollecte,
    ): Promise<ReponseSourceDatee<DonneesMeteoFranceVigilance>> => {
      const brut = await options.httpJson.getJson(url, {
        sourceId: SOURCE_ID,
        headers: Object.freeze({ apikey: cleApi }),
      });
      const dateReception = options.horloge.maintenant().toISOString();
      return convertirReponse(brut, secteur, dateReception);
    },
  });
}
