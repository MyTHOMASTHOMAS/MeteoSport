/**
 * [SRV-LIB-019] Source Open-Meteo Forecast : prévisions horaires sur 3 jours
 * d'une zone (pluie, vent, rafales, température, ensoleillement)
 * (`SPEC-METEO-01`, `REQ-103`, `ADR-005`, `ADR-011` point 8). Valide la
 * réponse brute par Zod puis la convertit en `ReponseSourceDatee`. Open-Meteo
 * ne fournit pas de date producteur : `natureDate` = réception.
 *
 * @packageDocumentation
 */
import { NATURE_DATE_RECEPTION } from "@meteosport/shared/constants/weather.constants.js";
import { z } from "zod";

import type { Horloge } from "../../types/clock.types.js";
import type {
  ReponseSourceDatee,
  SecteurCollecte,
  SourceExterne,
} from "../../types/weather-source.types.js";
import { ErreurCollecteSource, type ClientHttpJson } from "./http-json.lib.js";

/** Code MPD de la source. */
const SOURCE_ID = "open-meteo-forecast";

/** Variables horaires demandées (`ADR-005`). */
const HOURLY_VARS =
  "temperature_2m,precipitation,wind_speed_10m,wind_direction_10m,wind_gusts_10m,sunshine_duration";

/** Options du fournisseur Forecast. */
export interface OptionsOpenMeteoForecast {
  /** Client HTTP JSON. */
  readonly httpJson: ClientHttpJson;
  /** Horloge injectée (date de réception). */
  readonly horloge: Horloge;
  /** URL de base (`https://api.open-meteo.com`). */
  readonly baseUrl: string;
}

/** Créneau horaire converti (UTC, unités explicites). */
export interface CreneauPrevisionOpenMeteo {
  /** Début du créneau en UTC. */
  readonly creneauUtc: string;
  /** Température (°C). */
  readonly temperatureC: number;
  /** Unité de température. */
  readonly uniteTemperature: "°C";
  /** Précipitations (mm). */
  readonly pluieMm: number;
  /** Unité de précipitations. */
  readonly unitePluie: "mm";
  /** Vent moyen (km/h). */
  readonly ventMoyenKmh: number;
  /** Unité de vent. */
  readonly uniteVent: "km/h";
  /** Direction du vent (°). */
  readonly directionVentDeg: number;
  /** Rafales (km/h). */
  readonly rafalesKmh: number;
  /** Ensoleillement (s), `null` si la source l'omet. */
  readonly ensoleillementS: number | null;
  /** Unité d'ensoleillement. */
  readonly uniteEnsoleillement: "s";
}

/** Données Forecast converties. */
export interface DonneesOpenMeteoForecast {
  /** Nom lisible du secteur. */
  readonly element: string;
  /** Identifiant de zone. */
  readonly zoneId: string;
  /** Créneaux horaires. */
  readonly creneaux: readonly CreneauPrevisionOpenMeteo[];
}

/** Schéma Zod local de la réponse Open-Meteo Forecast. */
const schemaHourlyForecast = z
  .object({
    time: z.array(z.string().min(1)).min(1),
    temperature_2m: z.array(z.number().finite()),
    precipitation: z.array(z.number().finite()),
    wind_speed_10m: z.array(z.number().finite()),
    wind_direction_10m: z.array(z.number().finite()),
    wind_gusts_10m: z.array(z.number().finite()),
    sunshine_duration: z.array(z.number().finite().nullable()).optional(),
  })
  .superRefine((hourly, ctx) => {
    const n = hourly.time.length;
    const champs: readonly (keyof typeof hourly)[] = [
      "temperature_2m",
      "precipitation",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m",
    ];
    for (const champ of champs) {
      const serie = hourly[champ];
      if (!Array.isArray(serie) || serie.length !== n) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `série ${String(champ)} incohérente`,
        });
      }
    }
    if (
      hourly.sunshine_duration !== undefined &&
      hourly.sunshine_duration.length !== n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "série sunshine_duration incohérente",
      });
    }
  });

