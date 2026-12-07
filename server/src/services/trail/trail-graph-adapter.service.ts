/**
 * @pendingAudit Sous-module extrait des services trail (`SRV-SVC-027..029`)
 * pour respecter `SPEC-ARCH-07` et éviter la duplication : adaptation des
 * référentiels stockés vers `GrapheSentiers` et rattachement des points saisis.
 *
 * @packageDocumentation
 */
import type { PointRecherche } from "@meteosport/shared/types/trail-search.types.js";
import { distanceGeodesique } from "@meteosport/shared/utils/geo-distance.utils.js";

import {
  construireGraphe,
  rattacherPoint,
  type GrapheSentiers,
  type JonctionReferentiel,
  type Point3d,
  type PointRattache,
  type SentierReferentiel,
} from "../../domain/trail/index.js";
import type {
  DepotReferentiel,
  JonctionStockee,
  ParcoursPiloteStocke,
  SentierStocke,
} from "../../types/referential-repository.types.js";

import { ordonnerJonctionsSurTrace } from "./trail-graph-junction-order.service.js";

/** Distance maximale par défaut (m) pour rattacher un point saisi au graphe. */
export const DISTANCE_RATTACHEMENT_DEFAUT_M = 2000;

/** Données référentielles chargées pour une opération trail. */
export interface ReferentielTrailCharge {
  readonly sentiers: readonly SentierStocke[];
  readonly sentiersParId: ReadonlyMap<string, SentierStocke>;
  readonly jonctions: readonly JonctionStockee[];
  readonly parcoursPilotes: readonly ParcoursPiloteStocke[];
  readonly graphe: GrapheSentiers;
}

/** Résultat de résolution d'un point de recherche sur le graphe. */
export interface PointResoluGraphe {
  readonly horsReferentiel: boolean;
  readonly noeudId: string | null;
  readonly sentierId: string | null;
  readonly rattache: PointRattache | null;
  readonly coordonnees: Point3d | null;
}

function convertirGeometrie(sentier: SentierStocke): readonly Point3d[] {
  const coords = sentier.trace.coordinates as readonly (readonly [
    number,
    number,
    number,
  ])[];
  return coords.map(([lon, lat, alt]) => ({
    lon,
    lat,
    alt,
  }));
}

function distanceEntrePoints(a: Point3d, b: Point3d): number {
  return distanceGeodesique(
    { lat: a.lat, lon: a.lon },
    { lat: b.lat, lon: b.lon },
  );
}

function choisirJonctionPlusProche(
  cible: Point3d,
  candidats: readonly string[],
  jonctionsParId: ReadonlyMap<string, JonctionStockee>,
): string | null {
  let meilleurId: string | null = null;
  let meilleureDist = Number.POSITIVE_INFINITY;
  for (const id of candidats) {
    const j = jonctionsParId.get(id);
    if (!j) {
      continue;
    }
    const [lon, lat, alt] = j.position.coordinates;
    const d = distanceEntrePoints(cible, { lon, lat, alt });
    if (d < meilleureDist) {
      meilleureDist = d;
      meilleurId = id;
    }
  }
  return meilleurId;
}

function resoudreExtremitesSentier(
  sentier: SentierStocke,
  geometrie: readonly Point3d[],
  jonctionsParId: ReadonlyMap<string, JonctionStockee>,
  jonctionsSynthetiques: Map<string, JonctionReferentiel>,
): { readonly departId: string; readonly arriveeId: string } {
  const premier = geometrie[0] ?? { lon: 0, lat: 0, alt: 0 };
  const dernier = geometrie[geometrie.length - 1] ?? premier;
  const ids = sentier.jonctionIds;

  let departId: string | null = null;
  let arriveeId: string | null = null;

  if (ids.length >= 2) {
    departId = choisirJonctionPlusProche(premier, ids, jonctionsParId);
    const restants = ids.filter((id) => id !== departId);
    arriveeId = choisirJonctionPlusProche(dernier, restants, jonctionsParId);
  } else if (ids.length === 1 && ids[0] !== undefined) {
    const unique = jonctionsParId.get(ids[0]);
    if (unique) {
      const [lon, lat, alt] = unique.position.coordinates;
      const p = { lon, lat, alt };
      if (distanceEntrePoints(premier, p) <= distanceEntrePoints(dernier, p)) {
        departId = ids[0];
      } else {
        arriveeId = ids[0];
      }
    }
  }

  if (departId === null) {
    departId = `${sentier.id}:depart`;
    jonctionsSynthetiques.set(departId, { id: departId, ...premier });
  }
  if (arriveeId === null) {
    arriveeId = `${sentier.id}:arrivee`;
    jonctionsSynthetiques.set(arriveeId, { id: arriveeId, ...dernier });
  }
  return { departId, arriveeId };
}

/**
 * Charge le référentiel depuis le dépôt et construit `GrapheSentiers`.
 *
 * @param depotReferentiel - Dépôt de lecture des référentiels.
 * @returns Les entités chargées et le graphe construit.
 */
