/**
 * [WEB-LIB-006] Initialisation de Leaflet indépendante de React (`SPEC-ARCH-06`, `ADR-006`).
 * Résout explicitement les icônes de marqueur pour le bundling Vite et fournit
 * les options de couche de tuiles à partir des réglages validés.
 *
 * @packageDocumentation
 */
import L from 'leaflet';
import iconRetinaUrl from 'leaflet/dist/images/marker-icon-2x.png';
import iconUrl from 'leaflet/dist/images/marker-icon.png';
import shadowUrl from 'leaflet/dist/images/marker-shadow.png';

import type { FondCarte } from '../../types/map.types.js';

/** Configuration descriptive d'un fournisseur de tuiles raster. */
export interface FournisseurTuiles {
  /** Modèle d'URL `{z}/{x}/{y}` de la couche de tuiles. */
  readonly url: string;
  /** Mention légale d'attribution affichée sur la carte. */
  readonly attribution: string;
}

/** Paramètres complets des fonds de carte injectés depuis la configuration validée. */
export interface ConfigFondsCarte {
  /** Fonds de carte Plan IGN v2 (défaut). */
  readonly ign: FournisseurTuiles;
  /** Fonds de carte OpenStreetMap (secours démo locale). */
  readonly osm: FournisseurTuiles;
  /** Zoom maximal autorisé sur la carte. */
  readonly zoomMax: number;
}

/** Options prêtes à être passées au composant `TileLayer` ou à `L.tileLayer`. */
export interface OptionsTuilesLeaflet {
  /** Modèle d'URL des tuiles. */
  readonly url: string;
  /** Attribution affichée en bas de carte. */
  readonly attribution: string;
  /** Zoom maximal supporté. */
  readonly maxZoom: number;
}

let isIconesInitialisees = false;

/**
 * Configure une seule fois les URLs des icônes par défaut de Leaflet pour Vite.
 *
 * @returns Aucune valeur.
 */
export function initialiserIconesLeaflet(): void {
  if (isIconesInitialisees) {
    return;
  }
  L.Icon.Default.mergeOptions({
    iconRetinaUrl,
    iconUrl,
    shadowUrl,
  });
  isIconesInitialisees = true;
}

/**
 * Icône de marqueur faite d'un caractère (lettre ou pictogramme), centrée sur
 * la position. Le texte vient de l'application, jamais d'une donnée externe.
 *
 * @param texte - Caractère affiché.
 * @param className - Classe CSS de la pastille.
 * @returns Icône Leaflet.
 */
export function creerIconeTexte(texte: string, className: string): L.DivIcon {
  const taille = 28;
  return L.divIcon({
    html: texte,
    className,
    iconSize: [taille, taille],
    iconAnchor: [taille / 2, taille / 2],
  });
}

/**
 * Retourne les options Leaflet d'une couche de tuiles pour le fond sélectionné.
 *
 * @param fond - Fond de carte choisi (`"ign"` ou `"osm"`).
 * @param configFonds - Configuration des fonds de carte validée.
 * @returns Options de couche de tuiles prêtes pour Leaflet.
 */
export function obtenirOptionsTuiles(
  fond: FondCarte,
  configFonds: ConfigFondsCarte,
): OptionsTuilesLeaflet {
  const fournisseur = fond === 'osm' ? configFonds.osm : configFonds.ign;
  return {
    url: fournisseur.url,
    attribution: fournisseur.attribution,
    maxZoom: configFonds.zoomMax,
  };
}
