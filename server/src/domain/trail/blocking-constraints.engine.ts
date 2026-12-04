/**
 * [SRV-DOM-043] Identification des contraintes bloquantes (points non reliés,
 * dénivelé accepté, difficulté maximale, point hors référentiel), calcul du
 * dénivelé minimal nécessaire et recherche d'un parcours proche réalisable
 * (`SPEC-TRAIL-03`, `ADR-007`).
 *
 * @packageDocumentation
 */
import {
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_POINTS_NON_RELIES,
  type ContrainteBloquante,
} from "@meteosport/shared/constants/trail.constants.js";

import { rechercherParcoursProche } from "./blocking-constraints-proche.helper.js";
import { rattacherPoint } from "./point-snapping.engine.js";
import {
  construireTrajetChoisi,
  rechercherCheminOptimal,
} from "./constrained-path.engine.js";
import type {
  EntreeTrajetChoisi,
  GrapheSentiers,
  Point3d,
  PointRattache,
  ResultatContraintesBloquantes,
} from "./trail-graph.types.js";
import { estSortieAllerRetour } from "./trail-path.helper.js";

/** Point saisi résolu : nœud rattaché (ou `null`) et nœud le plus proche. */
interface PointSaisiResolu {
  readonly id: string | null;
  readonly horsReferentiel: boolean;
  /** Nœud le plus proche, sans limite de distance (cible d'un parcours proche). */
  readonly idPlusProche: string | null;
}

/**
 * Résout un point saisi : identifiant déjà fourni, point déjà rattaché, ou
 * coordonnées brutes à rattacher dans la limite de distance paramétrée.
 *
 * @param graphe - Graphe des sentiers.
 * @param id - Identifiant de nœud éventuel.
 * @param point - Point rattaché ou coordonnées brutes.
 * @param distanceMaximaleM - Distance maximale de rattachement.
 * @returns Point résolu.
 */
function resoudrePointSaisi(
  graphe: Readonly<GrapheSentiers>,
  id: string | undefined,
  point: unknown,
  distanceMaximaleM: number | undefined,
): PointSaisiResolu {
  const p = point as (Partial<PointRattache> & Partial<Point3d>) | undefined;
  const estBrut =
    p !== undefined &&
    typeof p.lon === "number" &&
    typeof p.lat === "number" &&
    p.horsReferentiel === undefined;
  if (id === undefined && estBrut) {
    const coord = p as Point3d;
    const rattache = rattacherPoint({
      graphe,
      point: coord,
      distanceMaximaleM: distanceMaximaleM ?? Number.POSITIVE_INFINITY,
    });
    const proche = rattacherPoint({
      graphe,
      point: coord,
      distanceMaximaleM: Number.POSITIVE_INFINITY,
    });
    return {
      id: rattache.noeudId,
      horsReferentiel: rattache.horsReferentiel,
      idPlusProche: proche.noeudId,
    };
  }
  const idEffectif = id ?? p?.noeudId ?? null;
  const hors =
    p?.horsReferentiel === true ||
    idEffectif === null ||
    !graphe.noeuds.has(idEffectif);
  return { id: idEffectif, horsReferentiel: hors, idPlusProche: idEffectif };
}

/**
 * Isole les contraintes bloquantes lorsque le départ et l'arrivée sont dans le graphe.
 *
 * @param entree - Critères de recherche.
 * @param isAllerRetour - Indique si la sortie est en aller-retour.
 * @returns Contraintes et dénivelé minimal nécessaire.
 */
function diagnostiquerContraintesConnectees(
  entree: Readonly<EntreeTrajetChoisi>,
  isAllerRetour: boolean,
): {
  readonly contraintes: readonly ContrainteBloquante[];
  readonly deniveleMinimalNecessaireM: number | null;
} {
  const connexe = rechercherCheminOptimal({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour: isAllerRetour,
    deniveleAccepteM: null,
    difficulteMaximale: null,
    echelleCotation: entree.echelleCotation,
    critere: "distance",
  });
  if (connexe === null) {
    return {
      contraintes: [CONTRAINTE_POINTS_NON_RELIES],
      deniveleMinimalNecessaireM: null,
    };
  }
  const base = {
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour: isAllerRetour,
    echelleCotation: entree.echelleCotation,
  };
  // Dénivelé relâché, difficulté saisie conservée.
  const cheminAvecDiff = rechercherCheminOptimal({
    ...base,
    deniveleAccepteM: null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    critere: "denivele",
  });
  // Difficulté relâchée, dénivelé saisi conservé.
  const cheminAvecDeniv = rechercherCheminOptimal({
    ...base,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: null,
    critere: "distance",
  });
  // Seule(s) la ou les contraintes dont le changement suffit sont indiquées ;
  // si aucune ne suffit seule, les deux le sont.
  const deniveleSuffit = cheminAvecDiff !== null;
  const difficulteSuffit = cheminAvecDeniv !== null;
  const contraintes: ContrainteBloquante[] = [];
  if (deniveleSuffit || !difficulteSuffit) {
    contraintes.push(CONTRAINTE_DENIVELE_ACCEPTE);
  }
  if (difficulteSuffit || !deniveleSuffit) {
    contraintes.push(CONTRAINTE_DIFFICULTE_MAXIMALE);
  }
  // P-4 : minimum avec la difficulté saisie s'il existe ; sinon (aucune
  // contrainte ne suffit seule) minimum calculé sans le filtre de difficulté.
  if (deniveleSuffit) {
    return {
      contraintes,
      deniveleMinimalNecessaireM: cheminAvecDiff.costDPlusM,
    };
  }
  if (difficulteSuffit) {
    return { contraintes, deniveleMinimalNecessaireM: null };
  }
  const cheminSansFiltre = rechercherCheminOptimal({
    ...base,
    deniveleAccepteM: null,
    difficulteMaximale: null,
    critere: "denivele",
  });
  return {
    contraintes,
    deniveleMinimalNecessaireM: cheminSansFiltre?.costDPlusM ?? null,
  };
}

