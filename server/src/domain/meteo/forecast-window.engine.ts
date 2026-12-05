/**
 * [SRV-DOM-014] Prévisions heure par heure et par jour sur 3 jours pour les
 * zones d'un itinéraire ou d'un spot (`SPEC-METEO-03`, `R-18`, `ADR-005`).
 *
 * Instant, horizon, âge maximal et fuseau sont injectés. Les heures passées
 * du jour même sont retirées de la vue ; une heure ou mesure absente reste
 * indisponible sans extrapolation (`R-07`).
 *
 * @packageDocumentation
 */
import {
  CRENEAUX_PAR_JOUR,
  ETAT_FRAICHEUR_COURANTE,
  HORIZON_PREVISIONS_JOURS,
  MOTIF_METEO_HORS_ZONE,
  NATURE_DATE_RECEPTION,
  SECTEUR_HORS_ZONE,
  type NatureDate,
} from "@meteosport/shared/constants/weather.constants.js";
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";

import {
  evaluerFraicheur,
  formulerMessageIndisponibilite,
} from "./freshness.engine.js";
import {
  construireCreneau,
  heureLocaleCourante,
  indexerPrevisions,
  joursDeLHorizon,
  parserMs,
  type CreneauAffiche,
  type PrevisionHoraireBrute,
  type SyntheseAffichee,
} from "./forecast-window-creneau.helper.js";
import { synthetiserJour } from "./forecast-window-synthese.helper.js";

/** Paquet de prévisions d'une zone (forme service ou dépôt). */
export interface PaquetPrevisionsZone {
  readonly zoneId?: string;
  readonly nom?: string;
  readonly nomZone?: string;
  readonly dateMiseAJour?: string | Date | null;
  readonly ageMaxHeures?: number;
  readonly previsionsHoraires?: readonly PrevisionHoraireBrute[];
  readonly jours?: readonly string[];
}

/** Contexte de préparation des prévisions d'une zone. */
export interface ContextePrevisionsZone {
  readonly zoneId: string;
  readonly nomZone?: string;
  readonly previsionsHoraires: readonly PrevisionHoraireBrute[];
  readonly instant: string | Date;
  readonly dateMiseAJour?: string | Date | null;
  /** Nature de `dateMiseAJour` : producteur par défaut (`REQ-104`). */
  readonly natureDate?: NatureDate;
  readonly ageMaxHeures: number;
  readonly fuseau?: string;
  readonly horizonJours?: number;
  readonly joursDeclares?: readonly string[];
}

/** Jour de prévisions affiché. */
export interface JourPrevisionsAffiche {
  readonly date: string;
  readonly heures: readonly CreneauAffiche[];
  readonly synthese: SyntheseAffichee;
}

/** Résultat des prévisions sur l'horizon. */
export interface ResultatPrevisionsZone {
  readonly zoneId: string;
  readonly nomZone: string;
  readonly fraicheur: ReturnType<typeof evaluerFraicheur>;
  readonly jours: readonly JourPrevisionsAffiche[];
  readonly message: string | null;
  readonly dateMiseAJour: string | null;
}

/** Contexte des prévisions d'un spot (zone déjà résolue ou absente). */
export interface ContextePrevisionsSpot {
  readonly spotId: string;
  readonly zoneId: string | null;
  readonly previsionsParZone: Readonly<
    Record<string, Readonly<PaquetPrevisionsZone>>
  >;
  readonly instant: string | Date;
  readonly ageMaxHeures: number;
  readonly fuseau?: string;
  readonly horizonJours?: number;
}

/**
 * Prépare la vue 3 jours / heure par heure d'une zone (`SPEC-METEO-03`).
 *
 * @param contexte - Zone, prévisions, instant et paramètres injectés.
 * @returns Jours affichés (vides si non courantes) et fraîcheur.
 * @throws {RangeError} Si l'instant ou l'âge maximal est invalide.
 */
