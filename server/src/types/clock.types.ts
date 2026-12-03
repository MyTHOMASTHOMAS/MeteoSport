/**
 * [SRV-TYP-001] Port `Horloge` : seule source de l'instant courant côté
 * serveur (`ADR-011` point 6, `ADR-012` point 6). Son implémentation système
 * (`libs/clock/system-clock.lib.ts`) est l'unique lecture de l'horloge ; les
 * tests injectent une horloge fixe ou pilotable.
 *
 * @packageDocumentation
 */

/** Fournisseur de l'instant courant, injecté dans les services et connecteurs. */
export interface Horloge {
  /** Renvoie un nouvel objet `Date` représentant l'instant courant. */
  readonly maintenant: () => Date;
}
