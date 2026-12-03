/**
 * [SRV-DOM-021] Décision de blocage après échecs consécutifs : refus pendant
 * le blocage sans toucher au compteur, déclenchement au seuil, fin de
 * blocage à l'échéance, remise à zéro (`SPEC-AUTH-04`, `ADR-004`).
 *
 * Horloge, seuil et durée sont injectés : aucun `Date.now()`, aucun
 * paramètre figé. La durée de blocage est fixe depuis l'échec qui atteint
 * le seuil ; les tentatives pendant le blocage ne la prolongent pas.
 *
 * @packageDocumentation
 */
import { ajouterDuree } from "@meteosport/shared/utils/datetime.utils.js";

/** État du compteur d'échecs et de la fin de blocage portés par le compte. */
export interface EtatBlocageCompte {
  /** Nombre d'échecs consécutifs courants. */
  readonly echecsConnexion: number;
  /** Fin du blocage en cours, `null` si aucun blocage. */
  readonly bloqueJusquA: Date | null;
}

/** Paramètres de blocage injectés (catalogue / configuration technique). */
export interface ParametresBlocage {
  /** Seuil d'échecs consécutifs déclenchant le blocage (≥ 1). */
  readonly seuilEchecs: number;
  /** Durée fixe du blocage, en minutes (≥ 1). */
  readonly dureeBlocageMinutes: number;
}

/** Issue d'un échec d'authentification hors blocage actif. */
export interface DecisionApresEchec {
  /** Compteur après incrément. */
  readonly echecsConnexion: number;
  /** Fin de blocage posée au seuil, sinon `null`. */
  readonly bloqueJusquA: Date | null;
  /** `true` lorsque l'échec atteint ou dépasse le seuil. */
  readonly isBlocageDeclenche: boolean;
}

/**
 * Indique si le compte est encore bloqué à l'instant donné.
 * L'échéance est exclue : `bloqueJusquA <= maintenant` lève le blocage
 * (`ADR-004`, `CASE-AUTH-21`).
 *
 * @param bloqueJusquA - Fin de blocage stockée, ou `null`.
 * @param maintenant - Instant de référence (horloge injectée).
 * @returns `true` si le blocage est encore en vigueur.
 * @throws {RangeError} Si `maintenant` est invalide, ou si `bloqueJusquA`
 *   est fourni mais invalide.
 */
export function estCompteBloque(
  bloqueJusquA: Date | null,
  maintenant: Readonly<Date>,
): boolean {
  const msMaintenant = horodatageValide(maintenant, "maintenant");
  if (bloqueJusquA === null) {
    return false;
  }
  const msFin = horodatageValide(bloqueJusquA, "bloqueJusquA");
  return msFin > msMaintenant;
}

/**
 * Normalise l'état après expiration éventuelle du blocage : compteur remis
 * à zéro et fin effacée dès que `bloqueJusquA <= maintenant`
 * (`SPEC-AUTH-04` AC-2, cas limite 8). Sans blocage expiré, l'état est
 * renvoyé inchangé (copie figée).
 *
 * @param etat - État lu en base (non muté).
 * @param maintenant - Instant de référence.
 * @returns L'état effectif avant une nouvelle tentative.
 * @throws {RangeError} Si l'état ou l'instant est invalide.
 */
export function etatApresExpirationBlocage(
  etat: Readonly<EtatBlocageCompte>,
  maintenant: Readonly<Date>,
): EtatBlocageCompte {
  validerEtat(etat);
  if (etat.bloqueJusquA === null) {
    return figerEtat(etat.echecsConnexion, null);
  }
  if (estCompteBloque(etat.bloqueJusquA, maintenant)) {
    return figerEtat(etat.echecsConnexion, etat.bloqueJusquA);
  }
  return figerEtat(0, null);
}

/**
 * Décide l'effet d'un échec d'authentification hors blocage actif.
 * Un blocage expiré est d'abord normalisé (compteur à zéro) avant
 * l'incrément (`SPEC-AUTH-04` cas limite 8, `ADR-004`). L'appelant doit
 * avoir refusé la tentative via `doitRefuserSansCompter` si le blocage
 * est encore en vigueur.
 *
 * @param etat - État lu en base avant l'échec (non muté).
 * @param parametres - Seuil et durée injectés.
 * @param maintenant - Instant de l'échec (départ de la durée fixe).
 * @returns Le nouvel état et l'indicateur de déclenchement.
 * @throws {RangeError} Si l'état, les paramètres ou l'instant sont invalides,
 *   ou si un blocage est encore actif (l'échec ne doit pas être compté).
 */
