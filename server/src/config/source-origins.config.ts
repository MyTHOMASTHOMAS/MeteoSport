/**
 * Origine des critères de pêche et des données annexes (`SPEC-METEO-01`
 * AC-4 et AC-6, `REQ-024`, `REQ-113`, `ADR-005`) : pour chaque élément (vent,
 * houle, marée, solunaire, pluie, cotation officielle, points d'eau), une
 * source gratuite cataloguée, une méthode de calcul documentée avec sa
 * référence publique, la mention « sans source » ou l'absence de source
 * externe. La clarté de l'eau, estimée à partir des pluies récentes (`R-10`),
 * n'a pas de source externe.
 *
 * Le contrôle confronte les origines déclarées au catalogue à celles
 * réellement utilisées par l'application.
 *
 * @pendingAudit Sous-module extrait de `source-catalog.config.ts`
 * (SRV-CFG-006) pour respecter le plafond de 300 lignes (`SPEC-ARCH-07`) ; à
 * inscrire à l'inventaire de `signature-server-config.md`.
 *
 * @packageDocumentation
 */
import {
  CRITERE_HOULE,
  CRITERE_MAREE,
  CRITERE_PLUIE,
  CRITERE_SOLUNAIRE,
  CRITERE_VENT,
} from "@meteosport/shared/constants/fishing.constants.js";

import {
  compterOccurrences,
  construireResultatControle,
  isTexteRenseigne,
  isValeurProvisoire,
  type DetailErreurControle,
  type ResultatControleDocumentaire,
} from "./documentation-check.config.js";
import {
  CODE_SOURCE_IGN_SENTIERS,
  CODE_SOURCE_OPEN_METEO_FORECAST,
  CODE_SOURCE_OPEN_METEO_MARINE,
  CODE_SOURCE_OPENSTREETMAP,
} from "./source-catalog.config.js";

/** Nature de l'origine d'un élément. */
export type TypeOrigineElement =
  "source" | "methode" | "sans_source" | "aucune_source_externe";

/** Origine d'un élément, telle que déclarée au catalogue ou utilisée par l'application. */
export interface OrigineElementCatalogue {
  /** Élément (critère de pêche ou donnée annexe). */
  readonly element: string;
  /** Nature de l'origine. */
  readonly type: TypeOrigineElement;
  /** Code de la source, pour une origine « source ». */
  readonly sourceId?: string;
  /** Description de la méthode, pour une origine « méthode ». */
  readonly methodeDescription?: string;
  /** Référence publique de la méthode. */
  readonly referencePublique?: string;
  /** « Sans source » indiqué en même temps qu'une autre origine (contradiction). */
  readonly aussiSansSource?: boolean;
}

/** Catalogue des origines : origines déclarées, fiches existantes, clarté. */
export interface CatalogueOriginesSources {
  /** Origines déclarées au catalogue. */
  readonly origines: readonly OrigineElementCatalogue[];
  /** Codes des sources qui ont une fiche. */
  readonly fiches: readonly string[];
  /** Clarté de l'eau : aucune source externe attendue (`R-10`). */
  readonly clariteEau: { readonly sourceExterne: boolean };
}

/** Erreur nommant l'élément en cause. */
export interface ErreurOrigineElement extends DetailErreurControle {
  /** Élément en cause. */
  readonly element: string;
}

/** Résultat du contrôle des origines. */
export type ResultatControleOriginesCatalogue =
  ResultatControleDocumentaire<ErreurOrigineElement>;

/** Origines utilisées par l'application (`ADR-005`, catalogue retenu). */
const ORIGINES_APPLICATION: readonly OrigineElementCatalogue[] = [
  {
    element: CRITERE_VENT,
    type: "source",
    sourceId: CODE_SOURCE_OPEN_METEO_FORECAST,
  },
  {
    element: CRITERE_HOULE,
    type: "source",
    sourceId: CODE_SOURCE_OPEN_METEO_MARINE,
  },
  {
    element: CRITERE_MAREE,
    type: "source",
    sourceId: CODE_SOURCE_OPEN_METEO_MARINE,
  },
  {
    element: CRITERE_SOLUNAIRE,
    type: "methode",
    methodeDescription:
      "calcul astronomique local : phase et position de la Lune, lever et coucher du Soleil (bibliothèque suncalc)",
    referencePublique:
      "Jean Meeus, Astronomical Algorithms ; NOAA Solar Calculator",
  },
  {
    element: CRITERE_PLUIE,
    type: "source",
    sourceId: CODE_SOURCE_OPEN_METEO_FORECAST,
  },
  {
    element: "cotation officielle",
    type: "source",
    sourceId: CODE_SOURCE_IGN_SENTIERS,
  },
  {
    element: "points d'eau",
    type: "source",
    sourceId: CODE_SOURCE_OPENSTREETMAP,
  },
];

/** Origines réellement utilisées par l'application, figées (`ADR-005`). */
export const originesCriteresApplication: readonly OrigineElementCatalogue[] =
  Object.freeze(
    ORIGINES_APPLICATION.map((origine) => Object.freeze({ ...origine })),
  );

/**
 * Construit une erreur nommant un élément.
 *
 * @param element - Élément en cause.
 * @param erreur - Code de l'erreur.
 * @param motif - Motif lisible.
 * @returns L'erreur.
 */
