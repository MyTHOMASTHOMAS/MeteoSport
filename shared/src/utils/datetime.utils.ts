/**
 * [SHD-UTL-001] Conversions explicites vers le fuseau de La Réunion, test
 * « même jour » (`R-18`) et ajout de durées (`SPEC-TRAIL-01`, `ADR-011`).
 *
 * Aucune lecture d'horloge : tout instant est reçu en argument. Les calculs
 * s'appuient sur `Intl.DateTimeFormat` (fuseau IANA `Indian/Reunion`), donc
 * restent justes quel que soit le fuseau du processus (`TZ=UTC` en test).
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "../constants/territory.constants.js";

/** Nombre de millisecondes dans une minute. */
export const MS_PAR_MINUTE = 60_000;

/** Composantes calendaires et horaires d'un instant, lues à La Réunion. */
export interface ComposantesDateLocale {
  /** Année sur quatre chiffres. */
  readonly annee: number;
  /** Mois de 1 à 12. */
  readonly mois: number;
  /** Jour du mois de 1 à 31. */
  readonly jour: number;
  /** Heure de 0 à 23. */
  readonly heure: number;
  /** Minute de 0 à 59. */
  readonly minute: number;
  /** Seconde de 0 à 59. */
  readonly seconde: number;
}

const MOTIF_JOUR = /^(\d{4})-(\d{2})-(\d{2})$/u;
const MOTIF_HEURE = /^([01]\d|2[0-3]):([0-5]\d)$/u;

/**
 * Vérifie qu'une valeur est une date valide.
 *
 * @param valeur - Valeur reçue (typée `Date`, contrôlée à l'exécution).
 * @param nom - Nom de l'argument, repris dans le message d'erreur.
 * @returns L'horodatage en millisecondes depuis l'époque Unix.
 * @throws {RangeError} Si la valeur n'est pas une `Date` ou est invalide.
 */
function horodatageValide(valeur: Readonly<Date>, nom: string): number {
  if (!(valeur instanceof Date)) {
    throw new RangeError(`${nom} : date attendue`);
  }
  const ms = valeur.getTime();
  if (Number.isNaN(ms)) {
    throw new RangeError(`${nom} : date invalide`);
  }
  return ms;
}

/**
 * Vérifie qu'une durée est un nombre fini.
 *
 * @param valeur - Durée reçue.
 * @param nom - Nom de l'argument, repris dans le message d'erreur.
 * @returns La durée inchangée.
 * @throws {RangeError} Si la durée n'est pas un nombre fini.
 */
function dureeValide(valeur: number, nom: string): number {
  if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
    throw new RangeError(`${nom} : durée finie attendue`);
  }
  return valeur;
}

/**
 * Lit une partie numérique produite par `Intl.DateTimeFormat#formatToParts`.
 *
 * @param parties - Parties formatées.
 * @param type - Type de partie recherché.
 * @returns La valeur numérique de la partie (0 si absente).
 */
function lirePartie(
  parties: readonly Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): number {
  const partie = parties.find((p) => p.type === type);
  return partie === undefined ? 0 : Number(partie.value);
}

/**
 * Convertit un instant en composantes calendaires et horaires de La Réunion.
 *
 * @param instant - Instant absolu à convertir.
 * @returns Les composantes locales (année, mois, jour, heure, minute, seconde).
 * @throws {RangeError} Si `instant` n'est pas une date valide.
 */
