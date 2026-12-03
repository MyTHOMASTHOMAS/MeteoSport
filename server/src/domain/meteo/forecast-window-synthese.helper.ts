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
  const temperatures: number[] = [];
  const pluies: number[] = [];
  const vents: number[] = [];
  const rafales: number[] = [];
  let partielle = false;

  for (const h of heures) {
    if (!h.disponible) {
      partielle = true;
      continue;
    }
    partielle = accumulerMesure(h.temperatureC, temperatures, partielle);
    partielle = accumulerMesure(h.pluieMm, pluies, partielle);
    partielle = accumulerMesure(h.ventMoyenKmh, vents, partielle);
    partielle = accumulerMesure(h.rafalesKmh, rafales, partielle);
    if (h.ensoleillement === null) {
      partielle = true;
    }
  }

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
 * Accumule une mesure disponible ; marque partielle si absente.
 *
 * @param valeur - Mesure ou `null`.
 * @param cible - Tableau d'accumulation.
 * @param partielle - État partiel courant.
 * @returns Nouvel état partiel.
 */
function accumulerMesure(
  valeur: number | null,
  cible: number[],
  partielle: boolean,
): boolean {
  if (valeur === null) {
    return true;
  }
  cible.push(valeur);
  return partielle;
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
