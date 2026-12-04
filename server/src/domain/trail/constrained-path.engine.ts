/**
 * [SRV-DOM-042] Plus court chemin sous contraintes de dénivelé accepté et
 * de difficulté maximale, par étiquettes non dominées et départage
 * déterministe (`SPEC-TRAIL-02`, `ADR-007`, `REQ-107`).
 *
 * @packageDocumentation
 */
import type {
  EntreeTrajetChoisi,
  GrapheSentiers,
  TrajetChoisi,
  TraverseeArete,
} from "./trail-graph.types.js";
import {
  construireTrajetDepuisTraversees,
  estSortieAllerRetour,
  respecteDifficulte,
} from "./trail-path.helper.js";

/** Critère principal d'optimisation de la recherche de chemin. */
export type CritereCheminOptimal = "distance" | "denivele";

/** Paramètres de la recherche par étiquettes non dominées. */
export interface ParamsRechercheChemin {
  readonly graphe: GrapheSentiers;
  readonly departId: string;
  readonly arriveeId: string;
  readonly allerRetour: boolean;
  readonly deniveleAccepteM: number | null;
  readonly difficulteMaximale: string | null;
  readonly echelleCotation?: readonly string[];
  readonly critere: CritereCheminOptimal;
}

/** Étiquette d'un chemin partiel dans l'exploration par étiquettes. */
interface EtiquetteChemin {
  readonly noeudId: string;
  readonly distanceAllerM: number;
  readonly costDPlusM: number;
  readonly traversees: readonly TraverseeArete[];
  readonly noeudsVisites: ReadonlySet<string>;
  readonly cleChemin: string;
}

/** Résultat brut d'une recherche de chemin optimal. */
export interface CheminOptimalTrouve {
  readonly traversees: readonly TraverseeArete[];
  readonly distanceAllerM: number;
  readonly costDPlusM: number;
}

/**
 * Compare deux étiquettes selon le critère principal puis secondaire et la clé.
 *
 * @param a - Première étiquette.
 * @param b - Seconde étiquette.
 * @param critere - Critère d'optimisation.
 * @returns Négatif si `a < b`, positif si `a > b`, sinon 0.
 */
function comparerEtiquettes(
  a: Readonly<EtiquetteChemin>,
  b: Readonly<EtiquetteChemin>,
  critere: CritereCheminOptimal,
): number {
  // P-9 : à distance égale, seul l'ordre des identifiants départage (le
  // dénivelé n'est pas un critère secondaire du trajet le plus court).
  const [pA, sA, pB, sB] =
    critere === "distance"
      ? [a.distanceAllerM, 0, b.distanceAllerM, 0]
      : [a.costDPlusM, a.distanceAllerM, b.costDPlusM, b.distanceAllerM];
  if (pA !== pB) return pA - pB;
  if (sA !== sB) return sA - sB;
  return a.cleChemin.localeCompare(b.cleChemin);
}

/**
 * Indique si une étiquette existante domine la candidate.
 *
 * @param existante - Étiquette déjà retenue au nœud.
 * @param candidate - Nouvelle étiquette candidate.
 * @returns `true` si `candidate` est dominée.
 */
function estDomineePar(
  existante: Readonly<EtiquetteChemin>,
  candidate: Readonly<EtiquetteChemin>,
): boolean {
  if (
    existante.distanceAllerM > candidate.distanceAllerM ||
    existante.costDPlusM > candidate.costDPlusM
  ) {
    return false;
  }
  if (
    existante.distanceAllerM < candidate.distanceAllerM ||
    existante.costDPlusM < candidate.costDPlusM
  ) {
    return true;
  }
  return existante.cleChemin.localeCompare(candidate.cleChemin) <= 0;
}

/**
 * Insère une étiquette dans la liste non dominée d'un nœud si elle est utile.
 *
 * @param retenuesParNoeud - Carte des étiquettes non dominées par nœud.
 * @param candidate - Étiquette candidate.
 * @returns `true` si la candidate a été retenue.
 */
function accepterSiNonDominee(
  retenuesParNoeud: Map<string, EtiquetteChemin[]>,
  candidate: EtiquetteChemin,
): boolean {
  const existantes = retenuesParNoeud.get(candidate.noeudId) ?? [];
  for (const e of existantes) {
    if (estDomineePar(e, candidate)) {
      return false;
    }
  }
  const filtrees = existantes.filter((e) => !estDomineePar(candidate, e));
  filtrees.push(candidate);
  retenuesParNoeud.set(candidate.noeudId, filtrees);
  return true;
}

/**
 * Retire et retourne la meilleure étiquette de la file selon le critère.
 *
 * @param file - File d'étiquettes en attente.
 * @param critere - Critère de tri.
 * @returns Étiquette minimale, ou `undefined` si file vide.
 */
