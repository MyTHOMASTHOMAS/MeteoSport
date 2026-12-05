/**
 * @pendingAudit Sous-module extrait de `weather-collection.service.ts`
 * (SRV-SVC-021) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) :
 * conversion et persistance des prévisions horaires et de l'historique des pluies.
 *
 * @packageDocumentation
 */
import {
  TYPE_DONNEE_ENSOLEILLEMENT,
  TYPE_DONNEE_PLUIE,
  TYPE_DONNEE_TEMPERATURE,
  TYPE_DONNEE_VENT,
  type NatureDate,
} from "@meteosport/shared/constants/weather.constants.js";

import type {
  DepotMeteo,
  PrevisionHoraireStockee,
  RelevePluieStocke,
} from "../../types/weather-repository.types.js";
import type { ReponseSourceDatee } from "../../types/weather-source.types.js";

/** Nombre de millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/**
 * Vérifie qu'une valeur inconnue est un objet non nul et non tableau.
 *
 * @param valeur - Valeur candidate.
 * @returns `true` si c'est un dictionnaire exploitable.
 */
export function estObjet(
  valeur: unknown,
): valeur is Readonly<Record<string, unknown>> {
  return (
    valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)
  );
}

/**
 * Tronque une date à l'heure pleine inférieure (contrainte `heure_pleine_ck`).
 *
 * @param date - Date source.
 * @returns Date alignée sur l'heure pleine UTC.
 */
export function tronquerHeurePleine(date: Readonly<Date>): Date {
  return new Date(Math.floor(date.getTime() / MS_PAR_HEURE) * MS_PAR_HEURE);
}

/**
 * Parse un champ date/ISO ou renvoie `null`.
 *
 * @param brut - Valeur candidate.
 * @returns Date valide ou `null`.
 */