function erreurElement(
  element: string,
  erreur: string,
  motif: string,
): ErreurOrigineElement {
  return { element, id: element, erreur, motif };
}

/**
 * Contrôle la forme d'une origine déclarée au catalogue.
 *
 * @param origine - Origine déclarée.
 * @param fiches - Codes des sources qui ont une fiche.
 * @returns L'erreur relevée, ou `undefined`.
 */
function controlerFormeOrigine(
  origine: OrigineElementCatalogue,
  fiches: ReadonlySet<string>,
): ErreurOrigineElement | undefined {
  const e = origine.element;
  if (origine.aussiSansSource === true && origine.type !== "sans_source") {
    return erreurElement(
      e,
      "source_et_sans_source_indiques_ensemble",
      `« ${e} » : une origine et « sans source » sont indiqués ensemble.`,
    );
  }
  if (origine.type === "methode") {
    if (!isTexteRenseigne(origine.methodeDescription)) {
      return erreurElement(
        e,
        "methode_non_decrite",
        `« ${e} » : la méthode n'est pas décrite.`,
      );
    }
    return isTexteRenseigne(origine.referencePublique)
      ? undefined
      : erreurElement(
          e,
          "methode_sans_reference_publique",
          `« ${e} » : la méthode ne cite aucune référence publique.`,
        );
  }
  if (origine.type !== "source") {
    return undefined;
  }
  if (!isTexteRenseigne(origine.sourceId)) {
    return erreurElement(e, "origine_vide", `« ${e} » : l'origine est vide.`);
  }
  if (isValeurProvisoire(origine.sourceId)) {
    return erreurElement(
      e,
      "origine_a_definir",
      `« ${e} » : l'origine vaut une valeur provisoire (« ${origine.sourceId} »).`,
    );
  }
  return fiches.has(origine.sourceId)
    ? undefined
    : erreurElement(
        e,
        "source_citee_sans_fiche",
        `« ${e} » : la source citée « ${origine.sourceId} » n'a pas de fiche.`,
      );
}

/**
 * Compare l'origine déclarée à celle utilisée par l'application.
 *
 * @param declaree - Origine déclarée au catalogue.
 * @param utilisee - Origine utilisée par l'application, si connue.
 * @returns L'erreur relevée, ou `undefined`.
 */
function comparerAvecApplication(
  declaree: OrigineElementCatalogue,
  utilisee: OrigineElementCatalogue | undefined,
): ErreurOrigineElement | undefined {
  const e = declaree.element;
  if (utilisee === undefined) {
    return erreurElement(
      e,
      "element_inconnu_de_l_application",
      `« ${e} » : élément déclaré au catalogue mais inconnu de l'application.`,
    );
  }
  const isMemeOrigine =
    declaree.type === utilisee.type &&
    (declaree.type !== "source" || declaree.sourceId === utilisee.sourceId);
  return isMemeOrigine
    ? undefined
    : erreurElement(
        e,
        "origine_differente_de_l_application",
        `« ${e} » : le catalogue indique ${declaree.type} ${declaree.sourceId ?? ""}, alors que l'application utilise ${utilisee.type} ${utilisee.sourceId ?? ""}.`,
      );
}

/**
 * Contrôle les origines du catalogue : chaque élément utilisé par
 * l'application figure une seule fois, avec une origine non vide, non
 * provisoire, non contradictoire, citant une source qui a une fiche ou une
 * méthode décrite avec sa référence publique, et identique à celle de
 * l'application ; la clarté de l'eau n'a pas de source externe.
 *
 * @param catalogue - Origines déclarées, fiches et clarté.
 * @param originesApplication - Origines réellement utilisées par l'application.
 * @returns Le résultat, accepté si aucune erreur ; chaque erreur nomme l'élément.
 */
export function controlerOriginesCatalogueSources(
  catalogue: CatalogueOriginesSources,
  originesApplication: readonly OrigineElementCatalogue[],
): ResultatControleOriginesCatalogue {
  const fiches = new Set(catalogue.fiches);
  const occurrences = compterOccurrences(
    catalogue.origines.map((o) => o.element),
  );
  const erreurs: (ErreurOrigineElement | undefined)[] = [];
  for (const utilisee of originesApplication) {
    const nombre = occurrences.get(utilisee.element) ?? 0;
    if (nombre === 0) {
      erreurs.push(
        erreurElement(
          utilisee.element,
          "element_absent",
          `« ${utilisee.element} » : l'élément est absent du catalogue.`,
        ),
      );
    } else if (nombre > 1) {
      erreurs.push(
        erreurElement(
          utilisee.element,
          "element_en_double",
          `« ${utilisee.element} » : l'élément figure ${nombre} fois.`,
        ),
      );
    }
  }
  for (const declaree of catalogue.origines) {
    const utilisee = originesApplication.find(
      (o) => o.element === declaree.element,
    );
    erreurs.push(
      controlerFormeOrigine(declaree, fiches),
      comparerAvecApplication(declaree, utilisee),
    );
  }
  if (catalogue.clariteEau.sourceExterne) {
    erreurs.push(
      erreurElement(
        "clarte de l'eau",
        "clarte_avec_source_externe",
        "« clarté de l'eau » : estimée à partir des pluies récentes, elle n'a pas de source externe.",
      ),
    );
  }
  return construireResultatControle(erreurs);
}
