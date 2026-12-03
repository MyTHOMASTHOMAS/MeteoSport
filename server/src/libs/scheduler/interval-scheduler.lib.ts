/**
 * [SRV-LIB-028] Planificateur de tâches périodiques arrêtables
 * (`SPEC-ARCH-03`, `SPEC-METEO-01` AC-5, `ADR-005`). Deux exécutions d'une
 * même tâche ne se chevauchent pas ; l'arrêt coupe la minuterie immédiatement
 * et laisse l'exécution en cours se terminer sans en démarrer une nouvelle.
 *
 * @packageDocumentation
 */
import type {
  Planificateur,
  ProgrammationTache,
  TachePeriodique,
} from "../../types/scheduler.types.js";

/** État interne d'une tâche programmée. */
type EtatTache = {
  readonly nom: string;
  readonly tache: TachePeriodique;
  timer: ReturnType<typeof setInterval> | undefined;
  execution: Promise<void> | undefined;
  isArretee: boolean;
};

/**
 * Exécute une tâche sans propager son rejet, en mémorisant la promesse pour
 * éviter tout chevauchement.
 *
 * @param etat - État mutable de la tâche.
 */
function declencher(etat: EtatTache): void {
  if (etat.isArretee || etat.execution !== undefined) {
    return;
  }
  etat.execution = etat
    .tache()
    .catch(() => undefined)
    .finally(() => {
      etat.execution = undefined;
    });
}

/**
 * Coupe la minuterie et marque la tâche comme arrêtée (l'exécution en cours
 * se termine seule, sans nouveau déclenchement).
 *
 * @param etat - État de la tâche à arrêter.
 */
function couper(etat: EtatTache): void {
  etat.isArretee = true;
  if (etat.timer === undefined) {
    return;
  }
  clearInterval(etat.timer);
  etat.timer = undefined;
}

/**
 * Installe une nouvelle programmation (minuterie + éventuelle exécution
 * immédiate).
 *
 * @param taches - Registre des tâches actives.
 * @param programmation - Programmation à installer.
 */
function installer(
  taches: Map<string, EtatTache>,
  programmation: ProgrammationTache,
): void {
  const etat: EtatTache = {
    nom: programmation.nom,
    tache: programmation.tache,
    timer: undefined,
    execution: undefined,
    isArretee: false,
  };
  taches.set(programmation.nom, etat);
  etat.timer = setInterval(() => {
    declencher(etat);
  }, programmation.intervalleMs);
  if (programmation.shouldExecuterAuDemarrage) {
    declencher(etat);
  }
}

/**
 * Crée le planificateur injecté par la racine de composition (collecte météo,
 * purge de l'historique des pluies).
 *
 * @returns Le planificateur figé.
 */
export function creerPlanificateurIntervalle(): Planificateur {
  const taches = new Map<string, EtatTache>();

  const programmer = (programmation: ProgrammationTache): void => {
    if (
      !Number.isFinite(programmation.intervalleMs) ||
      programmation.intervalleMs <= 0
    ) {
      throw new RangeError(
        "Intervalle de tâche invalide : nombre de millisecondes strictement positif attendu.",
      );
    }
    const existante = taches.get(programmation.nom);
    if (existante !== undefined) {
      couper(existante);
      taches.delete(programmation.nom);
    }
    installer(taches, programmation);
  };

  const arreter = (nom: string): void => {
    const etat = taches.get(nom);
    if (etat === undefined) {
      return;
    }
    couper(etat);
    taches.delete(nom);
  };

  const arreterTout = (): void => {
    for (const nom of [...taches.keys()]) {
      arreter(nom);
    }
  };

  return Object.freeze({ programmer, arreter, arreterTout });
}
