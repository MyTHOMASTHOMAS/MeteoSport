/**
 * @pendingAudit Découpe de `forecast-window-creneau.helper.ts` pour respecter
 * le plafond de 300 lignes physiques (`SPEC-ARCH-07`) : synthèse journalière
 * (`SPEC-METEO-03`, `P-8`).
 *
 * @packageDocumentation
 */
import type {
  CreneauAffiche,
  SyntheseAffichee,
} from "./forecast-window-creneau.helper.js";

/**
 * Agrège la synthèse d'un jour sur les créneaux affichés (`P-8`).
 *
 * @param heures - Créneaux du jour (déjà filtrés des heures passées).
 * @returns Synthèse figée ; agrégat `null` si aucune valeur.
 */
export function synthetiserJour(
  heures: readonly CreneauAffiche[],
): SyntheseAffichee {
  const disponibles = heures.filter((h) => h.disponible);
  const temperatures = mesuresPresentes(disponibles.map((h) => h.temperatureC));
  const pluies = mesuresPresentes(disponibles.map((h) => h.pluieMm));
  const vents = mesuresPresentes(disponibles.map((h) => h.ventMoyenKmh));
  const rafales = mesuresPresentes(disponibles.map((h) => h.rafalesKmh));
  // Partielle : un créneau indisponible ou une mesure absente.
  const partielle =
    disponibles.length < heures.length ||
    disponibles.some(
      (h) =>
        h.temperatureC === null ||
        h.pluieMm === null ||
        h.ventMoyenKmh === null ||
        h.rafalesKmh === null ||
        h.ensoleillement === null,
    );

  const premiere = heures[0]?.heureLocale ?? null;
  return Object.freeze({
    premiereHeure: premiere,
    temperatureMinC: extreme(temperatures, "min"),
    temperatureMaxC: extreme(temperatures, "max"),
    pluieTotaleMm:
      pluies.length === 0 ? null : pluies.reduce((a, b) => a + b, 0),
    ventMoyenMaxKmh: extreme(vents, "max"),
    rafalesMaxKmh: extreme(rafales, "max"),
    partielle,
  });
}

/**
 * Mesures présentes (valeurs `null` écartées).
 *
 * @param valeurs - Mesures ou `null`.
 * @returns Nombres présents.
 */
function mesuresPresentes(
  valeurs: readonly (number | null)[],
): readonly number[] {
  return valeurs.filter((v): v is number => v !== null);
}

/**
 * Calcule un extrême (min ou max) ou `null` si vide.
 *
 * @param valeurs - Nombres.
 * @param sens - `min` ou `max`.
 * @returns Extrême, ou `null`.
 */
function extreme(
  valeurs: readonly number[],
  sens: "min" | "max",
): number | null {
  if (valeurs.length === 0) {
    return null;
  }
  return sens === "min" ? Math.min(...valeurs) : Math.max(...valeurs);
}