export async function chargerGrapheTrail(
  depotReferentiel: Pick<
    DepotReferentiel,
    "listerSentiers" | "listerJonctions" | "listerParcoursPilotes"
  >,
): Promise<ReferentielTrailCharge> {
  const [sentiers, jonctions, parcoursPilotes] = await Promise.all([
    depotReferentiel.listerSentiers(),
    depotReferentiel.listerJonctions(),
    depotReferentiel.listerParcoursPilotes(),
  ]);

  const jonctionsParId = new Map(jonctions.map((j) => [j.id, j]));
  const jonctionsSynthetiques = new Map<string, JonctionReferentiel>();
  const sentiersParId = new Map<string, SentierStocke>();

  const sentiersRef: SentierReferentiel[] = sentiers.map((s) => {
    sentiersParId.set(s.id, s);
    const geometrie = convertirGeometrie(s);
    const { departId, arriveeId } = resoudreExtremitesSentier(
      s,
      geometrie,
      jonctionsParId,
      jonctionsSynthetiques,
    );
    return {
      id: s.id,
      nom: s.nom,
      jonctionDepartId: departId,
      jonctionArriveeId: arriveeId,
      longueurM: s.longueurMetres,
      denivelePositifM: s.denivelePositifM,
      deniveleNegatifM: s.deniveleNegatifM,
      cotation: s.cotationOfficielle,
      dansPanelPilote: s.estPanelPilote,
      geometrie,
      jonctionsDeclarees: ordonnerJonctionsSurTrace({
        jonctionIds: s.jonctionIds,
        departId,
        arriveeId,
        geometrie,
        jonctionsParId,
      }),
    };
  });

  const jonctionsRef: JonctionReferentiel[] = [
    ...jonctions.map((j) => ({
      id: j.id,
      lon: j.position.coordinates[0],
      lat: j.position.coordinates[1],
      alt: j.position.coordinates[2],
    })),
    ...jonctionsSynthetiques.values(),
  ];

  const graphe = construireGraphe({
    sentiers: sentiersRef,
    jonctions: jonctionsRef,
  });

  return Object.freeze({
    sentiers,
    sentiersParId,
    jonctions,
    parcoursPilotes,
    graphe,
  });
}

/**
 * Résout un point de recherche (référentiel ou saisi) sur le graphe.
 *
 * @param graphe - Graphe des sentiers.
 * @param point - Point saisi ou identifiant référentiel.
 * @param distanceMaxM - Distance maximale de rattachement en mètres.
 * @returns Résultat de résolution et nœud de graphe associé.
 */
export function resoudrePointSurGraphe(
  graphe: GrapheSentiers,
  point: PointRecherche,
  distanceMaxM: number = DISTANCE_RATTACHEMENT_DEFAUT_M,
): PointResoluGraphe {
  if (point.type === "reference") {
    const noeud = graphe.noeuds.get(point.id);
    if (noeud) {
      return {
        horsReferentiel: false,
        noeudId: noeud.id,
        sentierId: null,
        rattache: {
          horsReferentiel: false,
          contrainte: null,
          jonctionId: noeud.id,
          noeudId: noeud.id,
          sentierId: null,
          distanceM: 0,
          pointProjete: { lon: noeud.lon, lat: noeud.lat, alt: noeud.alt },
        },
        coordonnees: { lon: noeud.lon, lat: noeud.lat, alt: noeud.alt },
      };
    }
    const sentier = graphe.sentiers.get(point.id);
    if (sentier) {
      const n = graphe.noeuds.get(sentier.jonctionDepartId);
      const coord = n
        ? { lon: n.lon, lat: n.lat, alt: n.alt }
        : (sentier.geometrie[0] ?? null);
      return {
        horsReferentiel: false,
        noeudId: sentier.jonctionDepartId,
        sentierId: sentier.id,
        rattache: {
          horsReferentiel: false,
          contrainte: null,
          jonctionId: sentier.jonctionDepartId,
          noeudId: sentier.jonctionDepartId,
          sentierId: sentier.id,
          distanceM: 0,
          pointProjete: coord,
        },
        coordonnees: coord,
      };
    }
    return {
      horsReferentiel: true,
      noeudId: null,
      sentierId: null,
      rattache: null,
      coordonnees: null,
    };
  }

  const rattache = rattacherPoint({
    graphe,
    point: { lon: point.position.lon, lat: point.position.lat, alt: 0 },
    distanceMaximaleM: distanceMaxM,
  });

  if (rattache.horsReferentiel || rattache.noeudId === null) {
    return {
      horsReferentiel: true,
      noeudId: null,
      sentierId: null,
      rattache,
      coordonnees: { lon: point.position.lon, lat: point.position.lat, alt: 0 },
    };
  }

  return {
    horsReferentiel: false,
    noeudId: rattache.noeudId,
    sentierId: rattache.sentierId,
    rattache,
    coordonnees: rattache.pointProjete ?? {
      lon: point.position.lon,
      lat: point.position.lat,
      alt: 0,
    },
  };
}
