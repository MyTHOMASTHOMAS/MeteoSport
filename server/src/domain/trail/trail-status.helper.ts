/**
 * @fileExemption Sous-module d'assistance de [SRV-DOM-046] dépassant 300 lignes
 * après formatage Prettier pour préserver la cohésion des règles d'état sentier.
 * @pendingAudit Sous-module d'assistance de [SRV-DOM-046] (`trail-status.engine.ts`)
 * extrait pour respecter `SPEC-ARCH-07` (compacité <= 300 lignes, CC <= 10,
 * profondeur <= 3).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { forcageEnVigueur } from "../admin/index.js";
import type {
  AlerteSentierEntree,
  EntreeEtatSentier,
  EtatSourceResolu,
  ForcageEtatEntree,
  InformationEtatSource,
  IssueCritereEntree,
  IssuesCollectees,
} from "./trail-status.types.js";

/**
 * Normalise une date en chaîne ISO-8601 UTC.
 *
 * @param valeur - Date brute.
 * @returns Chaîne ISO ou `null`.
 */
export function normaliserDateIso(
  valeur: string | Date | null | undefined,
): string | null {
  if (valeur === undefined || valeur === null || valeur === "") return null;
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  return Number.isNaN(date.getTime()) ? String(valeur) : date.toISOString();
}

/**
 * Convertit une date en millisecondes Unix, ou `null` si absente/invalide.
 *
 * @param valeur - Date brute.
 * @returns Timestamp en millisecondes ou `null`.
 */
export function timestampMs(
  valeur: string | Date | null | undefined,
): number | null {
  if (valeur === undefined || valeur === null || valeur === "") return null;
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  const ms = date.getTime();
  return Number.isNaN(ms) ? null : ms;
}

function dateDeInfo(info: InformationEtatSource): string | Date | null {
  return (
    info.dateInfoEtat ??
    info.date ??
    info.majLe ??
    info.recuLe ??
    info.horodatage ??
    null
  );
}

/** @complexityExemption Contrôle multi-critères de fraîcheur et disponibilité d'une source d'état */
function estInfoAJour(
  info: InformationEtatSource,
  instantMs: number | null,
  ageMaxHeures: number | undefined,
): boolean {
  if (info.aJour === false || info.perime === true) return false;
  if (
    info.sourceDisponible === false ||
    info.disponible === false ||
    info.enPanne === true
  ) {
    return false;
  }
  const infoMs = timestampMs(dateDeInfo(info));
  if (ageMaxHeures !== undefined && instantMs !== null && infoMs !== null) {
    if (instantMs - infoMs > ageMaxHeures * 3_600_000) return false;
  }
  return info.etat === ETAT_SENTIER_OUVERT || info.etat === ETAT_SENTIER_FERME;
}

function fusionnerParSource(
  infos: readonly InformationEtatSource[],
): readonly InformationEtatSource[] {
  const parSource = new Map<string, InformationEtatSource>();
  for (const info of infos) {
    const cle = info.sourceId ?? info.source ?? "__default__";
    const existante = parSource.get(cle);
    if (!existante) {
      parSource.set(cle, info);
      continue;
    }
    const msNouvelle = timestampMs(dateDeInfo(info)) ?? -Infinity;
    const msExistante = timestampMs(dateDeInfo(existante)) ?? -Infinity;
    if (msNouvelle >= msExistante) parSource.set(cle, info);
  }
  return [...parSource.values()];
}

function resoudreForcageActif(
  entree: EntreeEtatSentier,
  instantDate: Date | null,
): EtatSourceResolu | null {
  const brut = entree.forcageEnVigueur ?? entree.forcage ?? null;
  if (brut === null || typeof brut !== "object") return null;
  const candidat = brut as ForcageEtatEntree;

  const aBornes =
    candidat.creeLe !== undefined ||
    candidat.poseLe !== undefined ||
    candidat.expireLe !== undefined ||
    candidat.retireLe !== undefined;
  const actif =
    aBornes && instantDate !== null
      ? forcageEnVigueur({ forcage: candidat, instant: instantDate })
      : candidat;
  if (!actif) return null;

  const etatBrut = actif.etat ?? actif.etatForce;
  const etat =
    etatBrut === ETAT_SENTIER_FERME ? ETAT_SENTIER_FERME : ETAT_SENTIER_OUVERT;
  return {
    etatEffectif: etat,
    dateEffectif: normaliserDateIso(
      actif.date ?? actif.poseLe ?? actif.creeLe ?? null,
    ),
    viaForcage: true,
    disponibleParDefaut: false,
    sourceIndisponible: false,
    dateDerniereInfo: null,
  };
}

