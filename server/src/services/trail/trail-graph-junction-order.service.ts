/**
 * @pendingAudit Sous-module extrait de `trail-graph-adapter.service` pour
 * respecter `SPEC-ARCH-07` : ordre des jonctions d'un sentier le long de son
 * tracé, du nœud de départ au nœud d'arrivée (`SPEC-REF-01`, `ADR-002`).
 *
 * @packageDocumentation
 */
import { distanceGeodesique } from "@meteosport/shared/utils/geo-distance.utils.js";

import type { Point3d } from "../../domain/trail/index.js";
import type { JonctionStockee } from "../../types/referential-repository.types.js";

/**
 * Indice du sommet du tracé le plus proche d'une jonction.
 *
 * @param geometrie - Tracé du sentier.
 * @param jonction - Jonction stockée.
 * @returns L'indice du sommet le plus proche.
 */
function indiceSurTrace(
  geometrie: readonly Point3d[],
  jonction: JonctionStockee,
): number {
  const [lon, lat] = jonction.position.coordinates;
  let meilleur = 0;
  let meilleureDist = Number.POSITIVE_INFINITY;
  geometrie.forEach((p, i) => {
    const d = distanceGeodesique({ lat: p.lat, lon: p.lon }, { lat, lon });
    if (d < meilleureDist) {
      meilleureDist = d;
      meilleur = i;
    }
  });
  return meilleur;
}

/**
 * Ordonne les jonctions déclarées d'un sentier le long de son tracé : le
 * départ et l'arrivée résolus encadrent les jonctions intermédiaires. Les
 * identifiants stockés ne suivent pas le tracé (tri par identifiant) et
 * n'incluent pas les extrémités synthétiques : sans cet ordre, un sentier à
 * une seule jonction donnerait une arête bouclée sur elle-même.
 *
 * @param entree - Jonctions déclarées, extrémités résolues et tracé.
 * @returns La suite ordonnée départ → intermédiaires → arrivée.
 */
export function ordonnerJonctionsSurTrace(
  entree: Readonly<{
    jonctionIds: readonly string[];
    departId: string;
    arriveeId: string;
    geometrie: readonly Point3d[];
    jonctionsParId: ReadonlyMap<string, JonctionStockee>;
  }>,
): readonly string[] {
  const intermediaires = entree.jonctionIds
    .filter((id) => id !== entree.departId && id !== entree.arriveeId)
    .flatMap((id) => {
      const j = entree.jonctionsParId.get(id);
      return j ? [{ id, indice: indiceSurTrace(entree.geometrie, j) }] : [];
    })
    .sort((a, b) => a.indice - b.indice || a.id.localeCompare(b.id))
    .map((j) => j.id);
  return Object.freeze([entree.departId, ...intermediaires, entree.arriveeId]);
}
