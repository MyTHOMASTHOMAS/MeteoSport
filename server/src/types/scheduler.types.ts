/**
 * [SRV-TYP-016] Port du planificateur de tâches périodiques (programmer,
 * arrêter), utilisé par la collecte météo et la purge de l'historique des
 * pluies (`SPEC-METEO-01` AC-5, `ADR-005`).
 *
 * @packageDocumentation
 */

/** Tâche périodique : son échec est journalisé, jamais propagé au planificateur. */
export type TachePeriodique = () => Promise<void>;

/** Programmation d'une tâche périodique. */
export interface ProgrammationTache {
  /** Nom stable de la tâche (journaux, arrêt ciblé). */
  readonly nom: string;
  /** Intervalle entre deux exécutions, en millisecondes (strictement positif). */
  readonly intervalleMs: number;
  /** Exécution immédiate au démarrage, avant le premier intervalle. */
  readonly shouldExecuterAuDemarrage: boolean;
  /** Tâche à exécuter ; deux exécutions d'une même tâche ne se chevauchent pas. */
  readonly tache: TachePeriodique;
}

/** Planificateur injecté par la racine de composition. */
export interface Planificateur {
  /** Programme une tâche ; un nom déjà programmé remplace la tâche précédente. */
  readonly programmer: (programmation: ProgrammationTache) => void;
  /** Arrête une tâche par son nom ; sans effet si elle n'existe pas. */
  readonly arreter: (nom: string) => void;
  /** Arrête toutes les tâches (arrêt du processus). */
  readonly arreterTout: () => void;
}
