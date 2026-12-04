/**
 * [SRV-DOM-024] Alertes actives d'un sentier ou d'un spot à un instant donné,
 * et présence de l'invitation réglementaire du littoral (`SPEC-ADMIN-03`,
 * `SPEC-ADMIN-04`, `REQ-026`, `REQ-027`, `R-11`, `ADR-002`, `ADR-011`).
 *
 * Horloge injectée : aucun `Date.now()`. Une alerte est « en cours » selon
 * RG-10 / `ADR-002` / `dictionnaire-donnees` : `retire_le IS NULL AND
 * (expire_le IS NULL OR expire_le > maintenant) AND debut ≤ maintenant`.
 * Réserve naturelle marine et risque requin restent des alertes ordinaires
 * (`R-11`) ; l'invitation réglementaire est dérivée de leur contenu.
 *
 * @packageDocumentation
 */
import { TEXTE_INVITATION_REGLEMENTATION_LOCALE } from "@meteosport/shared/schemas/referential.schema.js";
import type { AlerteAffichee } from "@meteosport/shared/types/referential.types.js";

/** Alerte candidate telle que lue en dépôt ou construite par un service. */
export interface AlerteCandidat {
  /** Identifiant de l'alerte. */
  readonly id: string;
  /** Début d'effet. */
  readonly debut: Date | string;
  /** Échéance, `null` = sans limite. */
  readonly expireLe: Date | string | null;
  /** Date de retrait, `null` tant que non retirée. */
  readonly retireLe: Date | string | null;
  /** Contenu affiché. */
  readonly contenu: string;
  /** Activités rattachées ; absentes si déjà filtrées par le dépôt. */
  readonly activiteIds?: readonly string[];
}

/** Entrée du filtre d'alertes actives. */
export interface EntreeAlertesActives {
  /** Alertes candidates (non mutées). */
  readonly alertes: readonly Readonly<AlerteCandidat>[];
  /** Instant de référence (horloge injectée). */
  readonly instant: Readonly<Date> | string;
  /**
   * Identifiant d'activité (sentier ou spot) : ne conserve que les alertes
   * qui lui sont rattachées. Omise si la liste est déjà restreinte.
   */
  readonly activiteId?: string;
}

/** Texte canonique d'invitation réglementaire du littoral (`REQ-027`). */
export type TexteInvitationLittoral =
  typeof TEXTE_INVITATION_REGLEMENTATION_LOCALE;

/**
 * Indique si une alerte est encore « en cours » à l'instant donné
 * (`SPEC-ADMIN-03` AC-4, `R-11`, `ADR-002`, RG-10 avec `debut ≤ maintenant`).
 *
 * @param alerte - Alerte candidate (non mutée).
 * @param instant - Instant de référence.
 * @returns `true` si l'alerte est en cours.
 * @throws {RangeError} Si l'instant ou une borne fournie est invalide.
 */
export function estAlerteEnCours(
  alerte: Readonly<AlerteCandidat>,
  instant: Readonly<Date> | string,
): boolean {
  if (alerte === null || typeof alerte !== "object") {
    throw new RangeError("alerte : objet attendu");
  }
  const msMaintenant = horodatageMs(instant, "instant");
  return estIntervalleEnCours(alerte, msMaintenant);
}

/**
 * Filtre les alertes en cours d'une activité à un instant donné, sous forme
 * affichable (sans `retireLe` ni métadonnées d'administration).
 * Tri stable : début croissant, puis identifiant (`REQ-026`, `R-11`).
 *
 * @param entree - Alertes, instant et activité optionnelle.
 * @returns Les alertes affichables figées, éventuellement vide.
 * @throws {RangeError} Si l'entrée, l'instant ou une borne est invalide.
 */
export function alertesActives(
  entree: Readonly<EntreeAlertesActives>,
): readonly AlerteAffichee[] {
  if (entree === null || typeof entree !== "object") {
    throw new RangeError("entree : objet attendu");
  }
  if (!Array.isArray(entree.alertes)) {
    throw new RangeError("alertes : tableau attendu");
  }
  const candidates: readonly Readonly<AlerteCandidat>[] = entree.alertes;
  const msMaintenant = horodatageMs(entree.instant, "instant");
  const activiteId = entree.activiteId;
  const retenues: AlerteAffichee[] = [];
  for (const alerte of candidates) {
    if (!estActiviteConcernee(alerte, activiteId)) {
      continue;
    }
    if (!estIntervalleEnCours(alerte, msMaintenant)) {
      continue;
    }
    retenues.push(versAlerteAffichee(alerte));
  }
  retenues.sort(comparerAlertesAffichees);
  return Object.freeze(retenues.map((a) => Object.freeze(a)));
}

/**
 * Détermine le texte d'invitation réglementaire du littoral à exposer pour
 * un ensemble d'alertes déjà actives (`REQ-027`, contrainte 10, `R-11`).
 * Aucun traitement particulier hors détection du contenu : Réserve naturelle
 * marine et risque requin restent des alertes ordinaires.
 *
 * @param alertes - Alertes actives affichables (non mutées).
 * @returns Le texte canonique, ou `null` si aucune alerte littoral n'est présente.
 * @throws {RangeError} Si la liste est absente.
 */
