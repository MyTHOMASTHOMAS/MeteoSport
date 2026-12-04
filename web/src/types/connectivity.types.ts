/**
 * [WEB-TYP-002] Types d'état de connectivité de l'application
 * (`SPEC-ARCH-06` AC-2, `REQ-109`, `ADR-006`).
 * Déclarations seules, effacées à la compilation.
 *
 * @packageDocumentation
 */

/** État réseau distinguant connexion active, mode hors connexion et panne backend. */
export type StatutConnectivite =
  "en_ligne" | "hors_connexion" | "service_indisponible";

/** État complet de connectivité observé par l'application. */
export interface EtatConnectivite {
  /** Statut courant de la liaison avec le backend. */
  readonly statut: StatutConnectivite;
  /** Horodatage ISO du dernier contrôle de santé effectué, ou `null`. */
  readonly dernierControleIso: string | null;
}