const schemaReponseForecast = z.object({
  utc_offset_seconds: z.number().finite(),
  hourly: schemaHourlyForecast,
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
 * Convertit une heure locale Open-Meteo (`AAAA-MM-JJTHH:mm`) en UTC ISO.
 *
 * @param timeLocal - Horodatage local sans fuseau.
 * @param utcOffsetSeconds - Décalage annoncé par la source.
 * @returns Instant UTC ISO.
 * @throws {ErreurCollecteSource} Si l'horodatage est illisible.
 */
function localVersUtcIso(timeLocal: string, utcOffsetSeconds: number): string {
  // Traité comme UTC puis corrigé par l'offset annoncé (ex. 08:00 − 4 h → 04:00Z).
  let ancreTexte = timeLocal;
  if (/T\d{2}:\d{2}$/u.test(timeLocal)) {
    ancreTexte = `${timeLocal}:00.000Z`;
  } else if (/T\d{2}:\d{2}:\d{2}$/u.test(timeLocal)) {
    ancreTexte = `${timeLocal}.000Z`;
  } else {
    ancreTexte = `${timeLocal}T00:00:00.000Z`;
  }
  const ancre = Date.parse(ancreTexte);
  if (Number.isNaN(ancre)) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Horodatage de prévision illisible.",
    });
  }
  return new Date(ancre - utcOffsetSeconds * 1_000).toISOString();
}

/**
 * Construit l'URL Forecast pour un secteur.
 *
 * @param baseUrl - Base normalisée.
 * @param secteur - Secteur collecté.
 * @returns URL complète.
 */
function urlForecast(baseUrl: string, secteur: SecteurCollecte): string {
  const params = new URLSearchParams({
    latitude: String(secteur.latitude),
    longitude: String(secteur.longitude),
    hourly: HOURLY_VARS,
    forecast_days: "3",
    timezone: "Indian/Reunion",
    wind_speed_unit: "kmh",
  });
  return `${baseUrl}/v1/forecast?${params.toString()}`;
}

/**
 * Convertit la réponse validée en créneaux.
 *
 * @param hourly - Bloc hourly.
 * @param offset - Décalage UTC (s).
 * @returns Créneaux figés.
 */
function convertirCreneaux(
  hourly: z.infer<typeof schemaHourlyForecast>,
  offset: number,
): readonly CreneauPrevisionOpenMeteo[] {
  const creneaux: CreneauPrevisionOpenMeteo[] = [];
  for (let i = 0; i < hourly.time.length; i += 1) {
    const timeLocal = hourly.time[i]!;
    const soleil = hourly.sunshine_duration?.[i];
    creneaux.push(
      Object.freeze({
        creneauUtc: localVersUtcIso(timeLocal, offset),
        temperatureC: hourly.temperature_2m[i]!,
        uniteTemperature: "°C",
        pluieMm: hourly.precipitation[i]!,
        unitePluie: "mm",
        ventMoyenKmh: hourly.wind_speed_10m[i]!,
        uniteVent: "km/h",
        directionVentDeg: hourly.wind_direction_10m[i]!,
        rafalesKmh: hourly.wind_gusts_10m[i]!,
        ensoleillementS: soleil === undefined ? null : soleil,
        uniteEnsoleillement: "s",
      }),
    );
  }
  return Object.freeze(creneaux);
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
): ReponseSourceDatee<DonneesOpenMeteoForecast> {
  const parse = schemaReponseForecast.safeParse(brut);
  if (!parse.success) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Réponse Open-Meteo Forecast illisible.",
    });
  }
  const donnees: DonneesOpenMeteoForecast = Object.freeze({
    element: secteur.nom,
    zoneId: secteur.id,
    creneaux: convertirCreneaux(
      parse.data.hourly,
      parse.data.utc_offset_seconds,
    ),
  });
  return Object.freeze({
    dateMiseAJour: dateReception,
    dateReception,
    natureDate: NATURE_DATE_RECEPTION,
    donnees,
  });
}

/**
 * Crée le fournisseur Open-Meteo Forecast.
 *
 * @param options - Client HTTP, horloge et URL de base.
 * @returns La source externe figée.
 */
export function creerOpenMeteoForecastProvider(
  options: OptionsOpenMeteoForecast,
): SourceExterne<DonneesOpenMeteoForecast> {
  const baseUrl = normaliserBaseUrl(options.baseUrl);

  return Object.freeze({
    id: SOURCE_ID,
    typeDonnee: "previsions",
    collecter: async (
      secteur: SecteurCollecte,
    ): Promise<ReponseSourceDatee<DonneesOpenMeteoForecast>> => {
      const brut = await options.httpJson.getJson(
        urlForecast(baseUrl, secteur),
        {
          sourceId: SOURCE_ID,
        },
      );
      const dateReception = options.horloge.maintenant().toISOString();
      return convertirReponse(brut, secteur, dateReception);
    },
  });
}
