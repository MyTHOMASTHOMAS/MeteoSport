/**
 * @pendingAudit Découpe de `rain-history.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : validation des scalaires et
 * sommation horaire de la période (`SPEC-METEO-05`, `P-10`, `P-12`).
 *
 * @packageDocumentation
 */
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import { ajouterDuree } from "@meteosport/shared/utils/datetime.utils.js";

/** Millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/** Relevé normalisé (début d'heure, pluie, mise à jour). */
export interface ReleveNormalise {
  readonly debutMs: number;
  readonly pluieMm: number | null;
  readonly majMs: number | null;
  readonly aValeurPluie: boolean;
}

/** Période ISO déjà calculée (début inclus, fin exclue). */
export interface PeriodeIso {
  readonly debutIso: string;
  readonly finIso: string;
}

/** Scalaires du contexte nécessaires à la validation. */
export interface ScalairesCumul {
  readonly instantIso: string | Date;
  readonly dureeHeures: number;
  readonly ageMaxHeures: number;
  readonly fuseau: string;
  readonly zoneId: string;
  readonly zonesDecoupage?: readonly string[];
}

/** Résultat de cumul (forme commune au moteur). */
export type ResultatCumulLocal =
  | {
      readonly disponible: true;
      readonly cumulMm: number;
      readonly periode: PeriodeIso;
    }
  | {
      readonly disponible: false;
      readonly cumulMm: null;
      readonly periode: PeriodeIso | null;
    };

/** Paramètres de sommation sur une période déjà bornée. */
export interface SommePeriode {
  readonly debut: Readonly<Date>;
  readonly fin: Readonly<Date>;
  readonly index: ReadonlyMap<number, ReleveNormalise>;
  readonly ageMaxHeures: number;
  readonly periode: PeriodeIso;
}

/**
 * Parse un instant (ISO ou `Date`) en millisecondes.
 *
 * @param valeur - Instant candidat.
 * @returns Horodatage ms, ou `null` si invalide.
 */
export function parserMs(
  valeur: string | Date | null | undefined,
): number | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  const ms = date.getTime();
  return Number.isNaN(ms) ? null : ms;
}

/**
 * Indique si un relevé est valable pour son créneau (`P-12`) :
 * `dateMiseAJour ≥ début_heure − âge_maximal` (limite incluse).
 *
 * @param releve - Relevé indexé.
 * @param ageMaxHeures - Âge maximal paramétré.
 * @returns `true` si la mise à jour est assez récente pour ce créneau.
 */
export function estHeureValable(
  releve: Readonly<ReleveNormalise>,
  ageMaxHeures: number,
): boolean {
  if (!releve.aValeurPluie || releve.majMs === null) {
    return false;
  }
  const seuil = releve.debutMs - ageMaxHeures * MS_PAR_HEURE;
  return releve.majMs >= seuil;
}

/**
 * Construit le résultat indisponible (aucune valeur partielle).
 *
 * @param periode - Période calculée, si connue.
 * @returns Résultat figé indisponible.
 */
export function cumulIndisponible(
  periode: PeriodeIso | null,
): ResultatCumulLocal {
  return Object.freeze({
    disponible: false as const,
    cumulMm: null,
    periode,
  });
}

/**
 * Valide les scalaires injectés du contexte de cumul.
 *
 * @param contexte - Contexte candidat.
 * @returns Instant de référence en millisecondes.
 * @throws {RangeError} Si un scalaire est invalide.
 */
export function validerScalairesCumul(
  contexte: Readonly<ScalairesCumul>,
): number {
  const instantMs = parserMs(contexte.instantIso);
  if (instantMs === null) {
    throw new RangeError("instantIso : date valide attendue");
  }
  if (
    typeof contexte.dureeHeures !== "number" ||
    !Number.isInteger(contexte.dureeHeures) ||
    contexte.dureeHeures <= 0
  ) {
    throw new RangeError(
      "dureeHeures : entier d'heures strictement positif attendu",
    );
  }
  if (
    typeof contexte.ageMaxHeures !== "number" ||
    !Number.isFinite(contexte.ageMaxHeures) ||
    contexte.ageMaxHeures < 0
  ) {
    throw new RangeError("ageMaxHeures : âge maximal fini attendu");
  }
  if (contexte.fuseau !== FUSEAU_REUNION) {
    throw new RangeError(`fuseau : ${FUSEAU_REUNION} attendu`);
  }
  return instantMs;
}

/**
 * Indique si la zone est absente du découpage courant injecté.
 *
 * @param contexte - Contexte portant éventuellement `zonesDecoupage`.
 * @returns `true` si le découpage est fourni et n'inclut pas la zone.
 */
export function zoneHorsDecoupage(contexte: Readonly<ScalairesCumul>): boolean {
  return (
    contexte.zonesDecoupage !== undefined &&
    !contexte.zonesDecoupage.includes(contexte.zoneId)
  );
}

/**
 * Additionne les heures de la période ; toute heure manquante ou trop
 * ancienne rend le cumul indisponible sans total partiel.
 *
 * @param params - Bornes, index horaire, âge max et période.
 * @returns Cumul disponible ou indisponible.
 */
export function sommerHeuresPeriode(
  params: Readonly<SommePeriode>,
): ResultatCumulLocal {
  let cumul = 0;
  let curseur: Date = new Date(params.debut.getTime());
  while (curseur.getTime() < params.fin.getTime()) {
    const releve = params.index.get(curseur.getTime());
    if (releve === undefined || !estHeureValable(releve, params.ageMaxHeures)) {
      return cumulIndisponible(params.periode);
    }
    cumul += releve.pluieMm ?? 0;
    curseur = ajouterDuree(curseur, 60);
  }
  return Object.freeze({
    disponible: true as const,
    cumulMm: cumul,
    periode: params.periode,
  });
}
