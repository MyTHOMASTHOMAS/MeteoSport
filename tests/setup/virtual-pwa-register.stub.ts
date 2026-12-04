/**
 * Doublure du module virtuel `virtual:pwa-register` (fourni par
 * `vite-plugin-pwa` au build) pour les tests Vitest, où le plugin n'est pas chargé.
 */
export function registerSW(): (reloadPage?: boolean) => Promise<void> {
  return () => Promise.resolve();
}
