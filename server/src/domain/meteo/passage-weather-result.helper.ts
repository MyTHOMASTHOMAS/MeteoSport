/**
 * @pendingAudit Découpe de `passage-weather.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : construction des parties
 * disponibles / indisponibles (`SPEC-METEO-04`).
 *
 * @packageDocumentation
 */
import {
  MOTIF_METEO_HORS_ZONE,
  SECTEUR_HORS_ZONE,
  type MotifIndisponibiliteMeteo,
} from "@meteosport/shared/constants/weather.constants.js";

import { formulerMessageIndisponibilite } from "./freshness.engine.js";
import {
  mesureOuNull,
  parserMs,
  type PrevisionHoraireBrute,
} from "./forecast-window-creneau.helper.js";
import {
  isoDepuisMs,
  type PlageCreneauPassage,
} from "./passage-weather-split.helper.js";
import type {
  ContexteMeteoPassage,
  MesuresPassage,
  MeteoPartiePassage,
} from "./passage-weather.types.js";

/** Paramètres communs d'une partie indisponible. */
export interface ParamsIndispo {
  readonly contexte: Readonly<ContexteMeteoPassage>;
  readonly plage: Readonly<PlageCreneauPassage>;
  readonly longueurKm: number | undefined;
  readonly zoneId: string | null;
  readonly nomZone: string | null;
  readonly dateMiseAJour: string | null;
  readonly motif: MotifIndisponibiliteMeteo;
  readonly message: string;
  readonly heureNonCouverte?: string | null;
}

/** Paramètres d'une partie disponible. */
export interface ParamsDispo {
  readonly contexte: Readonly<ContexteMeteoPassage>;
  readonly plage: Readonly<PlageCreneauPassage>;
  readonly longueurKm: number | undefined;
  readonly zoneId: string;
  readonly nomZone: string;
  readonly dateMiseAJour: string | null;
  readonly prevision: PrevisionHoraireBrute;
}

/**
 * Construit une partie hors découpage (aucune valeur, aucun emprunt).
 *
 * @param contexte - Contexte d'entrée.
 * @param plage - Plage.
 * @param longueurKm - Longueur éventuelle.
 * @returns Partie figée.
 */
export function partieHorsZone(
  contexte: Readonly<ContexteMeteoPassage>,
  plage: Readonly<PlageCreneauPassage>,
  longueurKm: number | undefined,
): MeteoPartiePassage {
  return partieIndispo({
    contexte,
    plage,
    longueurKm,
    zoneId: null,
    nomZone: null,
    dateMiseAJour: null,
    motif: MOTIF_METEO_HORS_ZONE,
    message: formulerMessageIndisponibilite({
      typeDonnee: "previsions",
      secteur: {
        type: SECTEUR_HORS_ZONE,
        nom: contexte.tronconId ?? "tronçon",
      },
      motif: MOTIF_METEO_HORS_ZONE,
    }),
  });
}

/**
 * Construit une partie indisponible motivée, sans mesure.
 *
 * @param p - Paramètres.
 * @returns Partie figée.
 */
export function partieIndispo(p: Readonly<ParamsIndispo>): MeteoPartiePassage {
  return figerPartie({
    contexte: p.contexte,
    plage: p.plage,
    longueurKm: p.longueurKm,
    zoneId: p.zoneId,
    nomZone: p.nomZone,
    heurePrevision: null,
    dateMiseAJour: p.dateMiseAJour,
    disponible: false,
    motif: p.motif,
    message: p.message,
    // `heureNonCouverte` uniquement pour `hors_periode` (CASE-METEO-18) ;
    // hors zone / périmé : le créneau n'est pas le motif.
    heureNonCouverte: p.heureNonCouverte ?? null,
    mesures: {
      temperatureC: null,
      pluieMm: null,
      ventMoyenKmh: null,
      rafalesKmh: null,
      ensoleillement: null,
    },
  });
}

