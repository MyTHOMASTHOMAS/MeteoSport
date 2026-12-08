/**
 * Plafonds de quota appliqués aux sources appelées et configuration
 * d'estimation des appels de l'application (`SPEC-METEO-01` AC-3,
 * `SPEC-ARCH-05` AC-4, `REQ-102`, `ADR-005` points 5 et 6) : quotas publiés
 * (constantes), plafond quotidien de l'équipe pour les vigilances, marge de
 * sécurité et surcharges de l'environnement.
 *
 * @pendingAudit Sous-module extrait de `source-catalog.config.ts`
 * (SRV-CFG-006) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à
 * inscrire à l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import type { QuotaSource } from "../types/app-config.types.js";

import {
  CODE_SOURCE_METEO_FRANCE_VIGILANCE,
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
} from "./source-catalog.config.js";
import type {
  ConfigurationEstimationAppels,
  SourceEstimationAppels,
} from "./source-quota-estimate.config.js";

/** Marge de sécurité par défaut sous le quota publié (`ADR-005` point 5). */
export const MARGE_SECURITE_QUOTA_DEFAUT = 0.1;

/**
 * Enveloppe de dimensionnement du découpage retenue pour l'estimation des
 * appels (`ADR-005` point 6 : `Z = 40` zones, `S = 30` spots) ; le découpage
 * et le référentiel réels doivent rester dans cette enveloppe.
 */
export const DIMENSIONNEMENT_ESTIMATION = {
  zonesMax: 40,
  spotsMax: 30,
} as const;

/** Clés de quota (`AppConfig.quotas`) des sources appelées en service. */
export const CLES_QUOTA_SOURCES = {
  [CODE_SOURCE_OPEN_METEO_FORECAST]: "openMeteoForecast",
  [CODE_SOURCE_OPEN_METEO_MARINE]: "openMeteoMarine",
  [CODE_SOURCE_METEO_FRANCE_VIGILANCE]: "meteoFranceVigilance",
} as const;

/** Quota quotidien publié par Open-Meteo, partagé par Forecast et Marine. */
const QUOTA_JOUR_OPEN_METEO = 10_000;

/** Plafond quotidien fixé par l'équipe pour les vigilances (une collecte toutes les 10 minutes au plus). */
const PLAFOND_JOUR_VIGILANCES = 144;

/**
 * Sources appelées en service et leur fréquence de collecte (`ADR-005`
 * point 1) : Forecast par zone et Marine par spot chaque heure, vigilances
 * une fois par collecte toutes les 15 minutes (limite publiée : 60 appels
 * par minute, aucun quota quotidien publié, plafond de l'équipe).
 */
const SOURCES_ESTIMATION: readonly SourceEstimationAppels[] = [
  {
    id: CODE_SOURCE_OPEN_METEO_FORECAST,
    frequence: { appelsParHeureParZone: 1 },
    partageQuotaAvec: [CODE_SOURCE_OPEN_METEO_MARINE],
  },
  {
    id: CODE_SOURCE_OPEN_METEO_MARINE,
    frequence: { appelsParHeureParSpot: 1 },
    partageQuotaAvec: [CODE_SOURCE_OPEN_METEO_FORECAST],
  },
  {
    id: CODE_SOURCE_METEO_FRANCE_VIGILANCE,
    frequence: { appelsParCollecte: 1, collectesParHeure: 4 },
    limiteParMinute: 60,
    quotaQuotidienPublie: false,
    plafondQuotidienEquipe: PLAFOND_JOUR_VIGILANCES,
  },
];

/**
 * Configuration d'estimation des appels de l'application : sources appelées,
 * limites publiées d'Open-Meteo (partagées par Forecast et Marine) et plafond
 * de l'équipe, pour l'enveloppe de dimensionnement du découpage.
 */
export const CONFIGURATION_ESTIMATION_REELLE: ConfigurationEstimationAppels =
  Object.freeze({
    nombreZones: DIMENSIONNEMENT_ESTIMATION.zonesMax,
    nombreSpots: DIMENSIONNEMENT_ESTIMATION.spotsMax,
    zones: DIMENSIONNEMENT_ESTIMATION.zonesMax,
    spots: DIMENSIONNEMENT_ESTIMATION.spotsMax,
    sources: SOURCES_ESTIMATION,
    limitesPartagees: {
      sources: [CODE_SOURCE_OPEN_METEO_FORECAST, CODE_SOURCE_OPEN_METEO_MARINE],
      parJour: QUOTA_JOUR_OPEN_METEO,
      parHeure: 5000,
      parMinute: 600,
    },
  });

/** Surcharges des plafonds issues de l'environnement (`env.config.ts`). */
export interface SurchargesQuotas {
  /** Marge de sécurité, `null` : marge par défaut. */
  readonly margeSecurite: number | null;
  /** Plafonds quotidiens imposés par clé de quota. */
  readonly plafondsJour: Readonly<Record<string, number>>;
}

/**
 * Calcule les plafonds quotidiens appliqués à chaque source appelée : le quota
 * publié (partagé à parts égales entre les sources qui le partagent, ou le
 * plafond de l'équipe) diminué de la marge de sécurité, sauf plafond imposé
 * par l'environnement.
 *
 * @param surcharges - Marge et plafonds issus de l'environnement.
 * @returns Les plafonds par clé de quota (`AppConfig.quotas`), figés.
 */
export function calculerQuotasSources(
  surcharges: SurchargesQuotas,
): Readonly<Record<string, QuotaSource>> {
  const marge = surcharges.margeSecurite ?? MARGE_SECURITE_QUOTA_DEFAUT;
  const bases: Readonly<Record<string, number>> = {
    openMeteoForecast: QUOTA_JOUR_OPEN_METEO / 2,
    openMeteoMarine: QUOTA_JOUR_OPEN_METEO / 2,
    meteoFranceVigilance: PLAFOND_JOUR_VIGILANCES,
  };
  const quotas: Record<string, QuotaSource> = {};
  for (const [cle, base] of Object.entries(bases)) {
    const quotaMax =
      surcharges.plafondsJour[cle] ?? Math.floor(base * (1 - marge));
    quotas[cle] = Object.freeze({ quotaMax, margeSecurite: marge });
  }
  return Object.freeze(quotas);
}
