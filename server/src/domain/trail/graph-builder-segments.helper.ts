/**
 * Découpage des sentiers en arêtes selon leurs portions ou jonctions
 * déclarées (`SPEC-REF-01`, `ADR-007`).
 *
 * @pendingAudit Sous-module interne extrait pour maintenir `graph-builder.engine.ts`
 *   sous le plafond de 300 lignes (`SPEC-ARCH-07`, `SPEC-ARCH-10`).
 * @packageDocumentation
 */
import { calculerDeniveles, calculerLongueur3d } from "../geo/index.js";

import type {
  AreteGraphe,
  NoeudGraphe,
  Point3d,
  PortionSentierReferentiel,
  SentierReferentiel,
} from "./trail-graph.types.js";
import { pointVersAltitude } from "./trail-path.helper.js";

/**
 * Trouve l'indice du sommet le plus proche d'un nœud sur une géométrie.
 *
 * @param geometrie - Sommets du sentier.
 * @param noeud - Nœud recherché.
 * @param indiceMin - Borne inférieure d'indice.
 * @returns Indice du sommet le plus proche.
 */
function trouverIndiceSommetProche(
  geometrie: readonly Point3d[],
  noeud: Readonly<NoeudGraphe>,
  indiceMin: number,
): number {
  let meilleurIdx = indiceMin;
  let meilleureDist = Number.POSITIVE_INFINITY;
  for (let i = indiceMin; i < geometrie.length; i += 1) {
    const pt = geometrie[i];
    if (!pt) {
      continue;
    }
    const dLon = pt.lon - noeud.lon;
    const dLat = pt.lat - noeud.lat;
    const dist = dLon * dLon + dLat * dLat;
    if (dist < meilleureDist) {
      meilleureDist = dist;
      meilleurIdx = i;
    }
  }
  return meilleurIdx;
}

/**
 * Calcule longueur et dénivelés d'une géométrie via `geo/`.
 *
 * @param geometrie - Sommets de la portion.
 * @returns Mesures 3D calculées.
 */
function mesurerGeometrie(geometrie: readonly Point3d[]): {
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
} {
  if (geometrie.length < 2) {
    return { longueurM: 0, denivelePositifM: 0, deniveleNegatifM: 0 };
  }
  const ptsAlt = geometrie.map(pointVersAltitude);
  const longueurM = calculerLongueur3d(ptsAlt);
  const deniv = calculerDeniveles(ptsAlt);
  return {
    longueurM,
    denivelePositifM: deniv.denivelePositifM,
    deniveleNegatifM: deniv.deniveleNegatifM,
  };
}

/**
 * Crée une arête canonique figée à partir d'une portion.
 *
 * @param params - Sentier parent, index et mesures de la portion.
 * @returns Arête figée.
 */
function creerArete(params: {
  readonly sentier: Readonly<SentierReferentiel>;
  readonly index: number;
  readonly deNoeudId: string;
  readonly versNoeudId: string;
  readonly longueurM: number;
  readonly denivelePositifM: number;
  readonly deniveleNegatifM: number;
  readonly geometrie: readonly Point3d[];
}): AreteGraphe {
  const { sentier } = params;
  return Object.freeze({
    id: `${sentier.id}#${params.index}`,
    sentierId: sentier.id,
    nomSentier: sentier.nom ?? sentier.id,
    deNoeudId: params.deNoeudId,
    versNoeudId: params.versNoeudId,
    longueurM: params.longueurM,
    denivelePositifM: params.denivelePositifM,
    deniveleNegatifM: params.deniveleNegatifM,
    cotation: sentier.cotation ?? null,
    dansPanelPilote: sentier.dansPanelPilote === true,
    geometrie: Object.freeze(
      params.geometrie.map((p) => Object.freeze({ ...p })),
    ),
  });
}

/**
 * Convertit les portions explicites d'un sentier en arêtes.
 *
 * @param sentier - Sentier source.
 * @param portions - Portions déclarées.
 * @returns Arêtes du sentier.
 */
