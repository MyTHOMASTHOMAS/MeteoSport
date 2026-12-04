/**
 * @fileExemption Sous-module d'assistance de [SRV-DOM-048] dépassant 300 lignes
 * après formatage Prettier pour préserver la cohésion des helpers de trajet conseillé.
 * @pendingAudit Sous-module d'assistance de [SRV-DOM-048] (`advised-route.engine.ts`)
 * extrait pour respecter `SPEC-ARCH-07` (compacité <= 300 lignes, CC <= 10,
 * profondeur <= 3).
 *
 * @packageDocumentation
 */
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_INCONNU,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import type {
  CandidatTrajetConseille,
  EntreeTrajetConseille,
  PassageTrajetConseille,
  PointGeoSimple,
  ResultatAdmissibiliteCandidat,
} from "./advised-route.types.js";
import {
  etatEffectifBrut,
  indisponibilitePassageBrut,
} from "./advised-route-sources.helper.js";
import { filtrerAlertesEnCours } from "./trail-status.helper.js";
import type {
  AlerteSentierEntree,
  ResultatEtatSentier,
} from "./trail-status.types.js";

/**
 * Calcule la distance Haversine approximative en mètres entre deux points.
 *
 * @param a - Premier point.
 * @param b - Deuxième point.
 * @returns Distance en mètres ou `Number.POSITIVE_INFINITY`.
 */
export function distanceHaversineM(
  a: PointGeoSimple | undefined,
  b: PointGeoSimple | undefined,
): number {
  if (!a || !b) return Number.POSITIVE_INFINITY;
  const lat1 = a.latitude ?? a.lat;
  const lon1 = a.longitude ?? a.lon;
  const lat2 = b.latitude ?? b.lat;
  const lon2 = b.longitude ?? b.lon;
  if (
    lat1 === undefined ||
    lon1 === undefined ||
    lat2 === undefined ||
    lon2 === undefined
  ) {
    return Number.POSITIVE_INFINITY;
  }
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLon / 2);
  const h = s1 * s1 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * s2 * s2;
  return 2 * 6_371_000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

function estEtatDesactive(etat: unknown): boolean {
  return etat === ETAT_SENTIER_FERME || etat === ETAT_SENTIER_DESACTIVE;
}

function commePassage(item: unknown): PassageTrajetConseille | null {
  if (item === null || typeof item !== "object") return null;
  return item;
}

/**
 * Analyse le trajet choisi pour déterminer s'il déclenche un trajet conseillé.
 *
 * @complexityExemption Agrégation multi-sources des flags panel pilote et état désactivé
 * @param entree - Entrée complète.
 * @returns Statut de déclenchement et sentiers désactivés.
 */
export function analyserDeclenchement(entree: EntreeTrajetConseille): {
  readonly aSentierDesactive: boolean;
  readonly dansPanelPilote: boolean;
  readonly sentiersDesactives: ReadonlySet<string>;
} {
  const sentiersPilotes = new Set<string>();
  for (const p of entree.parcoursPilotes ?? []) {
    for (const id of p.sentierIds ?? []) {
      sentiersPilotes.add(id);
    }
  }
  for (const [id, s] of Object.entries(entree.sentiers ?? {})) {
    if (
      s.dansPanelPilote === true ||
      s.estPanelPilote === true ||
      s.panelPilote === true
    ) {
      sentiersPilotes.add(id);
    }
  }

  const desactives = new Set<string>();
  let isDansPanel = false;

  for (const raw of entree.trajetChoisi?.passages ?? []) {
    const passage = commePassage(raw);
    if (!passage) continue;
    const sid = passage.sentierId ?? "";
    const etatGlobal = sid ? entree.etatsSentiers?.[sid] : undefined;
    const desactive =
      estEtatDesactive(passage.etat) ||
      passage.desactive === true ||
      passage.estDesactive === true ||
      passage.resultatEtat?.estDesactive === true ||
      etatGlobal?.estDesactive === true ||
      indisponibilitePassageBrut(entree, passage) !== null;
    if (!desactive) continue;
    if (sid) desactives.add(sid);

    const sMeta = sid ? entree.sentiers?.[sid] : undefined;
    const estPilote =
      passage.dansPanelPilote ??
      passage.estPanelPilote ??
      passage.panelPilote ??
      sMeta?.dansPanelPilote ??
      sMeta?.estPanelPilote ??
      sMeta?.panelPilote ??
      (sid ? sentiersPilotes.has(sid) : false);
    if (estPilote) isDansPanel = true;
  }

  return {
    aSentierDesactive: desactives.size > 0,
    dansPanelPilote: isDansPanel,
    sentiersDesactives: desactives,
  };
}

/**
 * Indique si la règle non évaluable d'un état concerne le sens du passage
 * (sens non précisé : tous les passages sont concernés).
 */
