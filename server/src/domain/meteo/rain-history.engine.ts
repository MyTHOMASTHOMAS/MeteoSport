/**
 * [SRV-DOM-012] Cumul des pluies récentes d'une zone sur la fenêtre
 * paramétrée à partir de l'historique horaire ; heure manquante ou trop
 * ancienne (`P-12`) rendue non évaluable (`SPEC-METEO-05`, `R-10`,
 * `REQ-103`, `ADR-005`).
 *
 * Période = dernières heures **terminées** (`P-10`) : début inclus, fin
 * exclue, repérées par leur heure de début. Instant, durée, âge maximal
 * et fuseau sont injectés.
 *
 * @packageDocumentation
 */
import {
  ajouterDuree,
  instantReunion,
  jourReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

import {
  cumulIndisponible,
  parserMs,
  sommerHeuresPeriode,
  validerScalairesCumul,
  zoneHorsDecoupage,
  type ReleveNormalise,
} from "./rain-history-period.helper.js";

/**
 * Relevé horaire de pluie accepté par le moteur (forme tests ou dépôt).
 * Une seule des paires de champs suffit.
 */
export interface PluieHoraireEntree {
  /** Début d'heure (ISO) — forme tests / services. */
  readonly debutIso?: string | Date;
  /** Début d'heure — forme dépôt `RelevePluieStocke`. */
  readonly creneau?: string | Date;
  /** Hauteur en mm — forme tests. */
  readonly pluieMm?: number | null;
  /** Hauteur en mm — forme dépôt. */
  readonly hauteur?: number | null;
  /** Date de mise à jour — forme tests. */
  readonly dateMiseAJour?: string | Date;
  /** Date de mise à jour — forme dépôt. */
  readonly majLe?: string | Date;
  /** Zone (ignorée si l'historique est déjà indexé par zone). */
  readonly zoneId?: string;
}

/** Contexte d'un cumul de pluies. */
export interface ContexteCumulPluies {
  /** Zone demandée. */
  readonly zoneId: string;
  /** Instant de référence (ISO). */
  readonly instantIso: string | Date;
  /** Durée de la fenêtre, en heures terminées. */
  readonly dureeHeures: number;
  /** Âge maximal d'une prévision de pluie, en heures (`P-12`). */
  readonly ageMaxHeures: number;
  /** Fuseau IANA (La Réunion en production et en tests). */
  readonly fuseau: string;
  /** Historiques par zone (non filtrés a priori). */
  readonly historiques: Readonly<Record<string, readonly PluieHoraireEntree[]>>;
  /** Identifiants du découpage courant ; zone absente ⇒ indisponible. */
  readonly zonesDecoupage?: readonly string[];
}

/** Période couverte par un cumul disponible. */
export interface PeriodeCumul {
  /** Début inclus (ISO). */
  readonly debutIso: string;
  /** Fin exclue (ISO). */
  readonly finIso: string;
}

/**
 * Résultat du cumul : disponible avec valeur exacte, ou indisponible
 * sans aucun total partiel (`SPEC-METEO-05` AC-3).
 */
export type ResultatCumulPluies =
  | {
      readonly disponible: true;
      readonly cumulMm: number;
      readonly periode: PeriodeCumul;
    }
  | {
      readonly disponible: false;
      readonly cumulMm: null;
      readonly periode: PeriodeCumul | null;
    };

/**
 * Normalise une entrée hétérogène en relevé exploitable.
 *
 * @param entree - Ligne d'historique.
 * @returns Relevé normalisé, ou `null` si le début d'heure est absent.
 */
function normaliserReleve(
  entree: Readonly<PluieHoraireEntree>,
): ReleveNormalise | null {
  const debutMs = parserMs(entree.debutIso ?? entree.creneau);
  if (debutMs === null) {
    return null;
  }
  const aClePluie =
    Object.prototype.hasOwnProperty.call(entree, "pluieMm") ||
    Object.prototype.hasOwnProperty.call(entree, "hauteur");
  const brut = aClePluie
    ? entree.pluieMm !== undefined
      ? entree.pluieMm
      : entree.hauteur
    : undefined;
  const aValeurPluie = typeof brut === "number" && Number.isFinite(brut);
  return Object.freeze({
    debutMs,
    pluieMm: aValeurPluie ? Number(brut) : null,
    majMs: parserMs(entree.dateMiseAJour ?? entree.majLe),
    aValeurPluie,
  });
}

/**
 * Indexe l'historique d'une zone par début d'heure (ms).
 * En cas de doublon, conserve la mise à jour la plus récente.
 *
 * @param lignes - Relevés bruts.
 * @returns Map début → relevé.
 */
function indexerParDebut(
  lignes: readonly PluieHoraireEntree[],
): ReadonlyMap<number, ReleveNormalise> {
  const index = new Map<number, ReleveNormalise>();
  for (const ligne of lignes) {
    const normalise = normaliserReleve(ligne);
    if (normalise === null) {
      continue;
    }
    const existant = index.get(normalise.debutMs);
    if (existant === undefined) {
      index.set(normalise.debutMs, normalise);
      continue;
    }
    const majExistant = existant.majMs ?? Number.NEGATIVE_INFINITY;
    const majNouveau = normalise.majMs ?? Number.NEGATIVE_INFINITY;
    if (majNouveau >= majExistant) {
      index.set(normalise.debutMs, normalise);
    }
  }
  return index;
}

/**
 * Calcule le début de l'heure civile courante dans le fuseau Réunion.
 *
 * @param instant - Instant absolu.
 * @returns Instant du début d'heure locale.
 * @throws {RangeError} Si l'instant est invalide.
 */
function debutHeureCourante(instant: Readonly<Date>): Date {
  const c = versFuseauReunion(instant);
  const hh = String(c.heure).padStart(2, "0");
  return instantReunion(jourReunion(instant), `${hh}:00`);
}

/**
 * Calcule le cumul des pluies d'une zone sur les heures terminées.
 *
 * @param contexte - Zone, instant, durée, âge max, historiques.
 * @returns Cumul exact et période, ou indisponible sans estimation.
 * @throws {RangeError} Si l'instant, la durée, l'âge max ou le fuseau est invalide.
 */
export function calculerCumulPluies(
  contexte: Readonly<ContexteCumulPluies>,
): ResultatCumulPluies {
  const instantMs = validerScalairesCumul(contexte);
  if (zoneHorsDecoupage(contexte)) {
    return cumulIndisponible(null);
  }

  const instant = new Date(instantMs);
  const fin = debutHeureCourante(instant);
  const debut = ajouterDuree(fin, -contexte.dureeHeures * 60);
  const periode: PeriodeCumul = Object.freeze({
    debutIso: debut.toISOString(),
    finIso: fin.toISOString(),
  });

  const historiqueZone = contexte.historiques[contexte.zoneId] ?? [];
  const resultat: ResultatCumulPluies = sommerHeuresPeriode({
    debut,
    fin,
    index: indexerParDebut(historiqueZone),
    ageMaxHeures: contexte.ageMaxHeures,
    periode,
  });
  return resultat;
}
