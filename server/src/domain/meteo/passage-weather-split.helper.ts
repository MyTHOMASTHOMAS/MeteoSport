/**
 * @pendingAudit Découpe de `passage-weather.engine.ts` pour respecter le plafond
 * de 300 lignes physiques (`SPEC-ARCH-07`) : découpage d'un passage en créneaux
 * horaires (fin exclue, `P-9`) et longueurs proportionnelles (`SPEC-METEO-04`
 * AC-5 / A-10).
 *
 * @packageDocumentation
 */
import {
  instantReunion,
  versFuseauReunion,
} from "@meteosport/shared/utils/datetime.utils.js";

/** Plage temporelle d'une partie de passage (créneau commencé). */
export interface PlageCreneauPassage {
  /** Début inclus de la partie (ISO absolu via `Date`). */
  readonly debutMs: number;
  /** Fin exclue de la partie. */
  readonly finMs: number;
  /** Début du créneau horaire commencé (ms). */
  readonly creneauMs: number;
}

/** Millisecondes dans une heure. */
const MS_PAR_HEURE = 3_600_000;

/**
 * Complète un entier sur deux chiffres.
 *
 * @param valeur - Entier.
 * @returns Chaîne `00`…`99`.
 */
function pad2(valeur: number): string {
  return String(valeur).padStart(2, "0");
}

/**
 * Calcule le début du créneau horaire commencé à La Réunion.
 *
 * @param instantMs - Instant absolu du passage.
 * @returns Horodatage du début d'heure local.
 */
export function debutCreneauCommenceMs(instantMs: number): number {
  const c = versFuseauReunion(new Date(instantMs));
  const jour = `${c.annee}-${pad2(c.mois)}-${pad2(c.jour)}`;
  return instantReunion(jour, `${pad2(c.heure)}:00`).getTime();
}

/**
 * Découpe `[debut ; fin[` en plages par créneau horaire (fin exclue, `P-9`).
 *
 * @param debutMs - Début du passage.
 * @param finMs - Fin du passage (exclue à l'heure exacte).
 * @returns Plages non vides, chaînées.
 * @throws {RangeError} Si la fin précède ou égale le début.
 */
export function decouperPassageParCreneaux(
  debutMs: number,
  finMs: number,
): readonly PlageCreneauPassage[] {
  if (!(Number.isFinite(debutMs) && Number.isFinite(finMs))) {
    throw new RangeError("bornes de passage : timestamps finis attendus");
  }
  if (finMs <= debutMs) {
    throw new RangeError(
      "heurePassageFin doit être strictement après le début",
    );
  }
  const plages: PlageCreneauPassage[] = [];
  let curseur = debutMs;
  while (curseur < finMs) {
    const creneauMs = debutCreneauCommenceMs(curseur);
    const finCreneau = creneauMs + MS_PAR_HEURE;
    const finPartie = Math.min(finMs, finCreneau);
    if (finPartie > curseur) {
      plages.push(
        Object.freeze({
          debutMs: curseur,
          finMs: finPartie,
          creneauMs,
        }),
      );
    }
    curseur = finPartie;
  }
  return Object.freeze(plages);
}

/**
 * Répartit une longueur proportionnellement aux durées des plages.
 *
 * @param plages - Plages du passage.
 * @param longueurKm - Longueur totale du tronçon.
 * @returns Longueurs par plage (même ordre), ou `undefined` si absente.
 */
export function repartirLongueurs(
  plages: readonly PlageCreneauPassage[],
  longueurKm: number | undefined,
): readonly number[] | undefined {
  if (
    typeof longueurKm !== "number" ||
    !Number.isFinite(longueurKm) ||
    plages.length === 0
  ) {
    return undefined;
  }
  const durees = plages.map((p) => p.finMs - p.debutMs);
  const total = durees.reduce((a, b) => a + b, 0);
  if (total <= 0) {
    return undefined;
  }
  return Object.freeze(durees.map((d) => (d / total) * longueurKm));
}

/**
 * Sérialise un instant en ISO 8601.
 *
 * @param ms - Horodatage.
 * @returns Chaîne ISO.
 */
export function isoDepuisMs(ms: number): string {
  return new Date(ms).toISOString();
}