export function preparerPrevisions(
  contexte: Readonly<ContextePrevisionsZone>,
): ResultatPrevisionsZone {
  const instantMs = parserMs(contexte.instant);
  if (instantMs === null) {
    throw new RangeError("instant : date valide attendue");
  }
  if (
    typeof contexte.ageMaxHeures !== "number" ||
    !Number.isFinite(contexte.ageMaxHeures)
  ) {
    throw new RangeError("ageMaxHeures : nombre fini attendu");
  }
  const instant = new Date(instantMs);
  const horizon =
    typeof contexte.horizonJours === "number" && contexte.horizonJours > 0
      ? Math.floor(contexte.horizonJours)
      : HORIZON_PREVISIONS_JOURS;
  const enReception = contexte.natureDate === NATURE_DATE_RECEPTION;
  const fraicheur = evaluerFraicheur({
    dateMiseAJourSource: enReception ? null : (contexte.dateMiseAJour ?? null),
    dateReception: enReception ? (contexte.dateMiseAJour ?? null) : null,
    ageMaxHeures: contexte.ageMaxHeures,
    maintenant: instant,
  });
  const nomZone = contexte.nomZone ?? contexte.zoneId;
  const dateMaj = fraicheur.date;
  if (fraicheur.etat !== ETAT_FRAICHEUR_COURANTE) {
    return Object.freeze({
      zoneId: contexte.zoneId,
      nomZone,
      fraicheur,
      jours: Object.freeze([]),
      message:
        fraicheur.etat === "indisponible"
          ? "Prévisions indisponibles."
          : "Prévisions périmées.",
      dateMiseAJour: dateMaj,
    });
  }

  const joursCibles = joursDeLHorizon(instant, horizon);
  const index = indexerPrevisions(
    contexte.previsionsHoraires,
    contexte.joursDeclares ?? joursCibles,
  );
  const heureCourante = heureLocaleCourante(instant);
  const jourCourant = joursCibles[0] ?? "";
  const jours = joursCibles.map((date) =>
    construireJour(index, date, date === jourCourant ? heureCourante : 0),
  );

  return Object.freeze({
    zoneId: contexte.zoneId,
    nomZone,
    fraicheur,
    jours: Object.freeze(jours),
    message: null,
    dateMiseAJour: dateMaj,
  });
}

/**
 * Prépare les prévisions d'un spot rattaché (ou non) à une zone.
 *
 * @param contexte - Spot, zone éventuelle et paquets par zone.
 * @returns Prévisions de la zone, ou indisponibilité hors découpage.
 * @throws {RangeError} Si l'instant est invalide.
 */
export function preparerPrevisionsSpot(
  contexte: Readonly<ContextePrevisionsSpot>,
): ResultatPrevisionsZone | ResultatSpotHorsZone {
  if (contexte.zoneId === null || contexte.zoneId === "") {
    return resultatSpotHorsZone(contexte.spotId);
  }
  const paquet = contexte.previsionsParZone[contexte.zoneId];
  if (paquet === undefined) {
    return resultatSpotHorsZone(contexte.spotId);
  }
  return preparerPrevisions({
    zoneId: contexte.zoneId,
    nomZone: paquet.nomZone ?? paquet.nom ?? contexte.zoneId,
    previsionsHoraires: paquet.previsionsHoraires ?? [],
    instant: contexte.instant,
    dateMiseAJour: paquet.dateMiseAJour ?? null,
    ageMaxHeures: paquet.ageMaxHeures ?? contexte.ageMaxHeures,
    fuseau: contexte.fuseau ?? FUSEAU_REUNION,
    horizonJours: contexte.horizonJours,
    joursDeclares: paquet.jours,
  });
}

/** Résultat d'un spot hors découpage (aucune valeur empruntée). */
export interface ResultatSpotHorsZone {
  readonly spotId: string;
  readonly zoneId: null;
  readonly indisponible: true;
  readonly motif: typeof MOTIF_METEO_HORS_ZONE;
  readonly message: string;
  readonly jours: readonly [];
  readonly temperatureC: null;
  readonly pluieMm: null;
  readonly ventMoyenKmh: null;
  readonly rafalesKmh: null;
  readonly ensoleillement: null;
  readonly dateMiseAJour: null;
}

/**
 * Construit le résultat hors zone d'un spot.
 *
 * @param spotId - Identifiant du spot.
 * @returns Structure sans aucune valeur météo.
 */
function resultatSpotHorsZone(spotId: string): ResultatSpotHorsZone {
  const message = formulerMessageIndisponibilite({
    typeDonnee: "previsions",
    secteur: { type: SECTEUR_HORS_ZONE, nom: spotId },
    motif: MOTIF_METEO_HORS_ZONE,
  });
  return Object.freeze({
    spotId,
    zoneId: null,
    indisponible: true as const,
    motif: MOTIF_METEO_HORS_ZONE,
    message,
    jours: Object.freeze<[]>([]),
    temperatureC: null,
    pluieMm: null,
    ventMoyenKmh: null,
    rafalesKmh: null,
    ensoleillement: null,
    dateMiseAJour: null,
  });
}

/**
 * Construit un jour affiché à partir de l'heure de début inclusive.
 *
 * @param index - Index des prévisions.
 * @param date - Jour civil.
 * @param heureDebut - Première heure à afficher (0…23).
 * @returns Jour figé.
 */
function construireJour(
  index: Parameters<typeof construireCreneau>[0],
  date: string,
  heureDebut: number,
): JourPrevisionsAffiche {
  const heures: CreneauAffiche[] = [];
  for (let h = heureDebut; h < CRENEAUX_PAR_JOUR; h += 1) {
    heures.push(construireCreneau(index, date, h));
  }
  return Object.freeze({
    date,
    heures: Object.freeze(heures),
    synthese: synthetiserJour(heures),
  });
}
