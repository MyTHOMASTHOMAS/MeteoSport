/**
 * @pendingAudit Formatage commun des distances (km, fr-FR) partagé par les composants trail, à inscrire à l'inventaire des signatures web.
 * Formatage des distances affichées, à la française (`5 km`, `5,2 km`).
 *
 * @packageDocumentation
 */

/**
 * Formate une distance en kilomètres à partir d'une longueur en mètres.
 *
 * @param metres - Longueur en mètres.
 * @param decimales - Nombre maximal de décimales (1 par défaut).
 * @returns Distance lisible, sans zéro décimal superflu.
 */
export function formaterDistanceKm(metres: number, decimales = 1): string {
  const km = new Intl.NumberFormat("fr-FR", {
    maximumFractionDigits: decimales,
  }).format(metres / 1000);
  return `${km} km`;
}
