/**
 * [SRV-DOM-040] Construction du graphe des sentiers du référentiel à partir
 * des sentiers et des jonctions déclarées (`SPEC-REF-01`, `SPEC-TRAIL-02`,
 * `ADR-007`). Deux sentiers qui se croisent sans jonction déclarée commune
 * ne communiquent pas.
 *
 * @packageDocumentation
 */
import { comparerChaines } from "../../utils/stable-order.utils.js";
import { decouperSentierEnAretes } from "./graph-builder-segments.helper.js";
import type {
  AreteGraphe,
  EntreeConstructionGraphe,
  GrapheSentiers,
  JonctionReferentiel,
  NoeudGraphe,
  Point3d,
  SentierReferentiel,
  TraverseeArete,
} from "./trail-graph.types.js";

/** Variante d'entrée « nœuds » (référentiel importé : coordonnées GeoJSON). */
interface SentierFormeNoeuds {
  readonly noeudDepartId?: string;
  readonly noeudArriveeId?: string;
}

/** Variante d'entrée de jonction rattachée à un nœud avec position. */
interface JonctionFormeNoeud {
  readonly id: string;
  readonly noeudId?: string;
  readonly position?: {
    readonly longitude: number;
    readonly latitude: number;
    readonly altitude: number;
  };
}

/**
 * Convertit une coordonnée `[lon, lat, alt]` en `Point3d` (sinon inchangée).
 *
 * @param point - Point ou tuple GeoJSON.
 * @returns Point 3D.
 */
function normaliserPoint(point: unknown): Point3d {
  if (Array.isArray(point)) {
    const [lon, lat, alt] = point as readonly number[];
    return Object.freeze({
      lon: lon as number,
      lat: lat as number,
      alt: alt as number,
    });
  }
  return point as Point3d;
}

/**
 * Ramène les variantes d'entrée (nœuds, tuples GeoJSON, jonctions à position)
 * à la forme canonique `SentierReferentiel` / `JonctionReferentiel`.
 *
 * @param entree - Entrée brute.
 * @returns Entrée canonique.
 */
function normaliserEntree(
  entree: Readonly<EntreeConstructionGraphe>,
): EntreeConstructionGraphe {
  const sentiers = (entree.sentiers ?? []).map((s) => {
    const n = s as SentierReferentiel & SentierFormeNoeuds;
    return Object.freeze({
      ...n,
      jonctionDepartId: n.jonctionDepartId ?? (n.noeudDepartId as string),
      jonctionArriveeId: n.jonctionArriveeId ?? (n.noeudArriveeId as string),
      geometrie: Object.freeze((n.geometrie ?? []).map(normaliserPoint)),
    });
  });
  const jonctions = (entree.jonctions ?? []).map((j) => {
    const n = j as JonctionReferentiel & JonctionFormeNoeud;
    if (n.position === undefined) {
      return j;
    }
    return Object.freeze({
      id: n.noeudId ?? n.id,
      lon: n.position.longitude,
      lat: n.position.latitude,
      alt: n.position.altitude,
    });
  });
  // Ordre canonique par identifiant : le graphe ne dépend pas de l'ordre reçu.
  const parId = (
    a: { readonly id?: string },
    b: { readonly id?: string },
  ): number => comparerChaines(a.id ?? "", b.id ?? "");
  return {
    sentiers: [...sentiers].sort(parId),
    jonctions: [...jonctions].sort(parId),
  };
}

/**
 * Ajoute un nœud d'extrémité s'il ne figure pas déjà dans la carte.
 *
 * @param noeuds - Carte mutable locale de construction.
 * @param id - Identifiant du nœud.
 * @param point - Coordonnée associée.
 */
function ajouterExtremiteSiAbsente(
  noeuds: Map<string, NoeudGraphe>,
  id: string,
  point: Point3d | undefined,
): void {
  if (noeuds.has(id) || point === undefined) {
    return;
  }
  noeuds.set(
    id,
    Object.freeze({ id, lon: point.lon, lat: point.lat, alt: point.alt }),
  );
}