/**
 * Résout l'état issu du forçage ou de la fusion des sources d'état.
 *
 * @complexityExemption Fusion multi-sources avec priorité au forçage administrateur
 * @param entree - Entrée du moteur.
 * @param instantDate - Instant de référence.
 * @returns État source résolu.
 */
export function resoudreEtatSource(
  entree: EntreeEtatSentier,
  instantDate: Date | null,
): EtatSourceResolu {
  const viaForcage = resoudreForcageActif(entree, instantDate);
  if (viaForcage) return viaForcage;

  const brutesRaw =
    entree.informationsEtat ??
    (entree.informationEtat ? [entree.informationEtat] : []);
  const brutes = brutesRaw.filter(
    (item): item is InformationEtatSource =>
      item !== null && typeof item === "object",
  );
  const infos = fusionnerParSource(brutes);
  const enPanne =
    entree.sourceEnPanne === true ||
    entree.sourceEtat?.enPanne === true ||
    entree.sourceEtat?.disponible === false;
  const aucuneSource =
    entree.sentier?.aucuneSourceJamais === true ||
    entree.sentier?.aucuneSourceRattachee === true ||
    (entree.sourceEtat === null && infos.length === 0);

  if (infos.length === 0 && aucuneSource && !enPanne) {
    return {
      etatEffectif: ETAT_SENTIER_OUVERT,
      dateEffectif: null,
      viaForcage: false,
      disponibleParDefaut: true,
      sourceIndisponible: false,
      dateDerniereInfo: null,
    };
  }

  const instantMs = instantDate ? instantDate.getTime() : null;
  // P-17 : pendant une panne, seul un état « fermé » encore à jour est gardé.
  const aJour = infos.filter(
    (i) =>
      estInfoAJour(i, instantMs, entree.ageMaxHeures) &&
      (!enPanne || i.etat === ETAT_SENTIER_FERME),
  );
  const datesConnues = infos
    .map((i) => ({
      iso: normaliserDateIso(dateDeInfo(i)),
      ms: timestampMs(dateDeInfo(i)) ?? -Infinity,
    }))
    .filter((d): d is { iso: string; ms: number } => d.iso !== null)
    .sort((a, b) => b.ms - a.ms);
  const dateDerniereInfo = datesConnues[0]?.iso ?? null;

  if (aJour.length === 0) {
    const defaut = infos.length === 0 && !enPanne;
    return {
      etatEffectif: defaut ? ETAT_SENTIER_OUVERT : null,
      dateEffectif: null,
      viaForcage: false,
      disponibleParDefaut: defaut,
      sourceIndisponible: !defaut,
      dateDerniereInfo: defaut ? null : dateDerniereInfo,
    };
  }

  const fermee = aJour.find((i) => i.etat === ETAT_SENTIER_FERME);
  if (fermee) {
    return {
      etatEffectif: ETAT_SENTIER_FERME,
      dateEffectif: normaliserDateIso(dateDeInfo(fermee)),
      viaForcage: false,
      disponibleParDefaut: false,
      sourceIndisponible: false,
      dateDerniereInfo,
      fermetureConserveeEnPanne: enPanne,
    };
  }

  const plusRecente = [...aJour].sort(
    (a, b) =>
      (timestampMs(dateDeInfo(b)) ?? -Infinity) -
      (timestampMs(dateDeInfo(a)) ?? -Infinity),
  )[0];
  return {
    etatEffectif: ETAT_SENTIER_OUVERT,
    dateEffectif: normaliserDateIso(
      plusRecente ? dateDeInfo(plusRecente) : null,
    ),
    viaForcage: false,
    disponibleParDefaut: false,
    sourceIndisponible: false,
    dateDerniereInfo,
  };
}