/**
 * Résultat lorsqu'un point saisi est hors référentiel (`P-5`) : sans départ
 * utilisable, aucun parcours proche ; arrivée seule hors référentiel →
 * parcours proche vers le nœud le plus proche de l'arrivée.
 *
 * @param entree - Critères de recherche.
 * @param dep - Départ résolu.
 * @param arr - Arrivée résolue.
 * @returns Diagnostic figé.
 */
function resultatHorsReferentiel(
  entree: Readonly<EntreeTrajetChoisi>,
  dep: PointSaisiResolu,
  arr: PointSaisiResolu,
): ResultatContraintesBloquantes {
  const contraintes: ContrainteBloquante[] = [];
  if (dep.horsReferentiel) contraintes.push(CONTRAINTE_DEPART_HORS_REFERENTIEL);
  if (arr.horsReferentiel)
    contraintes.push(CONTRAINTE_ARRIVEE_HORS_REFERENTIEL);
  const cible = arr.idPlusProche;
  const parcoursProche =
    dep.horsReferentiel || dep.id === null || cible === null
      ? null
      : rechercherParcoursProche({
          graphe: entree.graphe,
          departId: dep.id,
          arriveeId: cible,
          allerRetour: estSortieAllerRetour(
            entree.typeSortie,
            entree.allerRetour,
          ),
          deniveleAccepteM: entree.deniveleAccepteM ?? null,
          difficulteMaximale: entree.difficulteMaximale ?? null,
          echelleCotation: entree.echelleCotation,
          idsPanelPilote: entree.idsPanelPilote,
        });
  return Object.freeze({
    contraintes: Object.freeze(contraintes),
    deniveleMinimalNecessaireM: null,
    parcoursProche,
    aucunParcoursProche: parcoursProche === null,
    trajetChoisi: null,
  });
}

/**
 * Diagnostique les contraintes bloquantes d'une recherche départ → arrivée
 * lorsqu'aucun itinéraire valide n'a pu être construit (`SPEC-TRAIL-03`).
 *
 * @param entree - Graphe, points et critères de recherche.
 * @returns Liste des contraintes bloquantes, dénivelé minimal nécessaire et parcours proche.
 */
export function identifierContraintesBloquantes(
  entree: Readonly<EntreeTrajetChoisi>,
): ResultatContraintesBloquantes {
  const dmax = (entree as { distanceMaximaleRattachementM?: number })
    .distanceMaximaleRattachementM;
  const dep = resoudrePointSaisi(
    entree.graphe,
    entree.departId,
    entree.depart,
    dmax,
  );
  const arr = resoudrePointSaisi(
    entree.graphe,
    entree.arriveeId,
    entree.arrivee,
    dmax,
  );
  if (dep.horsReferentiel || arr.horsReferentiel) {
    return resultatHorsReferentiel(entree, dep, arr);
  }
  if (entree.departId === undefined || entree.arriveeId === undefined) {
    return identifierContraintesBloquantes({
      ...entree,
      departId: dep.id as string,
      arriveeId: arr.id as string,
      depart: undefined,
      arrivee: undefined,
    });
  }

  const trajetValide = construireTrajetChoisi(entree);
  if (trajetValide !== null) {
    return Object.freeze({
      contraintes: Object.freeze([]),
      deniveleMinimalNecessaireM: null,
      parcoursProche: null,
      aucunParcoursProche: false,
      trajetChoisi: trajetValide,
    });
  }

  const allerRetour = estSortieAllerRetour(
    entree.typeSortie,
    entree.allerRetour,
  );
  const diag = diagnostiquerContraintesConnectees(entree, allerRetour);
  const parcoursProche = rechercherParcoursProche({
    graphe: entree.graphe,
    departId: entree.departId,
    arriveeId: entree.arriveeId,
    allerRetour,
    deniveleAccepteM: entree.deniveleAccepteM ?? null,
    difficulteMaximale: entree.difficulteMaximale ?? null,
    echelleCotation: entree.echelleCotation,
    idsPanelPilote: entree.idsPanelPilote,
  });

  return Object.freeze({
    contraintes: Object.freeze(diag.contraintes),
    deniveleMinimalNecessaireM: diag.deniveleMinimalNecessaireM,
    parcoursProche,
    aucunParcoursProche: parcoursProche === null,
    trajetChoisi: null,
  });
}
