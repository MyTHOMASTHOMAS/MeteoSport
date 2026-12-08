/**
 * @pendingAudit Sous-module d'assistance de [SRV-DOM-048] : disponibilité d'un
 * passage à partir des données brutes (états reçus des sources, forçages
 * `R-08`, règles propres aux sentiers et prévisions par zone) — `SPEC-TRAIL-07`,
 * `R-02`, `R-06`, `R-08`, `R-19`.
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  SENS_PASSAGE_RETOUR,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  type ConditionRegle,
  evaluerRegles,
  type ObservationsRegle,
} from "../rules/index.js";
import type {
  EntreeTrajetConseille,
  PassageTrajetConseille,
} from "./advised-route.types.js";

/** Forçage brut tel que fourni à l'entrée du moteur. */
type ForcageBrut = Readonly<{
  sentierId?: string;
  etat?: string;
  actif?: boolean;
  creeLe?: string | null;
  expireLe?: string | null;
  retireLe?: string | null;
}>;

/** Règle brute rattachée à un sentier. */
type RegleBrute = ConditionRegle &
  Readonly<{ sentierId?: string; nom?: string }>;

/** Motif d'indisponibilité d'un passage, avec sentier et sens en cause. */
export type IndisponibilitePassage = Readonly<{
  motif: string;
  sentierId: string;
  sens: string | null;
}>;

function epoch(valeur: unknown): number | null {
  if (valeur instanceof Date) return valeur.getTime();
  if (typeof valeur !== "string") return null;
  const t = Date.parse(valeur);
  return Number.isNaN(t) ? null : t;
}

/**
 * Forçage administrateur en vigueur pour un sentier à l'instant du calcul.
 *
 * @param entree - Entrée du moteur.
 * @param sentierId - Sentier visé.
 * @returns Forçage actif ou `undefined`.
 */
function forcageActif(
  entree: EntreeTrajetConseille,
  sentierId: string,
): ForcageBrut | undefined {
  const instant = epoch(entree.instant);
  return (entree.forcages as readonly ForcageBrut[] | undefined)?.find((f) => {
    if (f.sentierId !== sentierId || f.actif === false) return false;
    if (f.retireLe !== null && f.retireLe !== undefined) return false;
    const expire = epoch(f.expireLe);
    return expire === null || instant === null || expire > instant;
  });
}

/**
 * État effectif d'un sentier depuis les données brutes : forçage `R-08`
 * prioritaire, sinon état reçu de la source.
 *
 * @param entree - Entrée du moteur.
 * @param sentierId - Sentier visé.
 * @returns État effectif et origine, ou `null` si aucune donnée.
 */
export function etatEffectifBrut(
  entree: EntreeTrajetConseille,
  sentierId: string,
): { readonly etat: string; readonly viaForcage: boolean } | null {
  const forcage = forcageActif(entree, sentierId);
  if (forcage?.etat !== undefined) {
    return { etat: forcage.etat, viaForcage: true };
  }
  const source = entree.etatsSources?.find((s) => s.sentierId === sentierId);
  if (source?.etat === undefined) return null;
  return { etat: source.etat, viaForcage: false };
}

/**
 * Indique si un état brut rend le sentier indisponible.
 *
 * @param etat - État effectif.
 * @returns `true` si fermé ou désactivé.
 */
export function estEtatBrutFerme(etat: string | undefined): boolean {
  return etat === ETAT_SENTIER_FERME || etat === ETAT_SENTIER_DESACTIVE;
}

/**
 * Créneau de prévision applicable à une heure : dernier créneau débutant
 * au plus tard à cette heure.
 *
 * @param creneaux - Créneaux `{ debutIso, ... }` de la zone.
 * @param heure - Heure de prévision du passage.
 * @returns Observations du créneau ou `undefined`.
 */
function creneauApplicable(
  creneaux: readonly unknown[] | undefined,
  heure: number,
): Readonly<Record<string, unknown>> | undefined {
  let retenu: Readonly<Record<string, unknown>> | undefined;
  let debutRetenu = Number.NEGATIVE_INFINITY;
  for (const brut of creneaux ?? []) {
    if (brut === null || typeof brut !== "object") continue;
    const c = brut as Readonly<Record<string, unknown>>;
    const debut = epoch(c.debutIso ?? c.debut ?? c.heure);
    if (debut === null || debut > heure || debut < debutRetenu) continue;
    retenu = c;
    debutRetenu = debut;
  }
  return retenu;
}

/**
 * Règle propre au sentier déclenchée sur un passage (prévision de la zone
 * à l'heure de prévision du passage).
 *
 * @param entree - Entrée du moteur.
 * @param passage - Passage évalué.
 * @returns Libellé de la règle déclenchée ou `null`.
 */
function regleDeclencheeSurPassage(
  entree: EntreeTrajetConseille,
  passage: PassageTrajetConseille,
): string | null {
  const sid = passage.sentierId;
  const heure = epoch(passage.heurePrevision ?? passage.debut);
  if (sid === undefined || heure === null) return null;
  const regles = (entree.regles as readonly RegleBrute[] | undefined)?.filter(
    (r) => r.sentierId === sid,
  );
  if (regles === undefined || regles.length === 0) return null;
  const zoneId = passage.zoneId ?? regles[0]?.zoneId;
  if (zoneId === undefined) return null;
  const observation = creneauApplicable(entree.previsions?.[zoneId], heure);
  if (observation === undefined) return null;
  const evaluation = evaluerRegles({
    criteres: regles,
    contexte: {
      observations: { [zoneId]: observation as ObservationsRegle },
    },
  });
  const declenchee = evaluation.issues.find((i) => i.issue === "declenchee");
  if (declenchee === undefined) return null;
  return declenchee.sensibilite ?? declenchee.libelle ?? declenchee.id;
}

/**
 * Motif d'indisponibilité d'un passage d'après les données brutes.
 *
 * @param entree - Entrée du moteur.
 * @param passage - Passage évalué.
 * @returns Indisponibilité (motif, sentier, sens) ou `null`.
 */
export function indisponibilitePassageBrut(
  entree: EntreeTrajetConseille,
  passage: PassageTrajetConseille,
): IndisponibilitePassage | null {
  const sid = passage.sentierId;
  if (sid === undefined) return null;
  const sens = passage.sens ?? null;
  const etat = etatEffectifBrut(entree, sid);
  if (etat !== null && estEtatBrutFerme(etat.etat)) {
    return {
      motif: `sentier_ferme_ou_desactive — ${sid} fermé`,
      sentierId: sid,
      sens,
    };
  }
  const regle = regleDeclencheeSurPassage(entree, passage);
  if (regle === null) return null;
  const libelleSens = sens === SENS_PASSAGE_RETOUR ? "retour" : "aller";
  return {
    motif: `regle_declenchee_${libelleSens} — ${sid} : règle « ${regle} » déclenchée au passage ${libelleSens}`,
    sentierId: sid,
    sens,
  };
}
