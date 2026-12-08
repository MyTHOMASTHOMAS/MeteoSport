/**
 * [SRV-SVC-020] Registre des sources externes (`SPEC-METEO-01`,
 * `SPEC-ARCH-11`, `REQ-103`, `ADR-005`, `ADR-011` point 11) : recense les
 * sources retenues, leurs types de données, leurs secteurs de collecte et
 * leur cadence de mise à jour ; sert de référence à la matrice des pannes.
 *
 * @packageDocumentation
 */
import {
  CLES_QUOTA_SOURCES,
  CODE_SOURCE_METEO_FRANCE_VIGILANCE,
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
} from "../../config/index.js";
import type {
  SourceExterne,
  TypeDonneeSource,
  TypeSecteurCollecte,
} from "../../types/weather-source.types.js";

/** Descripteur optionnel issu du catalogue de configuration ou d'injection. */
export interface DescripteurCatalogueSource {
  /** Indique si la source est gratuite (`false` ⇒ refusée par `REQ-102`). */
  readonly sourceGratuite?: boolean;
  /** Indique si la source couvre La Réunion (`false` ⇒ refusée). */
  readonly couvreLaReunion?: boolean;
  /** Cadence de mise à jour en heures (défaut selon la source). */
  readonly frequenceMiseAJourHeures?: number;
  /** Types de données livrés. */
  readonly typesDonnees?: readonly TypeDonneeSource[];
  /** Clé de quota partagée ou dédiée (`AppConfig.quotas`). */
  readonly cleQuota?: string;
  /** Identifiants d'autres sources partageant le même quota quotidien. */
  readonly partageQuotaAvec?: readonly string[];
  /** Clé de paramètre de plafond quotidien (`quotas.<groupe>.plafond_jour`). */
  readonly clePlafond?: string;
}

/** Entrée normalisée et figée du registre des sources. */
export interface EntreeRegistreSource {
  /** Code stable de la source (`source.code_source`). */
  readonly id: string;
  /** Catégorie principale de données livrée. */
  readonly typeDonnee: TypeDonneeSource;
  /** Toutes les catégories de données livrées par la source. */
  readonly typesDonnees: readonly TypeDonneeSource[];
  /** Type de secteur collecté (`zone`, `spot`, `sentier`). */
  readonly secteurType: TypeSecteurCollecte;
  /** Cadence de mise à jour attendue, en heures. */
  readonly frequenceMiseAJourHeures: number;
  /** Clé de quota utilisée pour le suivi journalier. */
  readonly cleQuota: string;
  /** Autres sources partageant le même quota quotidien. */
  readonly partageQuotaAvec?: readonly string[];
  /** Clé de paramètre de plafond quotidien, si précisée par le catalogue. */
  readonly clePlafond?: string;
  /** Connecteur externe implémentant `SourceExterne`. */
  readonly source: SourceExterne;
}

/** Dépendances injectées du registre des sources. */
export interface DependancesRegistreSources {
  /** Connecteurs externes candidats. */
  readonly sources: readonly SourceExterne[];
  /** Métadonnées optionnelles de filtrage/cadence par identifiant de source. */
  readonly catalogueSources?: Readonly<
    Record<string, DescripteurCatalogueSource>
  >;
}

/** API publique du registre des sources. */
export interface ServiceRegistreSources {
  /**
   * Liste toutes les sources retenues (gratuites et couvrant La Réunion).
   *
   * @returns Les entrées figées du registre.
   */
  readonly lister: () => readonly EntreeRegistreSource[];
  /**
   * Filtre les sources retenues livrant un type de donnée donné.
   *
   * @param typeDonnee - Type de donnée recherché.
   * @returns Les entrées correspondantes, figées.
   */
  readonly listerParType: (
    typeDonnee: TypeDonneeSource,
  ) => readonly EntreeRegistreSource[];
  /**
   * Recherche une source retenue par son identifiant.
   *
   * @param id - Code de la source.
   * @returns L'entrée correspondante, ou `undefined`.
   */
  readonly trouver: (id: string) => EntreeRegistreSource | undefined;
  /**
   * Indique si au moins une source gratuite retenue couvre ce type de donnée.
   *
   * @param typeDonnee - Type de donnée demandé.
   * @returns `true` si une source est enregistrée.
   */
  readonly aSourcePour: (typeDonnee: TypeDonneeSource) => boolean;
}

/** Cadences par défaut en heures des sources du catalogue `ADR-005`. */
const FREQUENCES_DEFAUT_HEURES: Readonly<Record<string, number>> =
  Object.freeze({
    [CODE_SOURCE_OPEN_METEO_FORECAST]: 1,
    [CODE_SOURCE_OPEN_METEO_MARINE]: 1,
    [CODE_SOURCE_METEO_FRANCE_VIGILANCE]: 0.25,
  });

/**
 * Déduit le type de secteur associé à un type de donnée externe.
 *
 * @param typeDonnee - Catégorie de donnée livrée.
 * @returns Le type de secteur (`zone`, `spot` ou `sentier`).
 */
function resoudreSecteurType(
  typeDonnee: TypeDonneeSource,
): TypeSecteurCollecte {
  if (typeDonnee === "marines") {
    return "spot";
  }
  if (typeDonnee === "etat_sentiers" || typeDonnee === "points_eau") {
    return "sentier";
  }
  return "zone";
}

