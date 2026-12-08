/**
 * [SRV-DOM-023] Forçage d'état en vigueur à un instant donné : temporaire
 * avec échéance exclusive, ou permanent jusqu'au retrait (`SPEC-ADMIN-02`,
 * `R-08`, `ADR-002`, `ADR-008`, `ADR-011`).
 *
 * Horloge injectée : aucun `Date.now()`. La vigueur suit RG-10 /
 * `ADR-002` : `retire_le IS NULL AND (expire_le IS NULL OR expire_le > maintenant)`.
 *
 * @packageDocumentation
 */

/**
 * Bornes temporelles d'un forçage, quelle que soit la forme amont
 * (`ForcageStocke`, candidature de test, etc.).
 */
export interface ForcageTemporel {
  /** Échéance, `null` = sans limite. */
  readonly expireLe: Date | string | null;
  /** Date de retrait, `null` tant que non levé. */
  readonly retireLe: Date | string | null;
}

/** Entrée du moteur de vigueur d'un forçage. */
export interface EntreeForcageEnVigueur {
  /**
   * Forçage candidat, ou `null` / `undefined` s'il n'en existe pas.
   * Les champs hors `expireLe` / `retireLe` sont conservés tels quels.
   */
  readonly forcage: Readonly<ForcageTemporel> | null | undefined;
  /** Instant de référence (horloge injectée). */
  readonly instant: Readonly<Date> | string;
}

/**
 * Indique si un forçage est encore en vigueur à l'instant donné.
 * L'échéance est exclusive : à `expireLe` exact, le forçage a cessé
 * (`ADR-002`, `CASE-ADMIN-02`).
 *
 * @typeParam T - Forme concrète du forçage (conservée si en vigueur).
 * @param entree - Forçage candidat et instant injecté.
 * @returns Le forçage fourni (référence conservée) s'il est en vigueur ;
 *   `null` sinon (absent, retiré ou expiré).
 * @throws {RangeError} Si `instant` est invalide, ou si `expireLe` /
 *   `retireLe` fournis sont invalides.
 */
export function forcageEnVigueur<T extends ForcageTemporel>(
  entree: Readonly<{
    readonly forcage: T | null | undefined;
    readonly instant: Readonly<Date> | string;
  }>,
): T | null {
  if (entree === null || typeof entree !== "object") {
    throw new RangeError("entree : objet attendu");
  }
  const msMaintenant = horodatageMs(entree.instant, "instant");
  const forcage = entree.forcage;
  if (forcage === null || forcage === undefined) {
    return null;
  }
  if (typeof forcage !== "object") {
    throw new RangeError("forcage : objet attendu");
  }
  if (!estIntervalleEnCours(forcage, msMaintenant)) {
    return null;
  }
  return forcage;
}

/**
 * Applique la règle d'activité RG-10 / `ADR-002` sur les bornes d'un forçage.
 *
 * @param bornes - `expireLe` et `retireLe` du candidat.
 * @param msMaintenant - Instant de référence en millisecondes.
 * @returns `true` si le forçage est encore actif.
 * @throws {RangeError} Si une borne fournie est invalide.
 */
function estIntervalleEnCours(
  bornes: Readonly<ForcageTemporel>,
  msMaintenant: number,
): boolean {
  if (bornes.retireLe !== null && bornes.retireLe !== undefined) {
    horodatageMs(bornes.retireLe, "retireLe");
    return false;
  }
  if (bornes.expireLe === null || bornes.expireLe === undefined) {
    return true;
  }
  const msExpire = horodatageMs(bornes.expireLe, "expireLe");
  return msExpire > msMaintenant;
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