function concerneSens(
  res: ResultatEtatSentier,
  sens: string | undefined,
): boolean {
  const sensListe = res.sensReglesNonEvaluables;
  if (sensListe === undefined || sensListe.length === 0) return true;
  return sensListe.includes(null) || sensListe.includes(sens ?? "aller");
}

/** @complexityExemption Vérification exhaustive des motifs de rejet par passage et sens aller/retour */
function motifRejetPassage(
  passage: PassageTrajetConseille,
  etatGlobal: ResultatEtatSentier | undefined,
  sourceEtat:
    | Readonly<{
        etat?: string;
        aJour?: boolean;
        connu?: boolean;
        disponibleParDefaut?: boolean;
      }>
    | undefined,
): string | null {
  const estRetour = passage.sens === "retour";
  const sfx = estRetour ? "_retour" : "";
  const txtRetour = estRetour ? " au retour" : "";
  if (
    estEtatDesactive(passage.etat) ||
    passage.desactive === true ||
    passage.estDesactive === true
  ) {
    return "sentier_ferme_ou_desactive — ferme";
  }
  if (passage.regleNonEvaluable === true)
    return `regle_non_evaluable${sfx} — regle non evaluable${txtRetour}`;
  if (passage.sourceIndisponible === true)
    return `etat_inconnu${sfx} — source indisponible${txtRetour}`;
  if (
    passage.disponibleParDefaut !== true &&
    (passage.etatConnu === false ||
      passage.aJour === false ||
      passage.etat === ETAT_SENTIER_INCONNU)
  ) {
    return `etat_inconnu${sfx} — etat inconnu${txtRetour}`;
  }
  const res = passage.resultatEtat ?? etatGlobal;
  if (res?.estDesactive) return "sentier_ferme_ou_desactive — ferme";
  if (res?.regleNonEvaluable && concerneSens(res, passage.sens))
    return `regle_non_evaluable${sfx} — regle non evaluable${txtRetour}`;
  if (
    res &&
    (res.sourceIndisponible ||
      (!res.etatConnu && !res.disponibleParDefaut && !res.regleNonEvaluable))
  ) {
    return `etat_inconnu${sfx} — source indisponible${txtRetour}`;
  }
  if (sourceEtat && estEtatDesactive(sourceEtat.etat))
    return "sentier_ferme_ou_desactive — ferme";
  if (
    sourceEtat &&
    sourceEtat.disponibleParDefaut !== true &&
    (sourceEtat.aJour === false || sourceEtat.connu === false)
  ) {
    return "etat_inconnu — source indisponible";
  }
  return null;
}

/** @complexityExemption Contrôle croisé des passages et états globaux des sentiers candidats */
function motifRejetPassagesEtEtats(
  candidat: CandidatTrajetConseille,
  entree: EntreeTrajetConseille,
  ids: readonly string[],
): string | null {
  for (const raw of candidat.passages ?? []) {
    const passage = commePassage(raw);
    if (!passage) continue;
    const sid = passage.sentierId ?? "";
    const etatGlobal = sid
      ? (candidat.etatsSentiers?.[sid] ?? entree.etatsSentiers?.[sid])
      : undefined;
    // Un forçage R-08 actif prime sur l'état reçu de la source.
    const sourceEtat =
      sid && etatEffectifBrut(entree, sid)?.viaForcage !== true
        ? entree.etatsSources?.find((s) => s.sentierId === sid)
        : undefined;
    const motif = motifRejetPassage(passage, etatGlobal, sourceEtat);
    if (motif) return motif;
  }
  for (const id of ids) {
    const etatGlobal =
      candidat.etatsSentiers?.[id] ?? entree.etatsSentiers?.[id];
    if (!etatGlobal) continue;
    if (etatGlobal.estDesactive) return "sentier_ferme_ou_desactive — ferme";
    if (etatGlobal.regleNonEvaluable) return "regle_non_evaluable";
    if (
      etatGlobal.sourceIndisponible ||
      (!etatGlobal.etatConnu && !etatGlobal.disponibleParDefaut)
    ) {
      return "etat_inconnu — source indisponible";
    }
  }
  return null;
}

/** @complexityExemption Évaluation combinée des filtres dénivelé et difficulté maximale */
function motifRejetFiltres(
  candidat: CandidatTrajetConseille,
  entree: EntreeTrajetConseille,
): string | null {
  const deniveleMax = entree.filtres?.deniveleAccepte;
  if (deniveleMax !== undefined && deniveleMax !== null) {
    const allerRetour =
      entree.filtres?.allerRetour === true ||
      entree.filtres?.typeSortie === TYPE_SORTIE_ALLER_RETOUR ||
      entree.typeSortie === TYPE_SORTIE_ALLER_RETOUR;
    const deniveleSortie =
      candidat.deniveleSortieM ??
      (candidat.denivelePositifM !== undefined
        ? candidat.denivelePositifM +
          (allerRetour ? (candidat.deniveleNegatifM ?? 0) : 0)
        : undefined);
    if (deniveleSortie !== undefined && deniveleSortie > deniveleMax)
      return "filtre_denivele";
  }
  const diffMax = entree.filtres?.difficulteMaximale;
  if (diffMax && candidat.cotation && entree.echelleCotation) {
    const rangCandidat = entree.echelleCotation.indexOf(candidat.cotation);
    const rangMax = entree.echelleCotation.indexOf(diffMax);
    if (rangCandidat !== -1 && rangMax !== -1 && rangCandidat > rangMax)
      return "filtre_difficulte";
  }
  return null;
}

