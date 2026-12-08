/**
 * [WEB-LIB-001] Connecteur de lecture brute de `import.meta.env` (`SPEC-ARCH-03` AC-4,
 * `SPEC-ARCH-05`, `ADR-006`).
 * Seul module du frontend autorisé à lire `import.meta.env`.
 *
 * @packageDocumentation
 */

/**
 * Lit les variables d'environnement Vite brutes sans validation métier.
 *
 * @returns Dictionnaire immuable des variables d'environnement exposées par Vite.
 */
export function lireEnvBrute(): Readonly<Record<string, unknown>> {
  const envBrute: Readonly<Record<string, unknown>> = { ...import.meta.env };
  return Object.freeze(envBrute);
}
