/**
 * @pendingAudit Sous-module extrait des services pêche (`SRV-SVC-031`,
 * `SRV-SVC-032`) pour respecter `SPEC-ARCH-07` (plafond 300 lignes, CC <= 10,
 * profondeur <= 3) : géographie La Réunion, créneau jour même, seuils et
 * critères retirés faute de source gratuite.
 *
 * @packageDocumentation
 */
import {
  CRITERES_PECHE,
  type CriterePeche,
} from "@meteosport/shared/constants/fishing.constants.js";
import { EMPRISE_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  ajouterDuree,
  instantReunion,
  jourReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

import {
  trouverZoneDuPoint,
  type ZoneMeteo,
} from "../../domain/meteo/index.js";
import { lireSeuilHeures } from "../meteo/weather-read-format.service.js";

const RAYON_TERRE_KM = 6371;
const DEG_TO_RAD = Math.PI / 180;
const DEFAUT_AGE_MAX_PREVISIONS_H = 6;
const DEFAUT_AGE_MAX_MARINES_H = 6;
const DEFAUT_AGE_MAX_VIGILANCES_H = 2;
const DEFAUT_FENETRE_PLUIE_H = 48;

/** Créneau horaire résolu sur le jour même à La Réunion (`+04:00`). */
export interface CreneauJourMemeResolu {
  readonly jour: string;
  readonly debutDate: Date;
  readonly finDate: Date;
  readonly debutIso: string;
  readonly finIso: string;
}

/** Paramètres de fraîcheur résolus pour les services pêche/comparateur. */
export interface SeuilsFraicheurPeche {
  readonly ageMaxPrevisionsH: number;
  readonly ageMaxMarinesH: number;
  readonly ageMaxVigilancesH: number;
  readonly fenetrePluieH: number;
}

/**
 * Formate un instant en ISO 8601 avec décalage `+04:00` (La Réunion).
 *
 * @param date - Date.
 * @returns Valeur de type `string`.
 */
export function formaterIsoReunion(date: Readonly<Date>): string {
  const c = versFuseauReunion(date);
  const pad2 = (n: number): string => String(n).padStart(2, "0");
  return `${c.annee}-${pad2(c.mois)}-${pad2(c.jour)}T${pad2(c.heure)}:${pad2(c.minute)}:${pad2(c.seconde)}.000+04:00`;
}

/**
 * Vérifie qu'une position WGS 84 appartient à l'emprise de La Réunion.
 *
 * @param longitude - Longitude.
 * @param latitude - Latitude.
 * @returns Valeur de type `boolean`.
 */
export function estDansEmpriseReunion(
  longitude: number,
  latitude: number,
): boolean {
  return (
    longitude >= EMPRISE_REUNION.ouest &&
    longitude <= EMPRISE_REUNION.est &&
    latitude >= EMPRISE_REUNION.sud &&
    latitude <= EMPRISE_REUNION.nord
  );
}

/**
 * Calcule la distance orthodromique (Haversine) en kilomètres.
 *
 * @param a - A.
 * @param b - B.
 * @returns Valeur de type `number`.
 */
export function calculerDistanceKm(
  a: Readonly<{ readonly latitude: number; readonly longitude: number }>,
  b: Readonly<{ readonly latitude: number; readonly longitude: number }>,
): number {
  const dLat = (b.latitude - a.latitude) * DEG_TO_RAD;
  const dLon = (b.longitude - a.longitude) * DEG_TO_RAD;
  const lat1 = a.latitude * DEG_TO_RAD;
  const lat2 = b.latitude * DEG_TO_RAD;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLon = Math.sin(dLon / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLon * sinDLon;
  return 2 * RAYON_TERRE_KM * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

/**
 * Résout le créneau effectif du jour même (sans amputer le temps de trajet).
 *
 * @param maintenant - Maintenant.
 * @param heureDebut - Heure debut.
 * @param dureeMinutes - Duree minutes.
 * @returns Valeur de type `CreneauJourMemeResolu`.
 */
export function resoudreCreneauJourMeme(
  maintenant: Readonly<Date>,
  heureDebut: string | null | undefined,
  dureeMinutes: number,
): CreneauJourMemeResolu {
  const jour = jourReunion(maintenant);
  const debutDate =
    typeof heureDebut === "string" && heureDebut.length > 0
      ? instantReunion(jour, heureDebut)
      : new Date(maintenant.getTime());
  const finDate = ajouterDuree(debutDate, dureeMinutes);
  return {
    jour,
    debutDate,
    finDate,
    debutIso: formaterIsoReunion(debutDate),
    finIso: formaterIsoReunion(finDate),
  };
}

/**
 * Résout la zone météo d'un point par sa position précise (`R-03`,
 * `SPEC-METEO-02`). Un point hors de toutes les zones n'en a aucune : son
 * secteur de pluie (`R-10`) n'est jamais repris pour sa météo
 * (`CASE-METEO-38`) ; il ne sert de repli que sans découpage chargé.
 *
 * @param position - Position.
 * @param secteurPluieZoneId - Secteur pluie zone id.
 * @param zonesMeteo - Zones meteo.
 * @returns Valeur de type `string | null`.
 */
export function resoudreZoneSpot(
  position: Readonly<{
    readonly longitude: number;
    readonly latitude: number;
    readonly altitude?: number;
  }>,
  secteurPluieZoneId: string | null,
  zonesMeteo: readonly ZoneMeteo[] = [],
): string | null {
  if (zonesMeteo.length > 0) {
    const trouve = trouverZoneDuPoint(
      {
        longitude: position.longitude,
        latitude: position.latitude,
        altitude: position.altitude ?? 0,
      },
      zonesMeteo,
    );
    return trouve ?? null;
  }
  return secteurPluieZoneId;
}

/**
 * Extrait la liste des critères retirés faute de source gratuite.
 *
 * @param catalogueSources - Catalogue sources.
 * @param criteresSansSource - Criteres sans source.
 * @returns Valeur de type `readonly CriterePeche[]`.
 */
export function extraireCriteresRetires(
  catalogueSources: Readonly<Record<string, unknown>> | undefined,
  criteresSansSource: readonly string[] | undefined,
): readonly CriterePeche[] {
  const set = new Set<string>(
    (criteresSansSource ?? []).map((c) => c.trim().toLowerCase()),
  );
  if (!catalogueSources) {
    return Object.freeze(CRITERES_PECHE.filter((c) => set.has(c)));
  }
  for (const [cle, val] of Object.entries(catalogueSources)) {
    if (
      val === null ||
      typeof val !== "object" ||
      (val as { sourceGratuite?: unknown }).sourceGratuite !== false
    ) {
      continue;
    }
    const norm = cle.trim().toLowerCase();
    const estMarine =
      norm === "marines" || norm === "marine" || norm === "open-meteo-marine";
    set.add(estMarine ? "houle" : norm);
  }
  return Object.freeze(CRITERES_PECHE.filter((c) => set.has(c)));
}

/**
 * Indique si la source marine est retirée du catalogue (sans source gratuite).
 *
 * @param catalogueSources - Catalogue sources.
 * @returns Valeur de type `boolean`.
 */
export function estSourceMarineRetiree(
  catalogueSources: Readonly<Record<string, unknown>> | undefined,
): boolean {
  if (!catalogueSources) {
    return false;
  }
  return ["marines", "marine", "houle", "open-meteo-marine"].some((cle) => {
    const entry = catalogueSources[cle];
    return (
      entry !== null &&
      typeof entry === "object" &&
      (entry as { sourceGratuite?: unknown }).sourceGratuite === false
    );
  });
}

/**
 * Résout les seuils de fraîcheur depuis le jeu de paramètres injecté.
 *
 * @param params - Params.
 * @returns Valeur de type `SeuilsFraicheurPeche`.
 */
export function resoudreSeuilsFraicheur(
  params: Readonly<Record<string, unknown>> | undefined,
): SeuilsFraicheurPeche {
  const jeu = params ?? {};
  // Même lecture que la consultation d'une zone : clé en heures d'abord,
  // puis clé du catalogue en minutes.
  const ageMaxVigH = lireSeuilHeures(jeu, ["age_max.vigilances"], 0);
  const ageMaxVigMin =
    ageMaxVigH > 0
      ? ageMaxVigH * 60
      : lireSeuilHeures(
          jeu,
          ["METEO.age_max_vigilances_min"],
          DEFAUT_AGE_MAX_VIGILANCES_H * 60,
        );
  return {
    ageMaxPrevisionsH: lireSeuilHeures(
      jeu,
      ["METEO.age_max_previsions_h", "age_max.previsions"],
      DEFAUT_AGE_MAX_PREVISIONS_H,
    ),
    ageMaxMarinesH: lireSeuilHeures(
      jeu,
      ["METEO.age_max_marines_h", "age_max.marines"],
      DEFAUT_AGE_MAX_MARINES_H,
    ),
    ageMaxVigilancesH: ageMaxVigMin / 60,
    fenetrePluieH: lireSeuilHeures(
      jeu,
      ["CALC.fenetre_pluies_recentes_h"],
      DEFAUT_FENETRE_PLUIE_H,
    ),
  };
}
