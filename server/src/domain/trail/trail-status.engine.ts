/**
 * [SRV-DOM-046] Évaluation de l'état d'un sentier à son heure de passage
 * (`SPEC-TRAIL-05`, `SPEC-REF-05`, `SPEC-REF-06`, `R-02`, `R-07`, `R-08`).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_INCONNU,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  type EtatSentier,
  type SensPassage,
} from "@meteosport/shared/constants/trail.constants.js";

import { formaterIsoReunion } from "../calc/index.js";

import {
  collecterIssuesRegles,
  filtrerAlertesEnCours,
  resoudreEtatSource,
} from "./trail-status.helper.js";
import type {
  EntreeEtatSentier,
  EtatSourceResolu,
  IssueCritereEntree,
  IssuesCollectees,
  ResultatEtatSentier,
} from "./trail-status.types.js";

export type {
  AlerteSentierEntree,
  EntreeEtatSentier,
  ForcageEtatEntree,
  InformationEtatSource,
  IssueCritereEntree,
  ResultatEtatSentier,
  SentierEtatEntree,
} from "./trail-status.types.js";

function libelleRegleAvecPassage(libelle: string, sens: string | null): string {
  return sens ? `${libelle} (${sens})` : libelle;
}

function construireMessagesIndisponibilite(
  nomSentier: string,
  secteur: string | undefined,
  isSourceIndisponible: boolean,
  reglesNonEvaluables: readonly string[],
): readonly string[] {
  const msgs: string[] = [];
  const ctx = secteur ? `${nomSentier} (secteur ${secteur})` : nomSentier;
  if (isSourceIndisponible) {
    msgs.push(
      `${ctx} : source d'état indisponible — veuillez vérifier l'état du sentier avant de partir`,
    );
  }
  if (reglesNonEvaluables.length > 0) {
    msgs.push(
      `${ctx} : règle(s) non évaluable(s) (${reglesNonEvaluables.join(", ")}) — veuillez vérifier l'état du sentier avant de partir`,
    );
  }
  return Object.freeze(msgs);
}

/** @complexityExemption Agrégation des alertes et dates de fraîcheur selon les règles déclenchées */
function construireAlertesEtDates(
  issues: IssuesCollectees,
  etatSource: EtatSourceResolu,
): {
  readonly alertes: readonly string[];
  readonly dates: readonly string[];
  readonly dateInfoEtat: string | null;
} {
  const alertes: string[] = [];
  if (etatSource.etatEffectif === ETAT_SENTIER_FERME) {
    alertes.push("Sentier fermé");
    if (etatSource.fermetureConserveeEnPanne === true) {
      alertes.push(
        "Source d'état en panne : dernière fermeture encore à jour conservée",
      );
    }
  }
  for (const r of issues.declenchees) {
    const suffixeForcage =
      etatSource.viaForcage && etatSource.etatEffectif === ETAT_SENTIER_OUVERT
        ? ` — forçage ouvert du ${etatSource.dateEffectif ?? "en cours"}`
        : "";
    alertes.push(
      `Règle déclenchée : ${libelleRegleAvecPassage(r.libelle, r.sens)}${suffixeForcage}`,
    );
  }
  for (const r of issues.nonEvaluables) {
    alertes.push(
      `Règle non évaluable : ${libelleRegleAvecPassage(r.libelle, r.sens)}`,
    );
  }
  if (etatSource.sourceIndisponible) {
    alertes.push("Source d'état indisponible");
  }

  const datesSet = new Set<string>(issues.datesDonnees);
  if (
    etatSource.etatEffectif === ETAT_SENTIER_FERME &&
    etatSource.dateEffectif
  ) {
    datesSet.add(etatSource.dateEffectif);
  } else if (
    issues.declenchees.length === 0 &&
    etatSource.dateEffectif !== null
  ) {
    datesSet.add(etatSource.dateEffectif);
  }

  let dateInfoEtat: string | null = etatSource.dateEffectif;
  if (
    etatSource.etatEffectif !== ETAT_SENTIER_FERME &&
    issues.declenchees.length > 0
  ) {
    dateInfoEtat = issues.datesDonnees[0] ?? etatSource.dateEffectif;
  } else if (etatSource.sourceIndisponible) {
    dateInfoEtat = etatSource.dateDerniereInfo;
  }

  return {
    alertes: Object.freeze(alertes),
    dates: Object.freeze([...datesSet]),
    dateInfoEtat,
  };
}

/**
 * Évalue l'état effectif d'un sentier à son heure de passage (`SPEC-TRAIL-05`).
 *
 * @param entree - Données du sentier, sources d'état, forçage et règles.
 * @returns État effectif, dates, alertes et messages associés.
 */
