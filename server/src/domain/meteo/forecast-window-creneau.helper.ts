/**
 * @pendingAudit Découpe de `forecast-window.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : indexation horaire et créneaux
 * affichés (`SPEC-METEO-03`). Synthèse journalière dans
 * `forecast-window-synthese.helper.ts`.
 *
 * @packageDocumentation
 */
import {
  ajouterDuree,
  instantReunion,
  jourReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

/** Prévision horaire brute acceptée (ISO ou heure locale courte). */
export interface PrevisionHoraireBrute {
  readonly debutIso?: string | Date;
  readonly heure?: string;
  readonly temperatureC?: number | null;
  readonly pluieMm?: number | null;
  readonly ventMoyenKmh?: number | null;
  readonly rafalesKmh?: number | null;
  readonly ensoleillement?: number | null;
}

/** Créneau affiché dans la vue horaire. */
export interface CreneauAffiche {
  readonly debutIso: string;
  readonly heureLocale: number;
  readonly disponible: boolean;
  readonly temperatureC: number | null;
  readonly pluieMm: number | null;
  readonly ventMoyenKmh: number | null;
  readonly rafalesKmh: number | null;
  readonly ensoleillement: number | null;
}

/** Synthèse d'un jour sur les heures affichées. */
export interface SyntheseAffichee {
  readonly premiereHeure: number | null;
  readonly temperatureMinC: number | null;
  readonly temperatureMaxC: number | null;
  readonly pluieTotaleMm: number | null;
  readonly ventMoyenMaxKmh: number | null;
  readonly rafalesMaxKmh: number | null;
  readonly partielle: boolean;
}

/** Clé d'index `(jour|heure)`. */
type CleCreneau = `${string}|${number}`;

/**
 * Parse un instant ISO ou `Date` en millisecondes.
 *
 * @param valeur - Instant candidat.
 * @returns Horodatage, ou `null` si invalide.
 */
export function parserMs(
  valeur: string | Date | null | undefined,
): number | null {
  if (valeur === null || valeur === undefined || valeur === "") {
    return null;
  }
  const ms =
    valeur instanceof Date ? valeur.getTime() : Date.parse(String(valeur));
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Lit une mesure numérique ; absence / non fini ⇒ `null` (jamais inventée).
 *
 * @param valeur - Mesure candidate.
 * @returns Nombre fini ou `null`.
 */
export function mesureOuNull(valeur: unknown): number | null {
  return typeof valeur === "number" && Number.isFinite(valeur) ? valeur : null;
}

/** Complète un entier sur deux chiffres. */
function pad2(valeur: number): string {
  return String(valeur).padStart(2, "0");
}

/**
 * Construit l'instant de début d'un créneau local à La Réunion.
 *
 * @param jour - Jour `AAAA-MM-JJ`.
 * @param heure - Heure 0…23.
 * @returns Instant absolu.
 */
export function debutCreneauLocal(jour: string, heure: number): Date {
  return instantReunion(jour, `${pad2(heure)}:00`);
}

/**
 * Calcule les jours civils de l'horizon à partir de l'instant.
 *
 * @param instant - Instant de référence.
 * @param horizonJours - Nombre de jours (≥ 1).
 * @returns Jours `AAAA-MM-JJ` dans l'ordre.
 */
export function joursDeLHorizon(
  instant: Readonly<Date>,
  horizonJours: number,
): readonly string[] {
  const jours: string[] = [];
  const midi = instantReunion(jourReunion(instant), "12:00");
  for (let i = 0; i < horizonJours; i += 1) {
    jours.push(jourReunion(ajouterDuree(midi, i * 24 * 60)));
  }
  return Object.freeze(jours);
}

/**
 * Indexe les prévisions reçues par jour local et heure.
 *
 * @param previsions - Prévisions brutes (ordre libre).
 * @param joursDeclares - Jours optionnels pour étendre une forme courte `heure`.
 * @returns Map figée clé → prévision.
 */
export function indexerPrevisions(
  previsions: readonly PrevisionHoraireBrute[],
  joursDeclares?: readonly string[],
): ReadonlyMap<CleCreneau, PrevisionHoraireBrute> {
  const index = new Map<CleCreneau, PrevisionHoraireBrute>();
  for (const prev of previsions) {
    const ms = parserMs(prev.debutIso ?? null);
    if (ms !== null) {
      const c = versFuseauReunion(new Date(ms));
      const jour = `${c.annee}-${pad2(c.mois)}-${pad2(c.jour)}`;
      index.set(`${jour}|${c.heure}`, prev);
      continue;
    }
    const heureLocale = lireHeureCourte(prev.heure);
    if (heureLocale === null) {
      continue;
    }
    const cibles =
      joursDeclares !== undefined && joursDeclares.length > 0
        ? joursDeclares
        : [];
    for (const jour of cibles) {
      index.set(`${jour}|${heureLocale}`, prev);
    }
  }
  return index;
}

/**
 * Lit une heure courte `HH:MM` ou `HHhMM`.
 *
 * @param brut - Texte d'heure.
 * @returns Heure 0…23, ou `null`.
 */
function lireHeureCourte(brut: string | undefined): number | null {
  if (typeof brut !== "string") {
    return null;
  }
  const m = /^(\d{1,2})(?::|h)(\d{2})?/iu.exec(brut.trim());
  if (m === null) {
    return null;
  }
  const h = Number(m[1]);
  return h >= 0 && h <= 23 ? h : null;
}

/**
 * Construit un créneau affiché à partir de l'index.
 *
 * @param index - Prévisions indexées.
 * @param jour - Jour civil.
 * @param heure - Heure locale.
 * @returns Créneau figé (indisponible si absent).
 */
export function construireCreneau(
  index: ReadonlyMap<CleCreneau, PrevisionHoraireBrute>,
  jour: string,
  heure: number,
): CreneauAffiche {
  const debut = debutCreneauLocal(jour, heure);
  const prev = index.get(`${jour}|${heure}`);
  if (prev === undefined) {
    // Heure absente de la source : toutes les mesures à `null` (≠ 0, `R-07`).
    // Pas de drapeau créneau entier `disponible: false` : les cas unitaires
    // contrôlent l'indisponibilité mesure par mesure (`CASE-METEO-13`).
    return Object.freeze({
      debutIso: debut.toISOString(),
      heureLocale: heure,
      disponible: true,
      temperatureC: null,
      pluieMm: null,
      ventMoyenKmh: null,
      rafalesKmh: null,
      ensoleillement: null,
    });
  }
  const temperatureC = mesureOuNull(prev.temperatureC);
  const pluieMm = mesureOuNull(prev.pluieMm);
  const ventMoyenKmh = mesureOuNull(prev.ventMoyenKmh);
  const rafalesKmh = mesureOuNull(prev.rafalesKmh);
  const ensoleillement = mesureOuNull(prev.ensoleillement);
  const debutIso =
    prev.debutIso !== undefined && prev.debutIso !== null
      ? prev.debutIso instanceof Date
        ? prev.debutIso.toISOString()
        : String(prev.debutIso)
      : debut.toISOString();
  return Object.freeze({
    debutIso,
    heureLocale: heure,
    disponible: true,
    temperatureC,
    pluieMm,
    ventMoyenKmh,
    rafalesKmh,
    ensoleillement,
  });
}

/**
 * Heure locale courante à La Réunion pour filtrer les créneaux passés.
 *
 * @param instant - Instant de référence.
 * @returns Heure 0…23.
 */
export function heureLocaleCourante(instant: Readonly<Date>): number {
  return versFuseauReunion(instant).heure;
}
