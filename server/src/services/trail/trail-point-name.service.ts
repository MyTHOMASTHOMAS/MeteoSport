/**
 * @pendingAudit Sous-module extrait de `trail-graph-adapter.service.ts`
 * pour respecter `SPEC-ARCH-07` : résolution d'un point désigné par nom
 * lisible (point d'accès ou libellé d'un sentier) sur `GrapheSentiers`.
 *
 * @packageDocumentation
 */
import type { GrapheSentiers, SentierReferentiel } from '../../domain/trail/index.js';

/** Rôle du point recherché dans un itinéraire départ → arrivée. */
export type RolePointRecherche = 'depart' | 'arrivee';

/** Résultat minimal de résolution d'un point par nom sur le graphe. */
export interface ResultatResolutionNom {
  readonly noeudId: string;
  readonly sentierId: string;
  readonly coordonnees: {
    readonly lon: number;
    readonly lat: number;
    readonly alt: number;
  };
}

function normaliserLibelle(valeur: string): string {
  return valeur
    .normalize('NFD')
    .replaceAll(/[\u0300-\u036f]/gu, '')
    .toLowerCase()
    .replaceAll(/\s+/gu, ' ')
    .trim();
}

/** Séparateurs d'extrémités rencontrés dans les noms de sentiers. */
const SEPARATEURS_EXTREMITES = Object.freeze(['→', '->', ' - ']);

/**
 * Découpe un nom de sentier « A - B » ou « A → B » en ses deux extrémités.
 *
 * @param nom - Nom du sentier, tel quel ou normalisé.
 * @returns Les deux extrémités, ou `null` si le nom n'en porte pas.
 */
export function decouperExtremitesNom(
  nom: string,
): { readonly gauche: string; readonly droite: string } | null {
  const separateur = SEPARATEURS_EXTREMITES.find((candidat) => nom.includes(candidat));
  if (separateur === undefined) {
    return null;
  }
  const index = nom.indexOf(separateur);
  const gauche = nom.slice(0, index).trim();
  const droite = nom.slice(index + separateur.length).trim();
  if (gauche.length === 0 || droite.length === 0) {
    return null;
  }
  return { gauche, droite };
}

function choisirDepuisExtremites(
  sentier: Readonly<SentierReferentiel>,
  extremites: Readonly<{ readonly gauche: string; readonly droite: string }>,
  cible: string,
  role?: RolePointRecherche,
): string | null {
  if (extremites.gauche === cible && role !== 'arrivee') {
    return sentier.jonctionDepartId;
  }
  if (extremites.droite === cible && role !== 'depart') {
    return sentier.jonctionArriveeId;
  }
  if (extremites.gauche === cible) {
    return sentier.jonctionDepartId;
  }
  return extremites.droite === cible ? sentier.jonctionArriveeId : null;
}

function choisirExtremite(
  sentier: Readonly<SentierReferentiel>,
  cible: string,
  role?: RolePointRecherche,
): string | null {
  if (sentier.nom === undefined) {
    return null;
  }
  const nom = normaliserLibelle(sentier.nom);
  if (nom === cible) {
    return role === 'arrivee' ? sentier.jonctionArriveeId : sentier.jonctionDepartId;
  }
  const extremites = decouperExtremitesNom(nom);
  return extremites === null ? null : choisirDepuisExtremites(sentier, extremites, cible, role);
}

/**
 * Résout un nom lisible de départ, d'arrivée ou de sentier sur les nœuds du graphe.
 *
 * @param graphe - Graphe des sentiers chargé depuis le référentiel.
 * @param libelle - Nom saisi par l'utilisateur.
 * @param role - Rôle éventuel (`"depart"` ou `"arrivee"`).
 * @returns Le nœud correspondant sur le graphe, ou `null` si introuvable.
 */
export function resoudrePointNommeSurGraphe(
  graphe: Readonly<GrapheSentiers>,
  libelle: string,
  role?: RolePointRecherche,
): ResultatResolutionNom | null {
  const cible = normaliserLibelle(libelle);
  if (cible.length === 0) {
    return null;
  }

  for (const sentier of graphe.sentiers.values()) {
    const noeudId = choisirExtremite(sentier, cible, role);
    if (noeudId === null) {
      continue;
    }
    const n = graphe.noeuds.get(noeudId);
    const coord = n
      ? { lon: n.lon, lat: n.lat, alt: n.alt }
      : (sentier.geometrie[0] ?? { lon: 0, lat: 0, alt: 0 });
    return { noeudId, sentierId: sentier.id, coordonnees: coord };
  }

  return null;
}

/**
 * Construit un résultat `PointResoluGraphe`-compatible à partir d'un nœud et d'une coordonnée.
 *
 * @param noeudId - Identifiant du nœud rattaché.
 * @param sentierId - Identifiant du sentier éventuel.
 * @param coordonnees - Coordonnées 3D du point résolu.
 * @returns Objet prêt pour `resoudrePointSurGraphe`.
 */
export function construirePointResolu(
  noeudId: string,
  sentierId: string | null,
  coordonnees: {
    readonly lon: number;
    readonly lat: number;
    readonly alt: number;
  } | null,
) {
  return {
    horsReferentiel: false as const,
    noeudId,
    sentierId,
    rattache: {
      horsReferentiel: false as const,
      contrainte: null,
      jonctionId: noeudId,
      noeudId,
      sentierId,
      distanceM: 0,
      pointProjete: coordonnees,
    },
    coordonnees,
  };
}
