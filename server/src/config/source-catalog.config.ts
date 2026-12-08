/**
 * [SRV-CFG-006] Catalogue statique des sources externes (`SPEC-METEO-01`,
 * `REQ-102`, `REQ-113`, `ADR-005`) : fiche documentaire de chaque source
 * (producteur, données, fréquence, quotas publiés, conditions d'utilisation,
 * mention à afficher, fiabilité, couverture de La Réunion), fiche de gratuité,
 * et liste des sources appelées en service avec leur mention.
 *
 * Les plafonds de quota appliqués et l'estimation des appels sont dans
 * `source-quotas.config.ts` et `source-quota-estimate.config.ts` ; les
 * contrôles du catalogue dans `source-catalog-check.config.ts` ; l'origine
 * des critères dans `source-origins.config.ts`.
 *
 * @packageDocumentation
 */

/** Code de la source Open-Meteo Forecast (MPD `source.code_source`). */
export const CODE_SOURCE_OPEN_METEO_FORECAST = "open-meteo-forecast";
/** Code de la source Open-Meteo Marine. */
export const CODE_SOURCE_OPEN_METEO_MARINE = "open-meteo-marine";
/** Code de la source Météo-France Vigilance (flux Outre-mer `974`). */
export const CODE_SOURCE_METEO_FRANCE_VIGILANCE = "meteo-france-vigilance";
/** Code de la source OpenStreetMap (extraction importée, `ADR-007`). */
export const CODE_SOURCE_OPENSTREETMAP = "openstreetmap";
/** Code du référentiel IGN des sentiers (tracés, altitudes, cotation importés). */
export const CODE_SOURCE_IGN_SENTIERS = "ign-sentiers";

/** Mention « aucune » : la source n'exige pas de mention affichée. */
export const MENTION_AUCUNE = "aucune";

/** Couverture du territoire de La Réunion (contrainte 4). */
export interface CouvertureLaReunion {
  /** Couverture affirmée (`true` ou « oui »). */
  readonly couverte: boolean | "" | "oui" | "non";
  /** Comment la couverture a été vérifiée. */
  readonly verification: string;
}

/** Fiche documentaire d'une source (`REQ-113`, `ADR-005` point 7). */
export interface FicheSourceCatalogue {
  /** Code de la source. */
  readonly id: string;
  /** Producteur. */
  readonly producteur: string;
  /** Données fournies. */
  readonly donneesFournies: string;
  /** Fréquence de mise à jour. */
  readonly frequenceMiseAJour: string;
  /** Quotas publiés et plafond éventuel de l'équipe. */
  readonly quotas: string;
  /** Conditions d'utilisation. */
  readonly conditionsUtilisation: string;
  /** Mention à afficher, ou « aucune ». */
  readonly mentionAAfficher: string;
  /** Justification de la fiabilité. */
  readonly justificationFiabilite: string;
  /** Couverture de La Réunion. */
  readonly couvertureLaReunion: CouvertureLaReunion;
}

/** Fiche de gratuité d'une source (`REQ-102`, contrainte 2). */
export interface FicheGratuiteCatalogue {
  /** Code de la source. */
  readonly id: string;
  /** Coût pour l'usage prévu. */
  readonly cout: string;
  /** Durée de la gratuité. */
  readonly dureeGratuite: string;
  /** Effet d'un dépassement du quota. */
  readonly effetDepassementQuota: string;
  /** Abonnement payant obligatoire pour l'usage prévu (« oui » / « non »). */
  readonly abonnementPayantObligatoire: string;
  /** Offre payante facultative, hors usage prévu. */
  readonly offrePayanteFacultative?: string;
  /** Compte gratuit et clé d'accès nécessaires. */
  readonly compteGratuitAvecCle?: boolean;
}

/** Source appelée par l'application et mention affichée. */
export interface SourceAppelee {
  /** Code de la source. */
  readonly id: string;
  /** Mention affichée, ou « aucune ». */
  readonly mention: string;
}