/**
 * Déduit la cadence de mise à jour en heures d'une source.
 *
 * @param id - Identifiant de la source.
 * @param typeDonnee - Catégorie principale de donnée.
 * @param descripteur - Métadonnée optionnelle.
 * @returns Cadence strictement positive en heures.
 */
function resoudreFrequenceHeures(
  id: string,
  typeDonnee: TypeDonneeSource,
  descripteur: DescripteurCatalogueSource | undefined,
): number {
  const explicite = descripteur?.frequenceMiseAJourHeures;
  if (
    typeof explicite === "number" &&
    Number.isFinite(explicite) &&
    explicite >= 0
  ) {
    return explicite;
  }
  const connue = FREQUENCES_DEFAUT_HEURES[id];
  if (connue !== undefined) {
    return connue;
  }
  return typeDonnee === "vigilances" ? 0.25 : 1;
}

/**
 * Détermine si une source est retenue selon la politique de gratuité et de
 * couverture territoriale (`REQ-102` contraintes 2 et 4).
 *
 * @param descripteur - Métadonnée optionnelle du catalogue.
 * @returns `true` si la source est retenue.
 */
function estSourceRetenue(
  descripteur: DescripteurCatalogueSource | undefined,
): boolean {
  if (descripteur === undefined) {
    return true;
  }
  if (descripteur.sourceGratuite === false) {
    return false;
  }
  if (descripteur.couvreLaReunion === false) {
    return false;
  }
  return true;
}

const TYPES_MARINES_BRUTS = new Set<string>(["houle", "maree", "marines"]);
const TYPES_DIRECTS = new Set<TypeDonneeSource>([
  "previsions",
  "vigilances",
  "etat_sentiers",
  "points_eau",
]);

function infererTypeDepuisId(id: string): TypeDonneeSource {
  const lower = id.toLowerCase();
  if (
    lower.includes("marine") ||
    lower.includes("houle") ||
    lower.includes("maree")
  ) {
    return "marines";
  }
  if (lower.includes("vigilance")) {
    return "vigilances";
  }
  return lower.includes("sentier") ? "etat_sentiers" : "previsions";
}

function normaliserTypeDonnee(
  brut: string | undefined,
  id: string,
): TypeDonneeSource {
  if (brut !== undefined && TYPES_MARINES_BRUTS.has(brut)) {
    return "marines";
  }
  if (brut !== undefined && TYPES_DIRECTS.has(brut as TypeDonneeSource)) {
    return brut as TypeDonneeSource;
  }
  return infererTypeDepuisId(id);
}

function creerEntree(
  source: SourceExterne,
  descripteur: DescripteurCatalogueSource | undefined,
): EntreeRegistreSource {
  const brutType = source.typeDonnee ?? descripteur?.typesDonnees?.[0];
  const typeDonnee = normaliserTypeDonnee(brutType, source.id);
  const listeTypes = new Set<TypeDonneeSource>([typeDonnee]);
  if (brutType !== undefined) {
    listeTypes.add(brutType);
  }
  for (const t of descripteur?.typesDonnees ?? []) {
    listeTypes.add(t);
  }
  const cleQuotaCatalogue = (
    CLES_QUOTA_SOURCES as Readonly<Record<string, string>>
  )[source.id];
  const cleQuota = descripteur?.cleQuota ?? cleQuotaCatalogue ?? source.id;
  return Object.freeze({
    id: source.id,
    typeDonnee,
    typesDonnees: Object.freeze([...listeTypes]),
    secteurType: resoudreSecteurType(typeDonnee),
    frequenceMiseAJourHeures: resoudreFrequenceHeures(
      source.id,
      typeDonnee,
      descripteur,
    ),
    cleQuota,
    partageQuotaAvec: descripteur?.partageQuotaAvec
      ? Object.freeze([...descripteur.partageQuotaAvec])
      : undefined,
    clePlafond: descripteur?.clePlafond,
    source,
  });
}

/**
 * Crée le registre des sources externes retenues (`SRV-SVC-020`).
 *
 * @param dependances - Connecteurs candidats et catalogue optionnel.
 * @returns Le service registre figé.
 */
export function creerServiceRegistreSources(
  dependances: DependancesRegistreSources,
): ServiceRegistreSources {
  const { sources, catalogueSources } = dependances;
  const entrees: readonly EntreeRegistreSource[] = Object.freeze(
    sources
      .filter((source) => estSourceRetenue(catalogueSources?.[source.id]))
      .map((source) => creerEntree(source, catalogueSources?.[source.id])),
  );

  const lister = (): readonly EntreeRegistreSource[] => entrees;

  const listerParType = (
    typeDonnee: TypeDonneeSource,
  ): readonly EntreeRegistreSource[] =>
    Object.freeze(
      entrees.filter(
        (entree) =>
          entree.typeDonnee === typeDonnee ||
          entree.typesDonnees.includes(typeDonnee),
      ),
    );

  const trouver = (id: string): EntreeRegistreSource | undefined =>
    entrees.find((entree) => entree.id === id);

  const aSourcePour = (typeDonnee: TypeDonneeSource): boolean =>
    entrees.some(
      (entree) =>
        entree.typeDonnee === typeDonnee ||
        entree.typesDonnees.includes(typeDonnee),
    );

  return Object.freeze({
    lister,
    listerParType,
    trouver,
    aSourcePour,
  });
}