export function evaluerEtatSentier(
  entree: EntreeEtatSentier,
): ResultatEtatSentier {
  const sentierId = entree.sentierId ?? entree.sentier?.id ?? "";
  const nomSentier = entree.sentier?.nom ?? sentierId;
  const secteur = entree.sentier?.secteur ?? entree.sentier?.secteurId;
  const dansPanel =
    entree.sentier?.dansPanelPilote ??
    entree.sentier?.estPanelPilote ??
    entree.sentier?.panelPilote ??
    true;

  const instantDate = entree.instant
    ? entree.instant instanceof Date
      ? entree.instant
      : new Date(entree.instant)
    : null;

  const etatSource = resoudreEtatSource(entree, instantDate);
  const issues = collecterIssuesRegles(entree, dansPanel);
  const { alertes, dates, dateInfoEtat } = construireAlertesEtDates(
    issues,
    etatSource,
  );
  const alertesAdmin = filtrerAlertesEnCours(entree.alertes ?? [], instantDate);

  const aRegleDeclenchee = issues.declenchees.length > 0;
  const aRegleNonEvaluable = issues.nonEvaluables.length > 0;

  let etat: EtatSentier = ETAT_SENTIER_OUVERT;
  let libelleEtat = "ouvert";
  let isDesactive = false;
  let isEtatConnu = true;
  let shouldInviterVerifierEtat = false;

  if (etatSource.etatEffectif === ETAT_SENTIER_FERME) {
    etat = ETAT_SENTIER_FERME;
    libelleEtat = "fermé";
    isDesactive = true;
  } else if (aRegleDeclenchee) {
    etat = ETAT_SENTIER_DESACTIVE;
    libelleEtat = "désactivé par une règle de sécurité";
    isDesactive = true;
  } else if (etatSource.disponibleParDefaut) {
    etat = ETAT_SENTIER_OUVERT;
    libelleEtat = "aucune information d'état — disponible par défaut";
  } else if (etatSource.sourceIndisponible) {
    etat = ETAT_SENTIER_INCONNU;
    libelleEtat = "inconnu — source indisponible";
    isEtatConnu = false;
    shouldInviterVerifierEtat = true;
  } else if (aRegleNonEvaluable) {
    etat = ETAT_SENTIER_OUVERT;
    libelleEtat = "ouvert (règle non évaluable)";
    isEtatConnu = false;
    shouldInviterVerifierEtat = true;
  }

  const messages = isDesactive
    ? alertes
    : construireMessagesIndisponibilite(
        nomSentier,
        secteur,
        etatSource.sourceIndisponible,
        issues.nonEvaluables.map((r) => r.libelle),
      );

  const toutesAlertes = Object.freeze([
    ...alertes,
    ...alertesAdmin.map(
      (a) => a.libelle ?? a.message ?? a.contenu ?? String(a.id ?? ""),
    ),
  ]);

  return Object.freeze({
    sentierId,
    etat,
    etatSentier: etat,
    libelleEtat,
    estDesactive: isDesactive,
    desactive: isDesactive,
    etatConnu: isEtatConnu,
    disponibleParDefaut: etatSource.disponibleParDefaut,
    sourceIndisponible: etatSource.sourceIndisponible,
    regleNonEvaluable: aRegleNonEvaluable,
    invitationVerifierEtat: shouldInviterVerifierEtat,
    invitationVerifier: shouldInviterVerifierEtat,
    estForcageAdmin: etatSource.viaForcage === true,
    dateInfoEtat,
    dates,
    datesDonnees: issues.datesDonnees,
    reglesDeclenchees: Object.freeze(issues.declenchees.map((r) => r.libelle)),
    reglesNonEvaluables: Object.freeze(
      issues.nonEvaluables.map((r) => r.libelle),
    ),
    sensReglesNonEvaluables: Object.freeze([
      ...new Set(issues.nonEvaluables.map((r) => r.sens)),
    ]),
    alertes: toutesAlertes,
    alertesAdmin,
    messages,
    message:
      messages[0] ?? (etatSource.disponibleParDefaut ? libelleEtat : null),
  });
}

/** Sens et heure du premier passage où une règle se déclenche. */
export interface PassageDeclencheur {
  readonly sens: SensPassage | null;
  readonly heurePassage: string | null;
}

/**
 * Premier passage (dans le temps) où chaque règle se déclenche, par libellé :
 * la règle citée précise le sens et l'heure (`SPEC-TRAIL-05`, cas limite 6).
 *
 * @param issues - Issues des critères évalués sur les passages du sentier.
 * @returns Le passage déclencheur de chaque règle.
 */
export function passagesDeclencheurs(
  issues: readonly IssueCritereEntree[],
): ReadonlyMap<string, PassageDeclencheur> {
  const parRegle = new Map<string, { ms: number; issue: IssueCritereEntree }>();
  for (const issue of issues) {
    if (issue.issue !== "declenchee" || issue.sensibilite === undefined) {
      continue;
    }
    const ms = instantMs(issue.heurePassage);
    const actuel = parRegle.get(issue.sensibilite);
    if (actuel === undefined || ms < actuel.ms) {
      parRegle.set(issue.sensibilite, { ms, issue });
    }
  }
  return new Map(
    [...parRegle].map(([cle, v]) => [
      cle,
      {
        sens: sensCite(v.issue.sens),
        heurePassage: Number.isFinite(v.ms)
          ? formaterIsoReunion(new Date(v.ms))
          : null,
      },
    ]),
  );
}

/** Instant d'un passage en ms ; sans instant lisible, `+∞` (classé en dernier). */
function instantMs(valeur: string | Date | null | undefined): number {
  const ms =
    valeur instanceof Date ? valeur.getTime() : Date.parse(valeur ?? "");
  return Number.isNaN(ms) ? Number.POSITIVE_INFINITY : ms;
}

/** Sens cité par une règle : aller, retour ou inconnu (`null`). */
function sensCite(sens: string | undefined): SensPassage | null {
  return sens === SENS_PASSAGE_RETOUR || sens === SENS_PASSAGE_ALLER
    ? sens
    : null;
}
