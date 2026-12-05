/**
 * [SRV-DOM-011] État de fraîcheur d'une donnée datée (`courante`, `perimee`,
 * `indisponible`) selon l'instant et l'âge maximal de son type ; aucune
 * extrapolation (`SPEC-METEO-06`, `R-07`, `REQ-103`, `REQ-104`, `ADR-005`).
 *
 * Horloge et seuils sont injectés : aucun `Date.now()` ni paramètre figé.
 *
 * @packageDocumentation
 */
import {
  ETAT_FRAICHEUR_COURANTE,
  ETAT_FRAICHEUR_INDISPONIBLE,
  ETAT_FRAICHEUR_PERIMEE,
  NATURE_DATE_PRODUCTEUR,
  NATURE_DATE_RECEPTION,
  type NatureDate,
} from "@meteosport/shared/constants/weather.constants.js";
import type {
  DateDonnee,
  Fraicheur,
} from "@meteosport/shared/types/common.types.js";

export {
  formulerMessageIndisponibilite,
  formulerMessagePanne,
  type EntreeMessageIndisponibilite,
  type SecteurMessage,
} from "./freshness-message.helper.js";

/** Millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/** Millisecondes dans un jour civil moyen. */
const MS_PAR_JOUR = 24 * MS_PAR_HEURE;

/**
 * Entrée d'évaluation de fraîcheur : dates optionnelles, âge maximal en
 * heures ou en jours, instant de référence injecté.
 */
export interface EntreeFraicheur {
  /** Date de mise à jour fournie par le producteur (`null` si absente). */
  readonly dateMiseAJourSource?: string | Date | null;
  /** Date de réception MeteoSport, utilisée faute de date producteur. */
  readonly dateReception?: string | Date | null;
  /** Âge maximal en heures (prévisions, marines, vigilances, état…). */
  readonly ageMaxHeures?: number;
  /** Âge maximal en jours (ex. points d'eau). */
  readonly ageMaxJours?: number;
  /** Instant de référence (horloge injectée). */
  readonly maintenant: Readonly<Date>;
  /** Indique si la source répond actuellement (n'invente aucune valeur). */
  readonly sourceDisponible?: boolean;
}

/**
 * Résultat de fraîcheur aligné sur `schemaFraicheur`, avec alias de date
 * pour les consommateurs qui lisent `date` / `dateMiseAJourSource`.
 */
export interface ResultatFraicheur extends Fraicheur {
  /** Alias ISO de la date retenue, `null` si aucune donnée antérieure. */
  readonly date: string | null;
  /** Alias de la date producteur si c'est elle qui a été retenue. */
  readonly dateMiseAJourSource: string | null;
  /** Alias de la date de réception si c'est elle qui a été retenue. */
  readonly dateReception: string | null;
}

/**
 * Convertit une date reçue (ISO ou `Date`) en instant valide.
 *
 * @param valeur - Date candidate.
 * @returns L'instant, ou `null` si absent / invalide.
 */
function parserDate(valeur: string | Date | null | undefined): Date | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date;
}

/**
 * Sérialise un instant en ISO 8601.
 *
 * @param date - Instant valide.
 * @returns Chaîne ISO.
 */
function enIso(date: Readonly<Date>): string {
  return date.toISOString();
}

/**
 * Résout la date effective et sa nature (producteur prioritaire).
 *
 * @param entree - Entrée de fraîcheur.
 * @returns Date + nature, ou `null` si aucune date connue.
 */
function resoudreDateDonnee(
  entree: Readonly<EntreeFraicheur>,
): { readonly instant: Date; readonly nature: NatureDate } | null {
  const producteur = parserDate(entree.dateMiseAJourSource);
  if (producteur !== null) {
    return { instant: producteur, nature: NATURE_DATE_PRODUCTEUR };
  }
  const reception = parserDate(entree.dateReception);
  if (reception !== null) {
    return { instant: reception, nature: NATURE_DATE_RECEPTION };
  }
  return null;
}

/**
 * Convertit l'âge maximal déclaré en millisecondes.
 *
 * @param entree - Entrée portant `ageMaxHeures` ou `ageMaxJours`.
 * @returns Seuil en ms.
 * @throws {RangeError} Si les deux formes sont absentes ou non finies.
 */
function seuilAgeMs(entree: Readonly<EntreeFraicheur>): number {
  if (
    typeof entree.ageMaxHeures === "number" &&
    Number.isFinite(entree.ageMaxHeures)
  ) {
    return entree.ageMaxHeures * MS_PAR_HEURE;
  }
  if (
    typeof entree.ageMaxJours === "number" &&
    Number.isFinite(entree.ageMaxJours)
  ) {
    return entree.ageMaxJours * MS_PAR_JOUR;
  }
  throw new RangeError(
    "ageMaxHeures ou ageMaxJours : seuil d'âge fini attendu",
  );
}

/**
 * Construit le résultat figé de fraîcheur.
 *
 * @param etat - État calculé.
 * @param dateDonnee - Date retenue ou `null`.
 * @param natureRetenue - Nature si une date existe.
 * @returns Résultat figé.
 */
function resultatFraicheur(
  etat: Fraicheur["etat"],
  dateDonnee: DateDonnee | null,
  natureRetenue: NatureDate | null,
): ResultatFraicheur {
  const iso = dateDonnee?.date ?? null;
  const estProducteur = natureRetenue === NATURE_DATE_PRODUCTEUR;
  const estReception = natureRetenue === NATURE_DATE_RECEPTION;
  return Object.freeze({
    etat,
    dateDonnee,
    date: iso,
    dateMiseAJourSource: estProducteur ? iso : null,
    dateReception: estReception ? iso : null,
  });
}

/**
 * Évalue la fraîcheur d'une donnée datée à un instant donné.
 *
 * Limite d'âge incluse (`SPEC-METEO-06` cas limite 1) : âge ≤ max ⇒
 * `courante`. Sans date antérieure ⇒ `indisponible` sans date inventée.
 *
 * @param entree - Dates, âge maximal et instant injecté.
 * @returns État de fraîcheur et date retenue (jamais inventée).
 * @throws {RangeError} Si l'instant ou le seuil d'âge est invalide.
 */
export function evaluerFraicheur(
  entree: Readonly<EntreeFraicheur>,
): ResultatFraicheur {
  const maintenant = parserDate(entree.maintenant);
  if (maintenant === null) {
    throw new RangeError("maintenant : date valide attendue");
  }
  const resolue = resoudreDateDonnee(entree);
  if (resolue === null) {
    return resultatFraicheur(ETAT_FRAICHEUR_INDISPONIBLE, null, null);
  }
  const seuil = seuilAgeMs(entree);
  const ageMs = maintenant.getTime() - resolue.instant.getTime();
  const dateDonnee: DateDonnee = Object.freeze({
    date: enIso(resolue.instant),
    nature: resolue.nature,
  });
  if (ageMs <= seuil) {
    return resultatFraicheur(
      ETAT_FRAICHEUR_COURANTE,
      dateDonnee,
      resolue.nature,
    );
  }
  return resultatFraicheur(ETAT_FRAICHEUR_PERIMEE, dateDonnee, resolue.nature);
}