/** Fiches documentaires des sources retenues (`ADR-005`, catalogue retenu). */
const FICHES_SOURCES: readonly FicheSourceCatalogue[] = [
  {
    id: CODE_SOURCE_OPEN_METEO_FORECAST,
    producteur: "Open-Meteo (modèles météorologiques globaux)",
    donneesFournies:
      "prévisions horaires sur 3 jours : précipitations, température, vent, rafales, direction du vent, indice UV, durée d'ensoleillement",
    frequenceMiseAJour: "horaire",
    quotas:
      "10 000 appels par jour, 5 000 par heure, 600 par minute, partagés avec Open-Meteo Marine",
    conditionsUtilisation:
      "usage non commercial gratuit, sans clé ; données sous licence CC BY 4.0 avec mention de la source",
    mentionAAfficher: "Données météo : Open-Meteo.com (CC BY 4.0)",
    justificationFiabilite:
      "modèles des services météorologiques nationaux, API publique documentée et quotas publiés ; résolution globale (9 à 25 km) qui lisse les microclimats de montagne",
    couvertureLaReunion: {
      couverte: "oui",
      verification:
        "point de grille servi pour chaque coordonnée de l'île (modèles globaux)",
    },
  },
  {
    id: CODE_SOURCE_OPEN_METEO_MARINE,
    producteur: "Open-Meteo (modèles de vagues)",
    donneesFournies:
      "houle horaire (hauteur, période, direction) et hauteur de mer modélisée incluant la marée, rapportée au niveau moyen",
    frequenceMiseAJour: "horaire",
    quotas:
      "10 000 appels par jour, 5 000 par heure, 600 par minute, partagés avec Open-Meteo Forecast",
    conditionsUtilisation:
      "usage non commercial gratuit, sans clé ; licence CC BY 4.0 ; données non adaptées à la navigation",
    mentionAAfficher: "Données marines : Open-Meteo.com (CC BY 4.0)",
    justificationFiabilite:
      "modèles de vagues publics, précision limitée près des côtes ; la marée n'est exploitée qu'en tendance et présentée comme une estimation",
    couvertureLaReunion: {
      couverte: "oui",
      verification:
        "points de grille marins au large de chaque spot du littoral réunionnais",
    },
  },
  {
    id: CODE_SOURCE_METEO_FRANCE_VIGILANCE,
    producteur: "Météo-France",
    donneesFournies:
      "vigilances météorologiques officielles Outre-mer et alertes cycloniques",
    frequenceMiseAJour:
      "flux mis à jour chaque minute, collecté toutes les 15 minutes",
    quotas:
      "60 appels par minute ; pas de quota quotidien publié ; plafond de l'équipe : 144 appels par jour",
    conditionsUtilisation:
      "compte gratuit et clé sur le portail API Météo-France ; Licence Ouverte Etalab avec mention de la source",
    mentionAAfficher: "Vigilances : Météo-France",
    justificationFiabilite:
      "producteur officiel des vigilances ; seule source officielle gratuite",
    couvertureLaReunion: {
      couverte: "oui",
      verification: "flux départemental 974 (La Réunion)",
    },
  },
  {
    id: CODE_SOURCE_OPENSTREETMAP,
    producteur: "Contributeurs OpenStreetMap",
    donneesFournies:
      "points d'eau potable (amenity=drinking_water) extraits pour l'import",
    frequenceMiseAJour:
      "extraction ponctuelle, date d'extraction conservée à l'import",
    quotas:
      "aucun quota : extraction statique importée, aucun appel en service",
    conditionsUtilisation: "licence ODbL avec attribution",
    mentionAAfficher: "© les contributeurs d'OpenStreetMap (ODbL)",
    justificationFiabilite:
      "données collaboratives datées ; points d'eau toujours présentés comme indicatifs (R-09)",
    couvertureLaReunion: {
      couverte: "oui",
      verification: "extraction limitée à l'emprise de La Réunion",
    },
  },
  {
    id: CODE_SOURCE_IGN_SENTIERS,
    producteur:
      "IGN (Institut national de l'information géographique et forestière)",
    donneesFournies:
      "tracés, altitudes et cotation officielle des sentiers balisés, importés",
    frequenceMiseAJour: "import ponctuel par l'équipe",
    quotas: "aucun quota : données importées, aucun appel en service",
    conditionsUtilisation:
      "Licence Ouverte Etalab 2.0 avec mention de la source",
    mentionAAfficher: "Sentiers : IGN (Licence Ouverte Etalab 2.0)",
    justificationFiabilite:
      "référentiel géographique national, altitudes issues du modèle numérique de terrain",
    couvertureLaReunion: {
      couverte: "oui",
      verification: "couverture nationale incluant le département 974",
    },
  },
];

/** Fiches de gratuité des sources retenues. */
const FICHES_GRATUITE: readonly FicheGratuiteCatalogue[] = [
  ...[CODE_SOURCE_OPEN_METEO_FORECAST, CODE_SOURCE_OPEN_METEO_MARINE].map(
    (id) => ({
      id,
      cout: "0 €",
      dureeGratuite: "sans limite de durée",
      effetDepassementQuota: "appels refusés sans frais",
      abonnementPayantObligatoire: "non",
      offrePayanteFacultative:
        "abonnement commercial facultatif hors usage prévu",
    }),
  ),
  {
    id: CODE_SOURCE_METEO_FRANCE_VIGILANCE,
    cout: "0 €",
    dureeGratuite: "sans limite de durée",
    effetDepassementQuota: "appels refusés sans frais",
    abonnementPayantObligatoire: "non",
    compteGratuitAvecCle: true,
  },
  ...[CODE_SOURCE_OPENSTREETMAP, CODE_SOURCE_IGN_SENTIERS].map((id) => ({
    id,
    cout: "0 €",
    dureeGratuite: "sans limite de durée",
    effetDepassementQuota: "aucun quota",
    abonnementPayantObligatoire: "non",
  })),
];

/**
 * Liste les fiches documentaires du catalogue.
 *
 * @returns Les fiches, figées.
 */
export function listerFichesSources(): readonly FicheSourceCatalogue[] {
  return Object.freeze(
    FICHES_SOURCES.map((fiche) =>
      Object.freeze({
        ...fiche,
        couvertureLaReunion: Object.freeze({ ...fiche.couvertureLaReunion }),
      }),
    ),
  );
}

/**
 * Liste les fiches de gratuité du catalogue.
 *
 * @returns Les fiches de gratuité, figées.
 */
export function listerFichesGratuite(): readonly FicheGratuiteCatalogue[] {
  return Object.freeze(
    FICHES_GRATUITE.map((fiche) => Object.freeze({ ...fiche })),
  );
}

/** Sources appelées en service par la collecte planifiée et mention affichée. */
export const sourcesAppellees: readonly SourceAppelee[] = Object.freeze(
  [
    CODE_SOURCE_OPEN_METEO_FORECAST,
    CODE_SOURCE_OPEN_METEO_MARINE,
    CODE_SOURCE_METEO_FRANCE_VIGILANCE,
  ].map((id) =>
    Object.freeze({
      id,
      mention:
        FICHES_SOURCES.find((fiche) => fiche.id === id)?.mentionAAfficher ??
        MENTION_AUCUNE,
    }),
  ),
);
