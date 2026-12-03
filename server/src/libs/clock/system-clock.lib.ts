/**
 * [SRV-LIB-002] Horloge système, implémentation du port `Horloge`
 * (`SRV-TYP-001`). C'est le **seul** fichier du backend qui lit l'horloge
 * de la machine (`ADR-011` point 6, `ADR-012` point 6, `CASE-ARCH-07`) :
 * tous les autres modules reçoivent l'instant par injection.
 *
 * @packageDocumentation
 */
import type { Horloge } from "../../types/clock.types.js";

/**
 * Crée l'horloge système. Chaque appel de `maintenant` renvoie un nouvel
 * objet `Date` (jamais partagé), que l'appelant peut conserver sans risque.
 *
 * @returns L'horloge système (objet figé).
 */
export function creerHorlogeSysteme(): Horloge {
  return Object.freeze({
    maintenant: (): Date => new Date(Date.now()),
  });
}