/**
 * Évalue si un candidat est éligible (panel, disponibilité, filtres) et retourne le motif de rejet éventuel.
 *
 * @complexityExemption Orchestration des règles d'admissibilité d'un candidat de trajet conseillé
 * @param candidat - Candidat évalué.
 * @param entree - Entrée complète.
 * @param sentiersDesactives - Sentiers désactivés du trajet choisi.
 * @returns Résultat d'admissibilité avec motif de rejet si écarté.
 */
export function evaluerAdmissibiliteCandidat(
  candidat: CandidatTrajetConseille,
  entree: EntreeTrajetConseille,
  sentiersDesactives: ReadonlySet<string>,
): ResultatAdmissibiliteCandidat {
  if (candidat.horsPanel === true || candidat.dansPanelPilote === false) {
    return { admissible: false, motif: "hors_panel" };
  }
  if (
    candidat.disponible === false ||
    candidat.disponibleStructurelle === false
  ) {
    return { admissible: false, motif: "indisponible" };
  }
  if (candidat.regleDeclenchee === true)
    return { admissible: false, motif: "regle_declenchee" };
  if (candidat.regleNonEvaluable === true)
    return { admissible: false, motif: "regle_non_evaluable" };
  if (candidat.sourceEnPanne === true || candidat.dernierEtatPerime === true) {
    return { admissible: false, motif: "etat_inconnu — source indisponible" };
  }
  if (estEtatDesactive(candidat.etatSentier)) {
    return { admissible: false, motif: "sentier_ferme_ou_desactive — ferme" };
  }
  const ids =
    candidat.sentierIds ?? (candidat.sentierId ? [candidat.sentierId] : []);
  if (ids.some((id) => sentiersDesactives.has(id))) {
    return { admissible: false, motif: "sentier_desactive" };
  }
  for (const raw of candidat.passages ?? []) {
    const passage = commePassage(raw);
    const indispo = passage
      ? indisponibilitePassageBrut(entree, passage)
      : null;
    if (indispo) return { admissible: false, ...indispo };
  }
  const motifEtat = motifRejetPassagesEtEtats(candidat, entree, ids);
  if (motifEtat) return { admissible: false, motif: motifEtat };
  const motifFiltre = motifRejetFiltres(candidat, entree);
  if (motifFiltre) return { admissible: false, motif: motifFiltre };
  return { admissible: true };
}

/**
 * Filtre les alertes R-11 actives à l'instant donné pour un ensemble de sentiers.
 *
 * @param entree - Entrée complète.
 * @param sentierIds - Sentiers du candidat.
 * @returns Alertes en cours rattachées à ces sentiers.
 */
export function alertesActivesPourSentiers(
  entree: EntreeTrajetConseille,
  sentierIds: readonly string[],
  alertesCandidat?: readonly unknown[],
): readonly unknown[] {
  const cible = new Set(sentierIds);
  const candidates = (entree.alertes ?? []).filter(
    (a) => a.sentierId === undefined || cible.has(a.sentierId),
  );
  const instantDate = entree.instant
    ? entree.instant instanceof Date
      ? entree.instant
      : new Date(entree.instant)
    : null;
  const activesEntree = filtrerAlertesEnCours(candidates, instantDate);
  const textesCandidat: unknown[] = [];
  const objetsCandidat: AlerteSentierEntree[] = [];
  for (const alerte of alertesCandidat ?? []) {
    if (typeof alerte === "string") {
      textesCandidat.push(alerte);
    } else if (alerte !== null && typeof alerte === "object") {
      objetsCandidat.push(alerte);
    }
  }
  const activesCandidat = filtrerAlertesEnCours(objetsCandidat, instantDate);
  return Object.freeze([
    ...activesEntree,
    ...activesCandidat,
    ...textesCandidat,
  ]);
}

/**
 * Normalise le type de sortie effectif.
 *
 * @param entree - Entrée du moteur.
 * @returns Type de sortie normalisé.
 */
export function resoudreTypeSortie(entree: EntreeTrajetConseille): string {
  return (
    entree.filtres?.typeSortie ??
    entree.typeSortie ??
    entree.trajetChoisi.typeSortie ??
    (entree.filtres?.allerRetour === true ||
    entree.trajetChoisi.allerRetour === true
      ? TYPE_SORTIE_ALLER_RETOUR
      : TYPE_SORTIE_ALLER_SIMPLE)
  );
}