export function deciderApresEchec(
  etat: Readonly<EtatBlocageCompte>,
  parametres: Readonly<ParametresBlocage>,
  maintenant: Readonly<Date>,
): DecisionApresEchec {
  validerParametres(parametres);
  if (doitRefuserSansCompter(etat, maintenant)) {
    throw new RangeError(
      "deciderApresEchec : compte encore bloqué — la tentative ne doit pas incrémenter le compteur",
    );
  }
  const effectif = etatApresExpirationBlocage(etat, maintenant);
  const echecs = effectif.echecsConnexion + 1;
  if (echecs < parametres.seuilEchecs) {
    return Object.freeze({
      echecsConnexion: echecs,
      bloqueJusquA: null,
      isBlocageDeclenche: false,
    });
  }
  const fin = calculerFinBlocage(maintenant, parametres.dureeBlocageMinutes);
  return Object.freeze({
    echecsConnexion: echecs,
    bloqueJusquA: fin,
    isBlocageDeclenche: true,
  });
}

/**
 * Calcule la fin de blocage (durée fixe depuis l'échec seuil).
 *
 * @param instantDeclenchement - Instant de l'échec qui atteint le seuil.
 * @param dureeBlocageMinutes - Durée paramétrée, en minutes (≥ 1).
 * @returns La fin de blocage.
 * @throws {RangeError} Si l'instant est invalide ou la durée n'est pas un entier ≥ 1.
 */
export function calculerFinBlocage(
  instantDeclenchement: Readonly<Date>,
  dureeBlocageMinutes: number,
): Date {
  validerDureeMinutes(dureeBlocageMinutes);
  return ajouterDuree(instantDeclenchement, dureeBlocageMinutes);
}

/**
 * Remet le compteur d'échecs à zéro et lève le blocage (connexion réussie,
 * changement réussi, réinitialisation réussie ou fin de durée).
 *
 * @returns L'état neutre figé.
 */
export function etatApresRemiseAZero(): EtatBlocageCompte {
  return figerEtat(0, null);
}

/**
 * Indique si une tentative pendant un blocage actif doit être refusée sans
 * modifier le compteur ni la date de fin (`SPEC-AUTH-04` cas limite 6).
 *
 * @param etat - État lu en base (non muté).
 * @param maintenant - Instant de la tentative.
 * @returns `true` si la tentative doit être refusée sans effet sur l'état.
 * @throws {RangeError} Si l'état ou l'instant est invalide.
 */
export function doitRefuserSansCompter(
  etat: Readonly<EtatBlocageCompte>,
  maintenant: Readonly<Date>,
): boolean {
  validerEtat(etat);
  return estCompteBloque(etat.bloqueJusquA, maintenant);
}

/**
 * Fige un état de blocage.
 *
 * @param echecsConnexion - Compteur.
 * @param bloqueJusquA - Fin de blocage ou `null`.
 * @returns L'état figé.
 */
function figerEtat(
  echecsConnexion: number,
  bloqueJusquA: Date | null,
): EtatBlocageCompte {
  return Object.freeze({ echecsConnexion, bloqueJusquA });
}

/**
 * Valide la forme d'un état de blocage.
 *
 * @param etat - État candidat.
 * @throws {RangeError} Si le compteur n'est pas un entier ≥ 0 ou si la fin est invalide.
 */
function validerEtat(etat: Readonly<EtatBlocageCompte>): void {
  if (etat === null || typeof etat !== "object") {
    throw new RangeError("etat : objet attendu");
  }
  if (
    typeof etat.echecsConnexion !== "number" ||
    !Number.isInteger(etat.echecsConnexion) ||
    etat.echecsConnexion < 0
  ) {
    throw new RangeError("echecsConnexion : entier ≥ 0 attendu");
  }
  if (etat.bloqueJusquA !== null) {
    horodatageValide(etat.bloqueJusquA, "bloqueJusquA");
  }
}

/**
 * Valide les paramètres de blocage.
 *
 * @param parametres - Paramètres candidats.
 * @throws {RangeError} Si le seuil ou la durée est invalide.
 */
function validerParametres(parametres: Readonly<ParametresBlocage>): void {
  if (parametres === null || typeof parametres !== "object") {
    throw new RangeError("parametres : objet attendu");
  }
  if (
    typeof parametres.seuilEchecs !== "number" ||
    !Number.isInteger(parametres.seuilEchecs) ||
    parametres.seuilEchecs < 1
  ) {
    throw new RangeError("seuilEchecs : entier ≥ 1 attendu");
  }
  validerDureeMinutes(parametres.dureeBlocageMinutes);
}

/**
 * Valide une durée de blocage en minutes.
 *
 * @param dureeBlocageMinutes - Durée candidate.
 * @throws {RangeError} Si la durée n'est pas un entier ≥ 1.
 */
function validerDureeMinutes(dureeBlocageMinutes: number): void {
  if (
    typeof dureeBlocageMinutes !== "number" ||
    !Number.isInteger(dureeBlocageMinutes) ||
    dureeBlocageMinutes < 1
  ) {
    throw new RangeError("dureeBlocageMinutes : entier ≥ 1 attendu");
  }
}

/**
 * Vérifie qu'une valeur est une `Date` valide.
 *
 * @param valeur - Date candidate.
 * @param nom - Nom de l'argument pour le message.
 * @returns L'horodatage en millisecondes.
 * @throws {RangeError} Si la date est absente ou invalide.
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