function extraireMeilleureEtiquette(
  file: EtiquetteChemin[],
  critere: CritereCheminOptimal,
): EtiquetteChemin | undefined {
  if (file.length === 0) {
    return undefined;
  }
  let meilleurIdx = 0;
  for (let i = 1; i < file.length; i += 1) {
    const cur = file[i];
    const best = file[meilleurIdx];
    if (cur && best && comparerEtiquettes(cur, best, critere) < 0) {
      meilleurIdx = i;
    }
  }
  const [extrait] = file.splice(meilleurIdx, 1);
  return extrait;
}

/**
 * Recherche un chemin optimal entre deux nœuds sous contraintes
 * (`SPEC-TRAIL-02`, `SPEC-TRAIL-03`).
 *
 * @param params - Paramètres de recherche.
 * @returns Chemin optimal trouvé, ou `null` si aucun chemin ne respecte les contraintes.
 */
export function rechercherCheminOptimal(
  params: Readonly<ParamsRechercheChemin>,
): CheminOptimalTrouve | null {
  const { graphe, departId, arriveeId, allerRetour } = params;
  if (!graphe.noeuds.has(departId) || !graphe.noeuds.has(arriveeId)) {
    return null;
  }
  const plafondDPlus = params.deniveleAccepteM ?? Number.POSITIVE_INFINITY;
  const etiquetteInitiale: EtiquetteChemin = {
    noeudId: departId,
    distanceAllerM: 0,
    costDPlusM: 0,
    traversees: [],
    noeudsVisites: new Set([departId]),
    cleChemin: "",
  };
  const file: EtiquetteChemin[] = [etiquetteInitiale];
  const retenues = new Map<string, EtiquetteChemin[]>([
    [departId, [etiquetteInitiale]],
  ]);

  while (file.length > 0) {
    const courante = extraireMeilleureEtiquette(file, params.critere);
    if (!courante) {
      break;
    }
    if (courante.noeudId === arriveeId && courante.traversees.length > 0) {
      return {
        traversees: courante.traversees,
        distanceAllerM: courante.distanceAllerM,
        costDPlusM: courante.costDPlusM,
      };
    }
    etendreEtiquette({
      courante,
      graphe,
      allerRetour,
      plafondDPlus,
      difficulteMaximale: params.difficulteMaximale,
      echelleCotation: params.echelleCotation,
      retenues,
      file,
    });
  }
  return null;
}

/**
 * Étend une étiquette vers ses voisins admissibles.
 *
 * @param ctx - Contexte d'expansion.
 */
function etendreEtiquette(ctx: {
  readonly courante: EtiquetteChemin;
  readonly graphe: GrapheSentiers;
  readonly allerRetour: boolean;
  readonly plafondDPlus: number;
  readonly difficulteMaximale: string | null;
  readonly echelleCotation?: readonly string[];
  readonly retenues: Map<string, EtiquetteChemin[]>;
  readonly file: EtiquetteChemin[];
}): void {
  const { courante } = ctx;
  const sortantes = ctx.graphe.adjacence.get(courante.noeudId) ?? [];
  for (const t of sortantes) {
    if (courante.noeudsVisites.has(t.versNoeudId)) continue;
    if (
      !respecteDifficulte(
        t.arete.cotation,
        ctx.difficulteMaximale,
        ctx.echelleCotation,
      )
    ) {
      continue;
    }
    const deltaDPlus = ctx.allerRetour
      ? t.denivelePositifM + t.deniveleNegatifM
      : t.denivelePositifM;
    const nouveauDPlus = courante.costDPlusM + deltaDPlus;
    if (nouveauDPlus > ctx.plafondDPlus) {
      continue;
    }
    const nouveauxVisites = new Set(courante.noeudsVisites);
    nouveauxVisites.add(t.versNoeudId);
    const nouvelleCle =
      courante.cleChemin === ""
        ? t.arete.id
        : `${courante.cleChemin}|${t.arete.id}`;
    const candidate: EtiquetteChemin = {
      noeudId: t.versNoeudId,
      distanceAllerM: courante.distanceAllerM + t.longueurM,
      costDPlusM: nouveauDPlus,
      traversees: [...courante.traversees, t],
      noeudsVisites: nouveauxVisites,
      cleChemin: nouvelleCle,
    };
    if (accepterSiNonDominee(ctx.retenues, candidate)) {
      ctx.file.push(candidate);
    }
  }
}

/**
 * Construit le trajet choisi le plus court respectant le dénivelé accepté et
 * la difficulté maximale (`SPEC-TRAIL-02`).
 *
 * @param entree - Graphe, points et critères de recherche.
 * @returns Trajet choisi figé, ou `null` si aucun itinéraire ne convient.
 */
export function construireTrajetChoisi(
  entree: Readonly<EntreeTrajetChoisi>,
): TrajetChoisi | null {
  if (entree.depart?.horsReferentiel === true) {
    return null;
  }
  const allerRetour = estSortieAllerRetour(
    entree.typeSortie,
    entree.allerRetour,
  );
  const chemin = rechercherCheminOptimal({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    echelleCotation: entree.echelleCotation,
    critere: "distance",
  });
  if (chemin === null) {
    return null;
  }
  return construireTrajetDepuisTraversees({
    traversees: chemin.traversees,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    idsPanelPilote: entree.idsPanelPilote,
  });
}
