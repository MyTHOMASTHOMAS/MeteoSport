/**
 * [SRV-LIB-020] Source Open-Meteo Marine : houle, période, direction et
 * hauteur de mer modélisée d'un spot (`SPEC-METEO-01`, `REQ-103`, `ADR-005`,
 * `ADR-011` point 8). Valide la réponse brute par Zod ; pas de date
 * producteur → `natureDate` = réception. Une mesure facultative absente
 * (`null`) est conservée comme telle, jamais remplacée par 0.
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
const SOURCE_ID = "open-meteo-marine";

/** Variables horaires marines (`ADR-005`). */
const HOURLY_VARS =
  "wave_height,wave_direction,wave_period,sea_level_height_msl";

/** Options du fournisseur Marine. */
export interface OptionsOpenMeteoMarine {
  /** Client HTTP JSON. */
  readonly httpJson: ClientHttpJson;
  /** Horloge injectée (date de réception). */
  readonly horloge: Horloge;
  /** URL de base (`https://marine-api.open-meteo.com`). */
  readonly baseUrl: string;
}

/** Créneau marin converti (UTC, unités explicites). */
export interface CreneauMarinOpenMeteo {
  /** Début du créneau en UTC. */
  readonly creneauUtc: string;
  /** Hauteur de houle (m). */
  readonly houleM: number;
  /** Unité de houle. */
  readonly uniteHoule: "m";
  /** Direction de la houle (°). */
  readonly directionHouleDeg: number;
  /** Période de la houle (s). */
  readonly periodeHouleS: number;
  /** Hauteur de mer / marée estimée (m), `null` si absente. */
  readonly hauteurMerM: number | null;
  /** Unité de hauteur de mer. */
  readonly uniteHauteurMer: "m";
}

/** Données Marine converties. */
export interface DonneesOpenMeteoMarine {
  /** Nom lisible du spot. */
  readonly element: string;
  /** Identifiant du spot. */
  readonly spotId: string;
  /** Créneaux horaires. */
  readonly creneaux: readonly CreneauMarinOpenMeteo[];
}

/** Schéma Zod local de la réponse Open-Meteo Marine. */
const schemaHourlyMarine = z
  .object({
    time: z.array(z.string().min(1)).min(1),
    wave_height: z.array(z.number().finite()),
    wave_direction: z.array(z.number().finite()),
    wave_period: z.array(z.number().finite()),
    sea_level_height_msl: z.array(z.number().finite().nullable()).optional(),
  })
  .superRefine((hourly, ctx) => {
    const n = hourly.time.length;
    for (const champ of [
      "wave_height",
      "wave_direction",
      "wave_period",
    ] as const) {
      if (hourly[champ].length !== n) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `série ${champ} incohérente`,
        });
      }
    }
    if (
      hourly.sea_level_height_msl !== undefined &&
      hourly.sea_level_height_msl.length !== n
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "série sea_level_height_msl incohérente",
      });
    }
  });

const schemaReponseMarine = z.object({
  utc_offset_seconds: z.number().finite(),
  hourly: schemaHourlyMarine,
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
 * Convertit une heure locale Open-Meteo en UTC ISO.
 *
 * @param timeLocal - Horodatage local sans fuseau.
 * @param utcOffsetSeconds - Décalage annoncé.
 * @returns Instant UTC ISO.
 * @throws {ErreurCollecteSource} Si l'horodatage est illisible.
 */
function localVersUtcIso(timeLocal: string, utcOffsetSeconds: number): string {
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
      message: "Horodatage marin illisible.",
    });
  }
  return new Date(ancre - utcOffsetSeconds * 1_000).toISOString();
}

/**
 * Construit l'URL Marine pour un spot.
 *
 * @param baseUrl - Base normalisée.
 * @param secteur - Spot collecté.
 * @returns URL complète.
 */
function urlMarine(baseUrl: string, secteur: SecteurCollecte): string {
  const params = new URLSearchParams({
    latitude: String(secteur.latitude),
    longitude: String(secteur.longitude),
    hourly: HOURLY_VARS,
    forecast_days: "3",
    timezone: "Indian/Reunion",
  });
  return `${baseUrl}/v1/marine?${params.toString()}`;
}

/**
 * Convertit le bloc hourly validé.
 *
 * @param hourly - Bloc hourly.
 * @param offset - Décalage UTC (s).
 * @returns Créneaux figés.
 */
function convertirCreneaux(
  hourly: z.infer<typeof schemaHourlyMarine>,
  offset: number,
): readonly CreneauMarinOpenMeteo[] {
  const creneaux: CreneauMarinOpenMeteo[] = [];
  for (let i = 0; i < hourly.time.length; i += 1) {
    const mer = hourly.sea_level_height_msl?.[i];
    creneaux.push(
      Object.freeze({
        creneauUtc: localVersUtcIso(hourly.time[i]!, offset),
        houleM: hourly.wave_height[i]!,
        uniteHoule: "m",
        directionHouleDeg: hourly.wave_direction[i]!,
        periodeHouleS: hourly.wave_period[i]!,
        hauteurMerM: mer === undefined ? null : mer,
        uniteHauteurMer: "m",
      }),
    );
  }
  return Object.freeze(creneaux);
}

/**
 * Valide et convertit le JSON brut.
 *
 * @param brut - Corps JSON.
 * @param secteur - Spot demandé.
 * @param dateReception - Instant de réception.
 * @returns Réponse datée.
 * @throws {ErreurCollecteSource} Si le schéma échoue.
 */
function convertirReponse(
  brut: unknown,
  secteur: SecteurCollecte,
  dateReception: string,
): ReponseSourceDatee<DonneesOpenMeteoMarine> {
  const parse = schemaReponseMarine.safeParse(brut);
  if (!parse.success) {
    throw new ErreurCollecteSource({
      code: "reponse_illisible",
      sourceId: SOURCE_ID,
      message: "Réponse Open-Meteo Marine illisible.",
    });
  }
  return Object.freeze({
    dateMiseAJour: dateReception,
    dateReception,
    natureDate: NATURE_DATE_RECEPTION,
    donnees: Object.freeze({
      element: secteur.nom,
      spotId: secteur.id,
      creneaux: convertirCreneaux(
        parse.data.hourly,
        parse.data.utc_offset_seconds,
      ),
    }),
  });
}

/**
 * Crée le fournisseur Open-Meteo Marine.
 *
 * @param options - Client HTTP, horloge et URL de base.
 * @returns La source externe figée.
 */
export function creerOpenMeteoMarineProvider(
  options: OptionsOpenMeteoMarine,
): SourceExterne<DonneesOpenMeteoMarine> {
  const baseUrl = normaliserBaseUrl(options.baseUrl);

  return Object.freeze({
    id: SOURCE_ID,
    typeDonnee: "marines",
    collecter: async (
      secteur: SecteurCollecte,
    ): Promise<ReponseSourceDatee<DonneesOpenMeteoMarine>> => {
      const brut = await options.httpJson.getJson(urlMarine(baseUrl, secteur), {
        sourceId: SOURCE_ID,
      });
      const dateReception = options.horloge.maintenant().toISOString();
      return convertirReponse(brut, secteur, dateReception);
    },
  });
}