/**
 * Indexe les jonctions déclarées et complète avec les extrémités des sentiers.
 *
 * @param entree - Sentiers et jonctions du référentiel.
 * @returns Cartes des nœuds et des jonctions.
 */
function indexerNoeuds(entree: Readonly<EntreeConstructionGraphe>): {
  readonly noeuds: Map<string, NoeudGraphe>;
  readonly jonctions: Map<string, JonctionReferentiel>;
} {
  const noeuds = new Map<string, NoeudGraphe>();
  const jonctions = new Map<string, JonctionReferentiel>();
  for (const j of entree.jonctions) {
    const figee = Object.freeze({ ...j });
    jonctions.set(j.id, figee);
    noeuds.set(j.id, figee);
  }
  for (const s of entree.sentiers) {
    ajouterExtremiteSiAbsente(noeuds, s.jonctionDepartId, s.geometrie[0]);
    ajouterExtremiteSiAbsente(
      noeuds,
      s.jonctionArriveeId,
      s.geometrie[s.geometrie.length - 1],
    );
  }
  return { noeuds, jonctions };
}

/**
 * Enregistre une traversée orientée dans la carte d'adjacence.
 *
 * @param adjacence - Carte mutable locale d'adjacence.
 * @param traversee - Traversée à ajouter.
 */
function ajouterTraversee(
  adjacence: Map<string, TraverseeArete[]>,
  traversee: TraverseeArete,
): void {
  const existantes = adjacence.get(traversee.deNoeudId);
  if (existantes !== undefined) {
    existantes.push(traversee);
    return;
  }
  adjacence.set(traversee.deNoeudId, [traversee]);
}

/**
 * Construit le graphe en mémoire des sentiers à partir du référentiel
 * (`ADR-007`, `REQ-107`).
 *
 * @param entree - Sentiers et jonctions déclarées du référentiel.
 * @returns Graphe immuable prêt pour le routage.
 */
export function construireGraphe(
  entreeBrute: Readonly<EntreeConstructionGraphe>,
): GrapheSentiers {
  const entree = normaliserEntree(entreeBrute);
  const { noeuds, jonctions } = indexerNoeuds(entree);
  const aretes: AreteGraphe[] = [];
  const adjacenceMutable = new Map<string, TraverseeArete[]>();
  const sentiersMap = new Map<string, SentierReferentiel>();

  for (const sentier of entree.sentiers) {
    sentiersMap.set(sentier.id, sentier);
    for (const arete of decouperSentierEnAretes(sentier, noeuds)) {
      aretes.push(arete);
      ajouterTraversee(
        adjacenceMutable,
        Object.freeze({
          arete,
          deNoeudId: arete.deNoeudId,
          versNoeudId: arete.versNoeudId,
          sensInverse: false,
          longueurM: arete.longueurM,
          denivelePositifM: arete.denivelePositifM,
          deniveleNegatifM: arete.deniveleNegatifM,
          geometrie: arete.geometrie,
        }),
      );
      ajouterTraversee(
        adjacenceMutable,
        Object.freeze({
          arete,
          deNoeudId: arete.versNoeudId,
          versNoeudId: arete.deNoeudId,
          sensInverse: true,
          longueurM: arete.longueurM,
          denivelePositifM: arete.deniveleNegatifM,
          deniveleNegatifM: arete.denivelePositifM,
          geometrie: Object.freeze([...arete.geometrie].reverse()),
        }),
      );
    }
  }

  const adjacence = new Map<string, readonly TraverseeArete[]>();
  for (const [noeudId, liste] of adjacenceMutable.entries()) {
    liste.sort((a, b) => a.arete.id.localeCompare(b.arete.id));
    adjacence.set(noeudId, Object.freeze(liste));
  }

  return Object.freeze({
    noeuds,
    aretes: Object.freeze(aretes),
    adjacence,
    sentiers: sentiersMap,
    jonctions,
  });
}