export function invitationReglementationLocale(
  alertes: readonly Readonly<Pick<AlerteAffichee, "contenu">>[],
): TexteInvitationLittoral | null {
  if (!Array.isArray(alertes)) {
    throw new RangeError("alertes : tableau attendu");
  }
  const liste: readonly Readonly<Pick<AlerteAffichee, "contenu">>[] = alertes;
  for (const alerte of liste) {
    if (alerte === null || typeof alerte !== "object") {
      continue;
    }
    if (estContenuLittoral(alerte.contenu)) {
      return TEXTE_INVITATION_REGLEMENTATION_LOCALE;
    }
  }
  return null;
}

/**
 * Applique le filtre d'activité optionnel.
 *
 * @param alerte - Alerte candidate.
 * @param activiteId - Identifiant demandé, ou `undefined`.
 * @returns `true` si l'alerte doit être examinée.
 */
function estActiviteConcernee(
  alerte: Readonly<AlerteCandidat>,
  activiteId: string | undefined,
): boolean {
  if (activiteId === undefined) {
    return true;
  }
  const ids = alerte.activiteIds;
  if (ids === undefined) {
    return true;
  }
  return ids.includes(activiteId);
}

/**
 * Applique la règle d'activité RG-10 (`ADR-002` + `debut ≤ maintenant`).
 *
 * @param bornes - Bornes `debut` / `expireLe` / `retireLe`.
 * @param msMaintenant - Instant de référence en millisecondes.
 * @returns `true` si l'alerte est encore en cours.
 * @throws {RangeError} Si une borne fournie est invalide.
 */
function estIntervalleEnCours(
  bornes: Readonly<Pick<AlerteCandidat, "debut" | "expireLe" | "retireLe">>,
  msMaintenant: number,
): boolean {
  if (bornes.retireLe !== null && bornes.retireLe !== undefined) {
    horodatageMs(bornes.retireLe, "retireLe");
    return false;
  }
  const msDebut = horodatageMs(bornes.debut, "debut");
  if (msDebut > msMaintenant) {
    return false;
  }
  if (bornes.expireLe === null || bornes.expireLe === undefined) {
    return true;
  }
  const msExpire = horodatageMs(bornes.expireLe, "expireLe");
  return msExpire > msMaintenant;
}

/**
 * Projette une alerte stockée vers la forme affichable.
 *
 * @param alerte - Alerte en cours.
 * @returns Alerte affichable.
 * @throws {RangeError} Si `debut` est invalide.
 */
function versAlerteAffichee(alerte: Readonly<AlerteCandidat>): AlerteAffichee {
  const debut = enIso(alerte.debut, "debut");
  const expireLe =
    alerte.expireLe === null || alerte.expireLe === undefined
      ? null
      : enIso(alerte.expireLe, "expireLe");
  return {
    id: alerte.id,
    contenu: alerte.contenu,
    debut,
    expireLe,
  };
}

/**
 * Ordre stable : début croissant, puis identifiant.
 *
 * @param a - Première alerte.
 * @param b - Seconde alerte.
 * @returns Comparaison lexicographique.
 */
function comparerAlertesAffichees(
  a: AlerteAffichee,
  b: AlerteAffichee,
): number {
  if (a.debut < b.debut) {
    return -1;
  }
  if (a.debut > b.debut) {
    return 1;
  }
  if (a.id < b.id) {
    return -1;
  }
  if (a.id > b.id) {
    return 1;
  }
  return 0;
}

/**
 * Détecte un contenu d'alerte réglementaire du littoral (`REQ-027`).
 *
 * @param contenu - Texte de l'alerte.
 * @returns `true` si le contenu signale Réserve marine ou risque requin.
 */
function estContenuLittoral(contenu: string): boolean {
  if (typeof contenu !== "string" || contenu.trim() === "") {
    return false;
  }
  const normalise = contenu
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (normalise.includes("reserve naturelle marine")) {
    return true;
  }
  if (normalise.includes("risque requin")) {
    return true;
  }
  return normalise.includes("reglementation locale");
}

/**
 * Sérialise une date en ISO 8601.
 *
 * @param valeur - Date candidate.
 * @param nom - Nom de l'argument.
 * @returns Chaîne ISO.
 * @throws {RangeError} Si la date est invalide.
 */
function enIso(valeur: Readonly<Date> | string, nom: string): string {
  if (valeur instanceof Date) {
    const ms = valeur.getTime();
    if (Number.isNaN(ms)) {
      throw new RangeError(`${nom} : date invalide`);
    }
    return valeur.toISOString();
  }
  if (typeof valeur !== "string" || valeur.trim() === "") {
    throw new RangeError(`${nom} : date attendue`);
  }
  const ms = Date.parse(valeur);
  if (Number.isNaN(ms)) {
    throw new RangeError(`${nom} : date invalide`);
  }
  return new Date(ms).toISOString();
}

/**
 * Convertit une date (`Date` ou ISO) en millisecondes UTC.
 *
 * @param valeur - Date candidate.
 * @param nom - Nom de l'argument pour le message d'erreur.
 * @returns L'horodatage en millisecondes.
 * @throws {RangeError} Si la valeur est absente ou invalide.
 */
function horodatageMs(valeur: Readonly<Date> | string, nom: string): number {
  if (valeur instanceof Date) {
    const ms = valeur.getTime();
    if (Number.isNaN(ms)) {
      throw new RangeError(`${nom} : date invalide`);
    }
    return ms;
  }
  if (typeof valeur !== "string" || valeur.trim() === "") {
    throw new RangeError(`${nom} : date attendue`);
  }
  const ms = Date.parse(valeur);
  if (Number.isNaN(ms)) {
    throw new RangeError(`${nom} : date invalide`);
  }
  return ms;
}