export function versFuseauReunion(
  instant: Readonly<Date>,
): ComposantesDateLocale {
  const ms = horodatageValide(instant, "instant");
  const formateur = new Intl.DateTimeFormat("en-CA", {
    timeZone: FUSEAU_REUNION,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const parties = formateur.formatToParts(ms);
  return Object.freeze({
    annee: lirePartie(parties, "year"),
    mois: lirePartie(parties, "month"),
    jour: lirePartie(parties, "day"),
    heure: lirePartie(parties, "hour"),
    minute: lirePartie(parties, "minute"),
    seconde: lirePartie(parties, "second"),
  });
}

/**
 * Complète un entier par des zéros à gauche.
 *
 * @param valeur - Entier positif.
 * @param largeur - Nombre de chiffres attendu.
 * @returns La chaîne complétée.
 */
function completer(valeur: number, largeur: number): string {
  return String(valeur).padStart(largeur, "0");
}

/**
 * Donne le jour calendaire de La Réunion d'un instant.
 *
 * @param instant - Instant absolu.
 * @returns Le jour au format `AAAA-MM-JJ`.
 * @throws {RangeError} Si `instant` n'est pas une date valide.
 */
export function jourReunion(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  return `${completer(c.annee, 4)}-${completer(c.mois, 2)}-${completer(c.jour, 2)}`;
}

/**
 * Donne l'heure locale de La Réunion d'un instant.
 *
 * @param instant - Instant absolu.
 * @returns L'heure au format `HH:MM` (24 h).
 * @throws {RangeError} Si `instant` n'est pas une date valide.
 */
export function heureReunion(instant: Readonly<Date>): string {
  const c = versFuseauReunion(instant);
  return `${completer(c.heure, 2)}:${completer(c.minute, 2)}`;
}

/**
 * Indique si deux instants tombent le même jour calendaire à La Réunion
 * (recherche bornée au jour même, `R-18`).
 *
 * @param a - Premier instant.
 * @param b - Second instant.
 * @returns `true` si les deux instants partagent le même jour local.
 * @throws {RangeError} Si l'un des instants n'est pas une date valide.
 */
export function estMemeJour(a: Readonly<Date>, b: Readonly<Date>): boolean {
  horodatageValide(a, "a");
  horodatageValide(b, "b");
  return jourReunion(a) === jourReunion(b);
}

/**
 * Ajoute une durée à un instant, sans modifier l'instant reçu.
 *
 * @param instant - Instant de départ.
 * @param dureeMinutes - Durée à ajouter, en minutes (négative pour retrancher).
 * @returns Un nouvel instant.
 * @throws {RangeError} Si l'instant est invalide ou la durée non finie.
 */
export function ajouterDuree(
  instant: Readonly<Date>,
  dureeMinutes: number,
): Date {
  const ms = horodatageValide(instant, "instant");
  const duree = dureeValide(dureeMinutes, "dureeMinutes");
  return new Date(ms + duree * MS_PAR_MINUTE);
}

/**
 * Calcule la durée écoulée entre deux instants.
 *
 * @param debut - Instant de début.
 * @param fin - Instant de fin.
 * @returns La durée en minutes (négative si `fin` précède `debut`).
 * @throws {RangeError} Si l'un des instants n'est pas une date valide.
 */
export function dureeEntreMinutes(
  debut: Readonly<Date>,
  fin: Readonly<Date>,
): number {
  const msDebut = horodatageValide(debut, "debut");
  const msFin = horodatageValide(fin, "fin");
  return (msFin - msDebut) / MS_PAR_MINUTE;
}

/**
 * Lit un jour `AAAA-MM-JJ` et une heure `HH:MM` et contrôle leur validité.
 *
 * @param jour - Jour calendaire local.
 * @param heure - Heure locale.
 * @returns Les composantes numériques lues.
 * @throws {RangeError} Si le format ou la date calendaire est invalide.
 */
function lireJourHeure(
  jour: string,
  heure: string,
): readonly [number, number, number, number, number] {
  const j = MOTIF_JOUR.exec(String(jour));
  const h = MOTIF_HEURE.exec(String(heure));
  if (j === null || h === null) {
    throw new RangeError("jour (AAAA-MM-JJ) et heure (HH:MM) attendus");
  }
  const valeurs = [j[1], j[2], j[3], h[1], h[2]].map(Number);
  const [annee = 0, mois = 0, jourMois = 0, hh = 0, mm = 0] = valeurs;
  const controle = new Date(Date.UTC(annee, mois - 1, jourMois));
  if (
    controle.getUTCMonth() !== mois - 1 ||
    controle.getUTCDate() !== jourMois
  ) {
    throw new RangeError("date calendaire inexistante");
  }
  return [annee, mois, jourMois, hh, mm];
}

/**
 * Convertit un jour et une heure saisis à La Réunion en instant absolu.
 *
 * @param jour - Jour local au format `AAAA-MM-JJ`.
 * @param heure - Heure locale au format `HH:MM`.
 * @returns L'instant absolu correspondant.
 * @throws {RangeError} Si le jour ou l'heure est mal formé ou inexistant.
 */
export function instantReunion(jour: string, heure: string): Date {
  const [annee, mois, jourMois, hh, mm] = lireJourHeure(jour, heure);
  const naif = Date.UTC(annee, mois - 1, jourMois, hh, mm);
  const decalage = decalageReunionMs(naif);
  const estimation = naif - decalage;
  return new Date(naif - decalageReunionMs(estimation));
}

/**
 * Calcule le décalage du fuseau de La Réunion par rapport à UTC à un instant.
 *
 * @param ms - Horodatage en millisecondes.
 * @returns Le décalage en millisecondes (heure locale − UTC).
 */
function decalageReunionMs(ms: number): number {
  const c = versFuseauReunion(new Date(ms));
  const local = Date.UTC(
    c.annee,
    c.mois - 1,
    c.jour,
    c.heure,
    c.minute,
    c.seconde,
  );
  return local - Math.floor(ms / 1000) * 1000;
}
