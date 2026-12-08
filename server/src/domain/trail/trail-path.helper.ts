/**
 * Utilitaires partagés de construction de passages, de géométrie et de
 * comparaison de cotations pour les moteurs de routage trail.
 *
 * @pendingAudit Sous-module interne extrait pour éviter la duplication entre
 *   `constrained-path`, `blocking-constraints`, `route-suggestion` et
 *   `route-adjustment` (`SPEC-ARCH-07`, `SPEC-ARCH-10`).
 * @packageDocumentation
 */
import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  type TypeSortie,
  type TypeTrajet,
} from "@meteosport/shared/constants/trail.constants.js";

import type { PointAltitude } from "../geo/index.js";

import type {
  PassageTrajet,
  Point3d,
  TrajetChoisi,
  TraverseeArete,
} from "./trail-graph.types.js";

/** Échelle de cotation par défaut utilisée si aucune n'est injectée. */
export const ECHELLE_COTATION_DEFAUT: readonly string[] = Object.freeze([
  "tres_facile",
  "facile",
  "moyen",
  "difficile",
  "tres_difficile",
  "expert",
]);

/**
 * Convertit un `Point3d` trail en `PointAltitude` pour le module `geo/`.
 *
 * @param pt - Point 3D trail.
 * @returns Point compatible `geo/`.
 */
export function pointVersAltitude(pt: Readonly<Point3d>): PointAltitude {
  // Tolère aussi une coordonnée GeoJSON `[lon, lat, alt]` (référentiel importé).
  if (Array.isArray(pt)) {
    const [lon, lat, alt] = pt as unknown as readonly number[];
    return { lat: lat as number, lon: lon as number, altitude: alt as number };
  }
  return { lat: pt.lat, lon: pt.lon, altitude: pt.alt };
}

/**
 * Convertit un `PointAltitude` du module `geo/` en `Point3d` trail.
 *
 * @param pt - Pt.
 * @returns Valeur de type `Point3d`.
 */
export function altitudeVersPoint(pt: Readonly<PointAltitude>): Point3d {
  return Object.freeze({ lon: pt.lon, lat: pt.lat, alt: pt.altitude });
}

function normaliserCotation(valeur: string): string {
  return valeur.trim().toLowerCase();
}

/**
 * Indique si deux points 3D ont exactement les mêmes coordonnées.
 *
 * @param a - A.
 * @param b - B.
 * @returns Valeur de type `boolean`.
 */
export function pointsEgaux3d(
  a: Readonly<Point3d>,
  b: Readonly<Point3d>,
): boolean {
  return a.lon === b.lon && a.lat === b.lat && a.alt === b.alt;
}

/**
 * Détermine si la sortie demandée est un aller-retour.
 *
 * @param typeSortie - Type sortie.
 * @param isAllerRetour - Aller retour.
 * @returns Valeur de type `boolean`.
 */
export function estSortieAllerRetour(
  typeSortie?: TypeSortie,
  isAllerRetour?: boolean,
): boolean {
  return isAllerRetour === true || typeSortie === TYPE_SORTIE_ALLER_RETOUR;
}

/**
 * Vérifie si la cotation d'un sentier respecte la difficulté maximale saisie.
 *
 * @param cotation - Cotation du sentier (`null` si non renseignée).
 * @param difficulteMaximale - Plafond saisi (`null` ou absent si sans filtre).
 * @param echelle - Échelle ordonnée croissante de cotations.
 * @returns `true` si la cotation respecte le plafond.
 */