export function parserDateCollecte(brut: unknown): Date | null {
  if (brut instanceof Date) {
    return Number.isNaN(brut.getTime()) ? null : brut;
  }
  if (typeof brut === "string" && brut.length > 0) {
    const date = new Date(brut);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof brut === "number" && Number.isFinite(brut)) {
    const date = new Date(brut);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  return null;
}

/**
 * Parse un nombre fini ou renvoie `null`.
 *
 * @param brut - Valeur candidate.
 * @returns Nombre fini ou `null`.
 */
export function nombreFini(brut: unknown): number | null {
  return typeof brut === "number" && Number.isFinite(brut) ? brut : null;
}

/**
 * Résout l'heure pleine d'un créneau horaire brut.
 *
 * @param item - Créneau brut.
 * @param majLe - Date de mise à jour de référence (repli si seule `heure` courte).
 * @returns Date alignée sur l'heure pleine, ou `null`.
 */
export function resoudreCreneauHoraire(
  item: Readonly<Record<string, unknown>>,
  majLe: Readonly<Date>,
): Date | null {
  const iso = parserDateCollecte(
    item.creneauUtc ?? item.debutIso ?? item.creneau,
  );
  if (iso !== null) {
    return tronquerHeurePleine(iso);
  }
  const heure = typeof item.heure === "string" ? item.heure : null;
  if (heure === null) {
    return null;
  }
  const match = heure.match(/^(\d{2}):(\d{2})/);
  if (match === null) {
    return null;
  }
  const d = new Date(majLe.getTime());
  d.setUTCHours(Number(match[1]), 0, 0, 0);
  return d;
}

/**
 * Extrait les entrées d'un champ tableau d'objets dans un payload.
 *
 * @param donnees - Charge utile brute.
 * @param cles - Noms de propriétés candidats.
 * @returns Tableau d'objets, ou `null` si aucune propriété n'est un tableau.
 */
export function extraireTableauObjets(
  donnees: unknown,
  cles: readonly string[],
): readonly Readonly<Record<string, unknown>>[] | null {
  if (!estObjet(donnees)) {
    return null;
  }
  for (const cle of cles) {
    const brut = donnees[cle];
    if (Array.isArray(brut)) {
      return brut.filter(estObjet);
    }
  }
  return null;
}

/**
 * Enregistre les relevés de pluie uniquement si `majLe` n'est pas antérieure
 * à la donnée déjà en historique pour le même créneau (`SPEC-METEO-05` CL-3).
 *
 * @param depot - Dépôt météo.
 * @param zoneId - Identifiant de zone.
 * @param candidats - Relevés candidats.
 */
async function persisterPluiesSiPlusRecentes(
  depot: DepotMeteo,
  zoneId: string,
  candidats: readonly RelevePluieStocke[],
): Promise<void> {
  if (candidats.length === 0) {
    return;
  }
  const minMs = Math.min(...candidats.map((c) => c.creneau.getTime()));
  const maxMs = Math.max(...candidats.map((c) => c.creneau.getTime()));
  const existants = await depot.lireHistoriquePluies(zoneId, {
    depuis: new Date(minMs),
    jusqua: new Date(maxMs + 1),
  });
  const majExistante = new Map<number, number>();
  for (const e of existants) {
    majExistante.set(e.creneau.getTime(), e.majLe.getTime());
  }
  const retenus = candidats.filter((c) => {
    const prev = majExistante.get(c.creneau.getTime());
    return prev === undefined || c.majLe.getTime() >= prev;
  });
  if (retenus.length > 0) {
    await depot.enregistrerRelevesPluie(retenus);
  }
}

/** Contexte d'accumulation d'un créneau de prévision. */
interface ContexteAccumulationPrevision {
  readonly zoneId: string;
  readonly sourceId: string;
  readonly majLe: Readonly<Date>;
  readonly natureDate?: NatureDate;
  readonly series: PrevisionHoraireStockee[];
  readonly pluies: RelevePluieStocke[];
}

/** Options de persistance des prévisions et pluies. */
export interface OptionsPersistancePrevisions {
  /** Dépôt météo. */
  readonly depot: DepotMeteo;
  /** Code de la source. */
  readonly sourceId: string;
  /** Identifiant de la zone. */
  readonly zoneId: string;
  /** Réponse datée. */
  readonly reponse: ReponseSourceDatee;
  /** Horodatage effectif. */
  readonly majLe: Readonly<Date>;
  /** Nature de l'horodatage (producteur par défaut). */
  readonly natureDate?: NatureDate;
}

/**
 * Convertit un créneau brut en lignes `serie_meteo` et éventuel relevé de pluie.
 *
 * @param item - Créneau horaire brut.
 * @param ctx - Contexte et accumulateurs.
 */
function accumulerCreneauPrevision(
  item: Readonly<Record<string, unknown>>,
  ctx: Readonly<ContexteAccumulationPrevision>,
): void {
  const { zoneId, sourceId, majLe, natureDate, series, pluies } = ctx;
  const creneau = resoudreCreneauHoraire(item, majLe);
  if (creneau === null) {
    return;
  }
  const temp = nombreFini(item.temperatureC ?? item.temperature);
  const pluie = nombreFini(item.pluieMm ?? item.pluie);
  const vent = nombreFini(item.ventMoyenKmh ?? item.vent);
  const ensol = nombreFini(item.ensoleillementS ?? item.ensoleillement);

  if (temp !== null) {
    series.push({
      zoneId,
      creneau,
      typeDonnee: TYPE_DONNEE_TEMPERATURE,
      valeur: temp,
      source: sourceId,
      majLe,
      natureDate,
    });
  }
  if (pluie !== null && pluie >= 0) {
    series.push({
      zoneId,
      creneau,
      typeDonnee: TYPE_DONNEE_PLUIE,
      valeur: pluie,
      source: sourceId,
      majLe,
      natureDate,
    });
    pluies.push({
      zoneId,
      creneau,
      hauteur: pluie,
      source: sourceId,
      majLe,
      natureDate,
    });
  }
  if (vent !== null && vent >= 0) {
    series.push({
      zoneId,
      creneau,
      typeDonnee: TYPE_DONNEE_VENT,
      valeur: vent,
      source: sourceId,
      majLe,
      natureDate,
    });
  }
  if (ensol !== null && ensol >= 0) {
    series.push({
      zoneId,
      creneau,
      typeDonnee: TYPE_DONNEE_ENSOLEILLEMENT,
      valeur: ensol,
      source: sourceId,
      majLe,
      natureDate,
    });
  }
}

/**
 * Persiste les prévisions horaires et alimente `historique_pluie` (`SPEC-METEO-05`).
 *
 * @param options - Paramètres de persistance des prévisions.
 * @returns Promesse résolue après persistance.
 */
export async function persisterPrevisionsEtPluies(
  options: Readonly<OptionsPersistancePrevisions>,
): Promise<void> {
  const { depot, sourceId, zoneId, reponse, majLe, natureDate } = options;
  const items = extraireTableauObjets(reponse.donnees, [
    "creneaux",
    "previsionsHoraires",
  ]);
  if (items === null) {
    await depot.enregistrerPrevisions([
      {
        zoneId,
        creneau: tronquerHeurePleine(majLe),
        typeDonnee: TYPE_DONNEE_TEMPERATURE,
        valeur: 0,
        source: sourceId,
        majLe,
        natureDate,
      },
    ]);
    return;
  }

  const series: PrevisionHoraireStockee[] = [];
  const pluies: RelevePluieStocke[] = [];
  const ctx: ContexteAccumulationPrevision = {
    zoneId,
    sourceId,
    majLe,
    natureDate,
    series,
    pluies,
  };
  for (const item of items) {
    accumulerCreneauPrevision(item, ctx);
  }
  if (series.length > 0) {
    await depot.enregistrerPrevisions(series);
  }
  await persisterPluiesSiPlusRecentes(depot, zoneId, pluies);
}
