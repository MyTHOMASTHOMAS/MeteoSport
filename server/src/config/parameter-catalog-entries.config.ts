/**
 * Entrées du catalogue des paramètres métier (`REQ-108`, `REQ-115`,
 * `SPEC-ARCH-05`, `ADR-003`) : pour chaque clé, le domaine (valeurs admises
 * par le MPD : `CALC`, `GPX`, `METEO`, `TRAIL`, `AUTH`), la nature de la
 * valeur, l'unité, les bornes de validité et le libellé.
 *
 * Aucune valeur ici (`ADR-003` point 2) : voir `data/parametres-initiaux.json`.
 *
 * @pendingAudit Données extraites de `parameter-catalog.config.ts` (SRV-CFG-002,
 * qui les réexporte avec le schéma) pour le plafond de 300 lignes
 * (`SPEC-ARCH-07`) ; à inscrire à `signature-server-config.md`.
 *
 * @packageDocumentation
 */

import { resoudreAliasParametre } from "./parameter-alias.config.js";

/** Domaines de paramètres admis par le MPD (`parametre_domaine_ck`). */
export const DOMAINES_PARAMETRE = [
  "CALC",
  "GPX",
  "METEO",
  "TRAIL",
  "AUTH",
] as const;

/** Domaine d'un paramètre. */
export type DomaineParametre = (typeof DOMAINES_PARAMETRE)[number];

/** Nature de la valeur d'un paramètre. */
export type NatureParametre = "nombre" | "entier" | "paliers_vma";

/** Entrée du catalogue des paramètres métier. */
export interface EntreeCatalogueParametre {
  /** Clé unique `<GROUPE>.<nom>` (MPD `parametre.cle VARCHAR(100)`). */
  readonly cle: string;
  /** Domaine MPD. */
  readonly domaine: DomaineParametre;
  /** Nature de la valeur. */
  readonly nature: NatureParametre;
  /** Unité affichée (MPD `VARCHAR(20)`). */
  readonly unite: string;
  /** Borne minimale incluse, `null` pour une valeur structurée. */
  readonly borneMin: number | null;
  /** Borne maximale incluse, `null` pour une valeur structurée. */
  readonly borneMax: number | null;
  /** Libellé (MPD `VARCHAR(200)`). */
  readonly libelle: string;
}

/** Clé des paliers de VMA (`R-20`, `SPEC-CALC-02`, `SPEC-TRAIL-04`). */
export const CLE_PALIERS_VMA = "TRAIL.paliers_vma";

/** Clé de la VMA par défaut, qui doit appartenir à un palier (`ADR-003` point 3). */
export const CLE_VMA_DEFAUT = "CALC.vma_defaut_kmh";

/**
 * Catalogue des paramètres métier. Les bornes sont des bornes de validité
 * (plausibilité) ; toutes les bornes minimales sont strictement positives
 * pour les âges maximaux, durées, tolérances, seuils et plafonds
 * (`SPEC-ARCH-05` cas limite 3).
 */