function aretesDepuisPortions(
  sentier: Readonly<SentierReferentiel>,
  portions: readonly PortionSentierReferentiel[],
): readonly AreteGraphe[] {
  const unique = portions.length === 1;
  const mesuresPortions = portions.map((p) => mesurerGeometrie(p.geometrie));
  const longueurs = portions.map(
    (p, i) =>
      p.longueurM ??
      (unique && sentier.longueurM !== undefined
        ? sentier.longueurM
        : (mesuresPortions[i]?.longueurM ?? 0)),
  );
  const longueurTotale = longueurs.reduce((a, b) => a + b, 0);
  /**
   * Dénivelé d'une portion : valeur de la portion, sinon total déclaré du
   * sentier réparti au prorata des longueurs, sinon mesure de la géométrie.
   */
  const repartir = (
    valeurPortion: number | undefined,
    totalSentier: number | undefined,
    index: number,
    mesure: number,
  ): number => {
    if (valeurPortion !== undefined) return valeurPortion;
    if (totalSentier === undefined) return mesure;
    if (unique) return totalSentier;
    if (longueurTotale <= 0) return totalSentier / portions.length;
    return (totalSentier * (longueurs[index] ?? 0)) / longueurTotale;
  };
  return portions.map((portion, index) => {
    const mesures = mesuresPortions[index] ?? {
      longueurM: 0,
      denivelePositifM: 0,
      deniveleNegatifM: 0,
    };
    return creerArete({
      sentier,
      index,
      deNoeudId: portion.de,
      versNoeudId: portion.vers,
      longueurM: longueurs[index] ?? mesures.longueurM,
      denivelePositifM: repartir(
        portion.denivelePositifM,
        sentier.denivelePositifM,
        index,
        mesures.denivelePositifM,
      ),
      deniveleNegatifM: repartir(
        portion.deniveleNegatifM,
        sentier.deniveleNegatifM,
        index,
        mesures.deniveleNegatifM,
      ),
      geometrie: portion.geometrie,
    });
  });
}

/**
 * Découpe la géométrie d'un sentier aux jonctions intermédiaires déclarées.
 *
 * @param sentier - Sentier source.
 * @param jonctions - Suite ordonnée des jonctions déclarées.
 * @param noeuds - Nœuds du graphe.
 * @returns Liste des arêtes consécutives.
 */
function decouperParJonctionsIntermediaires(
  sentier: Readonly<SentierReferentiel>,
  jonctions: readonly string[],
  noeuds: ReadonlyMap<string, NoeudGraphe>,
): readonly AreteGraphe[] {
  const aretes: AreteGraphe[] = [];
  let idxPrecedent = 0;
  for (let i = 0; i < jonctions.length - 1; i += 1) {
    const deId = jonctions[i] ?? sentier.jonctionDepartId;
    const versId = jonctions[i + 1] ?? sentier.jonctionArriveeId;
    const estDernier = i === jonctions.length - 2;
    const noeudVers = noeuds.get(versId);
    const idxSuivant =
      estDernier || noeudVers === undefined
        ? sentier.geometrie.length - 1
        : Math.max(
            idxPrecedent,
            trouverIndiceSommetProche(
              sentier.geometrie,
              noeudVers,
              idxPrecedent,
            ),
          );
    const sousGeo = sentier.geometrie.slice(idxPrecedent, idxSuivant + 1);
    const mesures = mesurerGeometrie(sousGeo);
    aretes.push(
      creerArete({
        sentier,
        index: i,
        deNoeudId: deId,
        versNoeudId: versId,
        longueurM: mesures.longueurM,
        denivelePositifM: mesures.denivelePositifM,
        deniveleNegatifM: mesures.deniveleNegatifM,
        geometrie: sousGeo,
      }),
    );
    idxPrecedent = idxSuivant;
  }
  return aretes;
}

/**
 * Découpe un sentier en arêtes selon ses portions ou jonctions déclarées.
 *
 * @param sentier - Sentier source.
 * @param noeuds - Nœuds connus du graphe.
 * @returns Arêtes du sentier.
 */
export function decouperSentierEnAretes(
  sentier: Readonly<SentierReferentiel>,
  noeuds: ReadonlyMap<string, NoeudGraphe>,
): readonly AreteGraphe[] {
  if (sentier.portions !== undefined && sentier.portions.length > 0) {
    return aretesDepuisPortions(sentier, sentier.portions);
  }
  const jonctions = sentier.jonctionsDeclarees ?? [
    sentier.jonctionDepartId,
    sentier.jonctionArriveeId,
  ];
  if (jonctions.length <= 2) {
    const mesures = mesurerGeometrie(sentier.geometrie);
    return [
      creerArete({
        sentier,
        index: 0,
        deNoeudId: jonctions[0] ?? sentier.jonctionDepartId,
        versNoeudId:
          jonctions[jonctions.length - 1] ?? sentier.jonctionArriveeId,
        longueurM: sentier.longueurM ?? mesures.longueurM,
        denivelePositifM: sentier.denivelePositifM ?? mesures.denivelePositifM,
        deniveleNegatifM: sentier.deniveleNegatifM ?? mesures.deniveleNegatifM,
        geometrie: sentier.geometrie,
      }),
    ];
  }
  return decouperParJonctionsIntermediaires(sentier, jonctions, noeuds);
}