/**
 * Construit une partie disponible avec les mesures du créneau.
 *
 * @param p - Paramètres.
 * @returns Partie figée.
 */
export function partieDisponible(p: Readonly<ParamsDispo>): MeteoPartiePassage {
  const heurePrevision =
    p.prevision.debutIso !== undefined && p.prevision.debutIso !== null
      ? p.prevision.debutIso instanceof Date
        ? p.prevision.debutIso.toISOString()
        : String(p.prevision.debutIso)
      : isoDepuisMs(p.plage.creneauMs);
  return figerPartie({
    contexte: p.contexte,
    plage: p.plage,
    longueurKm: p.longueurKm,
    zoneId: p.zoneId,
    nomZone: p.nomZone,
    heurePrevision,
    dateMiseAJour: p.dateMiseAJour,
    disponible: true,
    motif: null,
    message: null,
    heureNonCouverte: null,
    mesures: {
      temperatureC: mesureOuNull(p.prevision.temperatureC),
      pluieMm: mesureOuNull(p.prevision.pluieMm),
      ventMoyenKmh: mesureOuNull(p.prevision.ventMoyenKmh),
      rafalesKmh: mesureOuNull(p.prevision.rafalesKmh),
      ensoleillement: mesureOuNull(p.prevision.ensoleillement),
    },
  });
}

/** Assemblage final d'une partie. */
interface ParamsFiger {
  readonly contexte: Readonly<ContexteMeteoPassage>;
  readonly plage: Readonly<PlageCreneauPassage>;
  readonly longueurKm: number | undefined;
  readonly zoneId: string | null;
  readonly nomZone: string | null;
  readonly heurePrevision: string | null;
  readonly dateMiseAJour: string | null;
  readonly disponible: boolean;
  readonly motif: MotifIndisponibiliteMeteo | null;
  readonly message: string | null;
  readonly heureNonCouverte: string | null;
  readonly mesures: MesuresPassage;
}

/**
 * Fige une partie de passage avec les champs attendus par les tests.
 *
 * @param p - Champs calculés.
 * @returns Partie immutable.
 */
function figerPartie(p: Readonly<ParamsFiger>): MeteoPartiePassage {
  const base: MeteoPartiePassage = {
    zoneId: p.zoneId,
    nomZone: p.nomZone,
    debutIso: isoDepuisMs(p.plage.debutMs),
    finIso: isoDepuisMs(p.plage.finMs),
    heurePrevision: p.heurePrevision,
    dateMiseAJour: p.dateMiseAJour,
    disponible: p.disponible,
    indisponible: !p.disponible,
    motif: p.motif,
    motifIndisponibilite: p.motif,
    statut: p.motif,
    message: p.message,
    heureNonCouverte: p.heureNonCouverte,
    temperatureC: p.mesures.temperatureC,
    pluieMm: p.mesures.pluieMm,
    ventMoyenKmh: p.mesures.ventMoyenKmh,
    rafalesKmh: p.mesures.rafalesKmh,
    ensoleillement: p.mesures.ensoleillement,
  };
  return Object.freeze({
    ...base,
    ...(p.contexte.tronconId !== undefined
      ? { tronconId: p.contexte.tronconId }
      : {}),
    ...(p.contexte.sens !== undefined ? { sens: p.contexte.sens } : {}),
    ...(p.longueurKm !== undefined ? { longueurKm: p.longueurKm } : {}),
  });
}

/**
 * Normalise une date de mise à jour : conserve la chaîne d'origine si valide.
 *
 * @param valeur - Date candidate.
 * @returns Chaîne ISO ou d'origine, ou `null`.
 */
export function isoOuNull(
  valeur: string | Date | null | undefined,
): string | null {
  if (typeof valeur === "string" && parserMs(valeur) !== null) {
    return valeur;
  }
  if (valeur instanceof Date && Number.isFinite(valeur.getTime())) {
    return valeur.toISOString();
  }
  return null;
}