export const CATALOGUE_PARAMETRES = [
  {
    cle: CLE_PALIERS_VMA,
    domaine: "TRAIL",
    nature: "paliers_vma",
    unite: "km/h",
    borneMin: null,
    borneMax: null,
    libelle:
      "Paliers de VMA (borne basse incluse, borne haute exclue), allure et plage de durée cible associées",
  },
  {
    cle: CLE_VMA_DEFAUT,
    domaine: "CALC",
    nature: "nombre",
    unite: "km/h",
    borneMin: 6,
    borneMax: 25,
    libelle: "VMA par défaut (profil sans VMA), dans un palier",
  },
  {
    cle: "CALC.age_defaut_ans",
    domaine: "CALC",
    nature: "entier",
    unite: "ans",
    borneMin: 15,
    borneMax: 100,
    libelle: "Âge par défaut du profil",
  },
  {
    cle: "CALC.poids_defaut_kg",
    domaine: "CALC",
    nature: "nombre",
    unite: "kg",
    borneMin: 30,
    borneMax: 250,
    libelle: "Poids par défaut du profil",
  },
  {
    cle: "CALC.taille_defaut_cm",
    domaine: "CALC",
    nature: "nombre",
    unite: "cm",
    borneMin: 120,
    borneMax: 230,
    libelle: "Taille par défaut du profil",
  },
  {
    cle: "CALC.pourcentage_vma_allure_randonnee",
    domaine: "CALC",
    nature: "nombre",
    unite: "%",
    borneMin: 10,
    borneMax: 100,
    libelle: "Allure de randonnée en pourcentage de la VMA",
  },
  {
    cle: "CALC.pourcentage_vma_allure_trail",
    domaine: "CALC",
    nature: "nombre",
    unite: "%",
    borneMin: 10,
    borneMax: 100,
    libelle: "Allure de trail en pourcentage de la VMA",
  },
  {
    cle: "CALC.fenetre_pluies_recentes_h",
    domaine: "CALC",
    nature: "entier",
    unite: "h",
    borneMin: 1,
    borneMax: 720,
    libelle: "Fenêtre des pluies récentes (verdict, clarté de l'eau)",
  },
  {
    cle: "CALC.distance_max_point_eau_m",
    domaine: "CALC",
    nature: "nombre",
    unite: "m",
    borneMin: 1,
    borneMax: 5000,
    libelle: "Distance maximale entre un point d'eau et le tracé",
  },
  {
    cle: "COMP.seuil_equivalence_r12",
    domaine: "CALC",
    nature: "nombre",
    unite: "points",
    borneMin: 0.1,
    borneMax: 100,
    libelle: "Seuil d'équivalence des scores trail et pêche (R-12)",
  },
  {
    cle: "COMP.rayon_proches_km",
    domaine: "CALC",
    nature: "nombre",
    unite: "km",
    borneMin: 1,
    borneMax: 100,
    libelle: "Rayon des sentiers et spots proches du point de départ",
  },
  {
    cle: "METEO.age_max_previsions_h",
    domaine: "METEO",
    nature: "nombre",
    unite: "h",
    borneMin: 1,
    borneMax: 72,
    libelle: "Âge maximal des prévisions météo",
  },
  {
    cle: "METEO.age_max_marines_h",
    domaine: "METEO",
    nature: "nombre",
    unite: "h",
    borneMin: 1,
    borneMax: 72,
    libelle: "Âge maximal des données marines",
  },
  {
    cle: "METEO.age_max_vigilances_min",
    domaine: "METEO",
    nature: "nombre",
    unite: "min",
    borneMin: 15,
    borneMax: 1440,
    libelle: "Âge maximal des vigilances officielles",
  },
  {
    cle: "METEO.age_max_etat_sentiers_h",
    domaine: "METEO",
    nature: "nombre",
    unite: "h",
    borneMin: 1,
    borneMax: 720,
    libelle: "Âge maximal de l'état des sentiers",
  },
  {
    cle: "REF.age_max_source_points_eau_j",
    domaine: "METEO",
    nature: "entier",
    unite: "jours",
    borneMin: 1,
    borneMax: 365,
    libelle: "Âge maximal de la source des points d'eau",
  },
  {
    cle: "METEO.duree_conservation_pluies_h",
    domaine: "METEO",
    nature: "entier",
    unite: "h",
    borneMin: 1,
    borneMax: 8760,
    libelle: "Durée de conservation de l'historique des pluies",
  },
  {
    cle: "GPX.plafond_points",
    domaine: "GPX",
    nature: "entier",
    unite: "points",
    borneMin: 100,
    borneMax: 50_000,
    libelle: "Plafond de points d'un tracé GPX",
  },
  {
    cle: "GPX.tolerance_ecart_m",
    domaine: "GPX",
    nature: "nombre",
    unite: "m",
    borneMin: 0.1,
    borneMax: 100,
    libelle: "Tolérance d'écart du tracé GPX simplifié",
  },
  {
    cle: "GPX.tolerance_distance_pct",
    domaine: "GPX",
    nature: "nombre",
    unite: "%",
    borneMin: 0.1,
    borneMax: 20,
    libelle: "Tolérance de distance du tracé GPX simplifié",
  },
  {
    cle: "AUTH.seuil_echecs_connexion",
    domaine: "AUTH",
    nature: "entier",
    unite: "échecs",
    borneMin: 1,
    borneMax: 100,
    libelle: "Nombre d'échecs de connexion avant blocage",
  },
  {
    cle: "AUTH.duree_blocage_min",
    domaine: "AUTH",
    nature: "entier",
    unite: "min",
    borneMin: 1,
    borneMax: 1440,
    libelle: "Durée du blocage de connexion",
  },
  {
    cle: "AUTH.duree_lien_reinitialisation_min",
    domaine: "AUTH",
    nature: "entier",
    unite: "min",
    borneMin: 5,
    borneMax: 1440,
    libelle: "Durée de validité d'un lien de réinitialisation",
  },
  {
    cle: "AUTH.duree_inactivite_session_j",
    domaine: "AUTH",
    nature: "entier",
    unite: "jours",
    borneMin: 1,
    borneMax: 90,
    libelle: "Durée d'inactivité avant expiration de la session",
  },
] as const satisfies readonly EntreeCatalogueParametre[];

/** Clé d'un paramètre du catalogue. */
export type CleParametre = (typeof CATALOGUE_PARAMETRES)[number]["cle"];

/** Clé d'un paramètre à valeur numérique. */
export type CleParametreNumerique = Exclude<
  CleParametre,
  typeof CLE_PALIERS_VMA
>;

/**
 * Recherche l'entrée du catalogue d'une clé.
 *
 * @param cle - Clé recherchée.
 * @returns L'entrée du catalogue, ou `undefined` si la clé est inconnue.
 */
export function trouverEntreeCatalogue(
  cle: string,
): EntreeCatalogueParametre | undefined {
  const { cleCanonique } = resoudreAliasParametre(cle);
  return CATALOGUE_PARAMETRES.find((entree) => entree.cle === cleCanonique);
}