function extraireListeIssues(brut: unknown): readonly IssueCritereEntree[] {
  if (Array.isArray(brut)) return brut as readonly IssueCritereEntree[];
  if (brut !== null && typeof brut === "object") {
    const obj = brut as {
      readonly issues?: readonly IssueCritereEntree[];
      readonly lignes?: readonly IssueCritereEntree[];
      readonly resultats?: readonly IssueCritereEntree[];
    };
    return obj.issues ?? obj.lignes ?? obj.resultats ?? [];
  }
  return [];
}

/**
 * Collecte les règles déclenchées et non évaluables pour un sentier.
 *
 * @complexityExemption Agrégation des issues de règles sur les différentes formes d'entrée
 * @param entree - Entrée du moteur.
 * @param isDansPanelPilote - `true` si le sentier appartient au panel pilote.
 * @returns Issues collectées.
 */
export function collecterIssuesRegles(
  entree: EntreeEtatSentier,
  isDansPanelPilote: boolean,
): IssuesCollectees {
  if (!isDansPanelPilote) {
    return { declenchees: [], nonEvaluables: [], datesDonnees: [] };
  }

  const libelleParId = new Map<string, string>();
  for (const c of entree.criteres ?? []) {
    if (c.id) libelleParId.set(c.id, c.sensibilite ?? c.id);
  }

  const avecSens = (
    liste: readonly IssueCritereEntree[],
    sens: string,
  ): IssueCritereEntree[] =>
    liste.map((i) => ({ ...i, sens: i.sens ?? i.sensPassage ?? sens }));
  const brutes: IssueCritereEntree[] = [
    ...(entree.issuesCriteres ?? []),
    ...extraireListeIssues(entree.evaluationRegles),
    ...avecSens(extraireListeIssues(entree.evaluationReglesAller), "aller"),
    ...avecSens(extraireListeIssues(entree.evaluationReglesRetour), "retour"),
  ];

  const declenchees: {
    id: string;
    libelle: string;
    sens: string | null;
    date: string | null;
  }[] = [];
  const nonEvaluables: { id: string; libelle: string; sens: string | null }[] =
    [];
  const datesSet = new Set<string>();
  const idsDeclenches = new Set<string>();

  for (const item of brutes) {
    const id = item.critereId ?? item.id ?? item.ligneId ?? "";
    const issue = String(item.issue ?? item.resultat ?? item.statut ?? "");
    const libelle = item.sensibilite ?? libelleParId.get(id) ?? id;
    const date = normaliserDateIso(
      item.dateDonnee ?? item.dateUtilisee ?? null,
    );
    if (issue === "declenchee") {
      if (id) idsDeclenches.add(id);
      if (date) datesSet.add(date);
      declenchees.push({
        id,
        libelle,
        sens: item.sens ?? item.sensPassage ?? null,
        date,
      });
    } else if (issue === "non_evaluable") {
      nonEvaluables.push({
        id,
        libelle,
        sens: item.sens ?? item.sensPassage ?? null,
      });
    }
  }

  for (const id of entree.criteresDeclenches ?? []) {
    if (!idsDeclenches.has(id)) {
      declenchees.push({
        id,
        libelle: libelleParId.get(id) ?? id,
        sens: null,
        date: null,
      });
    }
  }

  return {
    declenchees: Object.freeze(declenchees),
    nonEvaluables: Object.freeze(nonEvaluables),
    datesDonnees: Object.freeze([...datesSet]),
  };
}

/**
 * Filtre les alertes R-11 en cours à l'instant donné.
 *
 * @param alertes - Alertes candidates.
 * @param instantDate - Instant de référence.
 * @returns Alertes actives.
 */
export function filtrerAlertesEnCours(
  alertes: readonly AlerteSentierEntree[],
  instantDate: Date | null,
): readonly AlerteSentierEntree[] {
  const instantMs = instantDate ? instantDate.getTime() : null;
  return Object.freeze(
    alertes.filter((a) => {
      if (a.enCours === false) return false;
      if (a.retireLe !== undefined && a.retireLe !== null) return false;
      if (instantMs === null) return true;
      const debutMs = timestampMs(a.debut);
      if (debutMs !== null && debutMs > instantMs) return false;
      const finMs = timestampMs(a.expireLe ?? a.fin);
      if (finMs !== null && finMs <= instantMs) return false;
      return true;
    }),
  );
}