export function respecteDifficulte(
  cotation: string | null | undefined,
  difficulteMaximale: string | null | undefined,
  echelle: readonly string[] = ECHELLE_COTATION_DEFAUT,
): boolean {
  if (
    difficulteMaximale === null ||
    difficulteMaximale === undefined ||
    difficulteMaximale.trim() === ""
  ) {
    return true;
  }
  if (cotation === null || cotation === undefined || cotation.trim() === "") {
    return true;
  }
  const normEchelle = echelle.map(normaliserCotation);
  const idxMax = normEchelle.indexOf(normaliserCotation(difficulteMaximale));
  const idxSentier = normEchelle.indexOf(normaliserCotation(cotation));
  if (idxMax === -1 || idxSentier === -1) {
    return (
      normaliserCotation(cotation) === normaliserCotation(difficulteMaximale)
    );
  }
  return idxSentier <= idxMax;
}

/**
 * Concatène des géométries en supprimant les points consécutifs identiques.
 *
 * @param segments - Liste des géométries à concaténer.
 * @returns Liste de points figée sans doublons adjacents.
 */
export function concatenerGeometries(
  segments: readonly (readonly Point3d[])[],
): readonly Point3d[] {
  const points: Point3d[] = [];
  for (const segment of segments) {
    for (const pt of segment) {
      const dernier = points[points.length - 1];
      if (dernier && pointsEgaux3d(dernier, pt)) continue;
      points.push(Object.freeze({ ...pt }));
    }
  }
  return Object.freeze(points);
}

/**
 * Crée un passage unique à partir d'une traversée d'arête.
 *
 * @param traversee - Traversée orientée.
 * @param idsPanel - Ensemble optionnel des sentiers du panel pilote.
 * @returns Passage initial.
 */
function creerPassageInitial(
  traversee: Readonly<TraverseeArete>,
  idsPanel?: ReadonlySet<string>,
): PassageTrajet {
  const { arete } = traversee;
  const dansPanel =
    idsPanel !== undefined
      ? idsPanel.has(arete.sentierId)
      : arete.dansPanelPilote;
  return Object.freeze({
    sentierId: arete.sentierId,
    nomSentier: arete.nomSentier,
    sens: SENS_PASSAGE_ALLER,
    departId: traversee.deNoeudId,
    arriveeId: traversee.versNoeudId,
    longueurM: traversee.longueurM,
    denivelePositifM: traversee.denivelePositifM,
    deniveleNegatifM: traversee.deniveleNegatifM,
    cotation: arete.cotation,
    dansPanelPilote: dansPanel,
    geometrie: Object.freeze(
      traversee.geometrie.map((p) => Object.freeze({ ...p })),
    ),
  });
}

/**
 * Fusionne les traversées consécutives d'un même sentier en un seul passage aller.
 *
 * @param traversees - Liste des traversées d'arêtes dans l'ordre du parcours.
 * @param idsPanel - Identifiants optionnels du panel pilote.
 * @returns Passages aller fusionnés.
 */
export function assemblerPassagesAller(
  traversees: readonly TraverseeArete[],
  idsPanel?: ReadonlySet<string>,
): readonly PassageTrajet[] {
  const passages: PassageTrajet[] = [];
  for (const t of traversees) {
    const precedent = passages[passages.length - 1];
    if (precedent && precedent.sentierId === t.arete.sentierId) {
      passages[passages.length - 1] = Object.freeze({
        ...precedent,
        arriveeId: t.versNoeudId,
        longueurM: precedent.longueurM + t.longueurM,
        denivelePositifM: precedent.denivelePositifM + t.denivelePositifM,
        deniveleNegatifM: precedent.deniveleNegatifM + t.deniveleNegatifM,
        geometrie: concatenerGeometries([precedent.geometrie, t.geometrie]),
      });
      continue;
    }
    passages.push(creerPassageInitial(t, idsPanel));
  }
  return Object.freeze(passages);
}

/**
 * Construit les passages retour en inversant les passages aller (`REQ-002`).
 *
 * @param passagesAller - Passages de l'aller.
 * @returns Passages du retour dans l'ordre inverse.
 */
