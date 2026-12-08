/**
 * [SRV-TYP-012] Ports d'écriture d'un document GPX 1.1 en XML et de
 * validation contre le schéma XSD GPX 1.1 (`SPEC-GPX-02`, `SPEC-GPX-03`,
 * `ADR-010`). Le modèle de document est produit par `domain/gpx/` ; l'écriture
 * (`xmlbuilder2`) et la validation (`xmllint-wasm`) relèvent de `libs/gpx/`.
 * Le modèle ne porte ni donnée personnelle ni temps estimé.
 *
 * @packageDocumentation
 */

/** Point GPX en WGS 84 (`wptType` : `lat`, `lon`, `ele`). */
export interface PointGpx {
  /** Latitude en degrés décimaux. */
  readonly latitude: number;
  /** Longitude en degrés décimaux. */
  readonly longitude: number;
  /** Altitude en mètres, `null` si inconnue (élément `ele` omis). */
  readonly altitude: number | null;
}

/** Point de passage nommé (élément `wpt`), par exemple un point d'eau. */
export interface PointPassageGpx extends PointGpx {
  /** Nom affiché par l'appareil (`name`). */
  readonly nom: string;
  /** Description ou avertissement (`desc`), `null` si absent. */
  readonly description: string | null;
  /** Symbole (`sym`), `null` si absent. */
  readonly symbole: string | null;
}

/** Trace (élément `trk`) composée de segments ordonnés (`trkseg`). */
export interface TraceGpx {
  /** Nom de la trace (`name`). */
  readonly nom: string;
  /** Description (`desc`), `null` si absente. */
  readonly description: string | null;
  /** Segments, chacun suite ordonnée de points (`trkpt`). */
  readonly segments: readonly (readonly PointGpx[])[];
}

/** Métadonnées du fichier (élément `metadata`). */
export interface MetadonneesGpx {
  /** Nom du fichier (`name`). */
  readonly nom: string;
  /** Description (`desc`), `null` si absente. */
  readonly description: string | null;
  /** Instant de préparation (`time`), lu sur l'horloge injectée. */
  readonly date: Date;
}

/** Modèle d'objet d'un document GPX 1.1, dans l'ordre du schéma. */
export interface DocumentGpx {
  /** Attribut `creator` de l'élément racine. */
  readonly createur: string;
  /** Métadonnées. */
  readonly metadonnees: MetadonneesGpx;
  /** Points de passage (`wpt`), écrits avant les traces. */
  readonly pointsPassage: readonly PointPassageGpx[];
  /** Traces (`trk`) : aller puis retour éventuel. */
  readonly traces: readonly TraceGpx[];
}

/** Écrivain XML d'un document GPX, implémenté par `libs/gpx/gpx-xml-writer.lib.ts`. */
export interface EcrivainXmlGpx {
  /** Renvoie le document XML encodé UTF-8, espace de noms GPX 1.1. */
  readonly ecrire: (document: DocumentGpx) => string;
}

/** Résultat d'une validation XSD. */
export interface ResultatValidationXsdGpx {
  /** Le document est conforme au schéma GPX 1.1. */
  readonly isConforme: boolean;
  /** Écarts relevés par le validateur (vide si conforme). */
  readonly ecarts: readonly string[];
}

/** Validateur XSD GPX 1.1, implémenté par `libs/gpx/gpx-xsd-validator.lib.ts`. */
export interface ValidateurXsdGpx {
  /** Valide un document XML contre le schéma embarqué dans le dépôt. */
  readonly valider: (xml: string) => Promise<ResultatValidationXsdGpx>;
}