export function inverserPassagesPourRetour(
  passagesAller: readonly PassageTrajet[],
): readonly PassageTrajet[] {
  const retours: PassageTrajet[] = [];
  for (let i = passagesAller.length - 1; i >= 0; i -= 1) {
    const p = passagesAller[i];
    if (!p) continue;
    retours.push(
      Object.freeze({
        sentierId: p.sentierId,
        nomSentier: p.nomSentier,
        sens: SENS_PASSAGE_RETOUR,
        departId: p.arriveeId,
        arriveeId: p.departId,
        longueurM: p.longueurM,
        denivelePositifM: p.deniveleNegatifM,
        deniveleNegatifM: p.denivelePositifM,
        cotation: p.cotation,
        dansPanelPilote: p.dansPanelPilote,
        geometrie: Object.freeze([...p.geometrie].reverse()),
      }),
    );
  }
  return Object.freeze(retours);
}

/** Paramètres d'assemblage d'un `TrajetChoisi`. */
export interface ParamsAssemblageTrajet {
  readonly departId: string;
  readonly arriveeId: string;
  readonly passagesAller: readonly PassageTrajet[];
  readonly allerRetour: boolean;
  readonly type?: TypeTrajet;
}

/**
 * Retire le bruit flottant d'un cumul (répartitions au prorata des portions).
 *
 * @param valeur - Cumul brut.
 * @returns Cumul arrondi à 1e-6 près.
 */
function sansBruitFlottant(valeur: number): number {
  return Math.round(valeur * 1e6) / 1e6;
}

/**
 * Assemble un `TrajetChoisi` complet et figé à partir de ses passages aller.
 *
 * @param params - Paramètres d'assemblage.
 * @returns Trajet figé.
 */
export function assemblerTrajetDepuisPassages(
  params: Readonly<ParamsAssemblageTrajet>,
): TrajetChoisi {
  const tousPassages = params.allerRetour
    ? Object.freeze([
        ...params.passagesAller,
        ...inverserPassagesPourRetour(params.passagesAller),
      ])
    : params.passagesAller;
  let longueurM = 0;
  let denivelePositifM = 0;
  let deniveleNegatifM = 0;
  let isHorsPanelPilote = false;
  for (const p of tousPassages) {
    longueurM += p.longueurM;
    denivelePositifM += p.denivelePositifM;
    deniveleNegatifM += p.deniveleNegatifM;
    if (!p.dansPanelPilote) isHorsPanelPilote = true;
  }
  return Object.freeze({
    type: params.type ?? TYPE_TRAJET_CHOISI,
    departId: params.departId,
    arriveeId: params.arriveeId,
    typeSortie: params.allerRetour
      ? TYPE_SORTIE_ALLER_RETOUR
      : TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: params.allerRetour,
    passages: tousPassages,
    longueurM: sansBruitFlottant(longueurM),
    denivelePositifM: sansBruitFlottant(denivelePositifM),
    deniveleNegatifM: sansBruitFlottant(deniveleNegatifM),
    geometrie: concatenerGeometries(tousPassages.map((p) => p.geometrie)),
    horsPanelPilote: isHorsPanelPilote,
  });
}

/**
 * Construit un `TrajetChoisi` directement depuis des traversées d'arêtes.
 *
 * @param params - Traversées, extrémités, sens et type de trajet.
 * @returns Trajet figé.
 */
export function construireTrajetDepuisTraversees(params: {
  readonly traversees: readonly TraverseeArete[];
  readonly departId: string;
  readonly arriveeId: string;
  readonly allerRetour: boolean;
  readonly type?: TypeTrajet;
  readonly idsPanelPilote?: readonly string[];
}): TrajetChoisi {
  const idsPanel =
    params.idsPanelPilote !== undefined
      ? new Set(params.idsPanelPilote)
      : undefined;
  return assemblerTrajetDepuisPassages({
    departId: params.departId,
    arriveeId: params.arriveeId,
    passagesAller: assemblerPassagesAller(params.traversees, idsPanel),
    allerRetour: params.allerRetour,
    type: params.type,
  });
}
