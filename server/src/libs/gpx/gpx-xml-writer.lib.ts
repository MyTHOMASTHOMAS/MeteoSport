/**
 * [SRV-LIB-026] Écriture d'un modèle de document GPX 1.1 en XML conforme à
 * l'ordre du schéma (`xmlbuilder2`) (`SPEC-ARCH-03`, `SPEC-GPX-02`,
 * `SPEC-GPX-03`, `REQ-110`, `ADR-010`). L'échappement XML et l'encodage UTF-8
 * sont délégués à `xmlbuilder2`.
 *
 * @packageDocumentation
 */
import { create } from "xmlbuilder2";

import type {
  DocumentGpx,
  EcrivainXmlGpx,
  MetadonneesGpx,
  PointGpx,
  PointPassageGpx,
  TraceGpx,
} from "../../types/gpx-tools.types.js";

/** Nœud de construction `xmlbuilder2` (type non exporté par la racine du paquet). */
type XMLBuilder = ReturnType<typeof create>;

/** Espace de noms GPX 1.1 (Topografix). */
export const ESPACE_NOMS_GPX_1_1 = "http://www.topografix.com/GPX/1/1";

/** Version GPX déclarée. */
export const VERSION_GPX = "1.1";

/**
 * Ajoute un élément texte s'il est non nul et non vide.
 *
 * @param parent - Nœud parent.
 * @param nom - Nom de l'élément.
 * @param valeur - Texte ou `null` / vide à omettre.
 */
function ajouterTexteOptionnel(
  parent: XMLBuilder,
  nom: string,
  valeur: string | null,
): void {
  if (valeur === null || valeur === "") {
    return;
  }
  parent.ele(nom).txt(valeur).up();
}

/**
 * Écrit les métadonnées (`metadata`) dans l'ordre du schéma.
 *
 * @param racine - Élément `gpx`.
 * @param metadonnees - Métadonnées du document.
 */
function ecrireMetadonnees(
  racine: XMLBuilder,
  metadonnees: MetadonneesGpx,
): void {
  const metadata = racine.ele("metadata");
  metadata.ele("name").txt(metadonnees.nom).up();
  ajouterTexteOptionnel(metadata, "desc", metadonnees.description);
  metadata.ele("time").txt(metadonnees.date.toISOString()).up();
  metadata.up();
}

/**
 * Écrit les enfants communs d'un point (`ele` optionnel).
 *
 * @param noeud - Élément `wpt` ou `trkpt`.
 * @param point - Coordonnées et altitude.
 */
function ecrireAltitude(noeud: XMLBuilder, point: PointGpx): void {
  if (point.altitude === null) {
    return;
  }
  noeud.ele("ele").txt(String(point.altitude)).up();
}

/**
 * Écrit un point de passage nommé (`wpt`).
 *
 * @param racine - Élément `gpx`.
 * @param point - Point de passage.
 */
function ecrirePointPassage(racine: XMLBuilder, point: PointPassageGpx): void {
  const wpt = racine.ele("wpt", {
    lat: String(point.latitude),
    lon: String(point.longitude),
  });
  ecrireAltitude(wpt, point);
  wpt.ele("name").txt(point.nom).up();
  ajouterTexteOptionnel(wpt, "desc", point.description);
  ajouterTexteOptionnel(wpt, "sym", point.symbole);
  wpt.up();
}

/**
 * Écrit une trace (`trk`) et ses segments.
 *
 * @param racine - Élément `gpx`.
 * @param trace - Trace à sérialiser.
 */
function ecrireTrace(racine: XMLBuilder, trace: TraceGpx): void {
  const trk = racine.ele("trk");
  trk.ele("name").txt(trace.nom).up();
  ajouterTexteOptionnel(trk, "desc", trace.description);
  for (const segment of trace.segments) {
    const trkseg = trk.ele("trkseg");
    for (const point of segment) {
      const trkpt = trkseg.ele("trkpt", {
        lat: String(point.latitude),
        lon: String(point.longitude),
      });
      ecrireAltitude(trkpt, point);
      trkpt.up();
    }
    trkseg.up();
  }
  trk.up();
}

/**
 * Sérialise un document GPX 1.1 en XML UTF-8.
 *
 * @param document - Modèle d'objet produit par `domain/gpx/`.
 * @returns Le document XML (prologue UTF-8, espace de noms GPX 1.1).
 */
export function ecrireDocumentGpx(document: DocumentGpx): string {
  const racine = create({ version: "1.0", encoding: "UTF-8" }).ele("gpx", {
    version: VERSION_GPX,
    creator: document.createur,
    xmlns: ESPACE_NOMS_GPX_1_1,
  });
  ecrireMetadonnees(racine, document.metadonnees);
  for (const point of document.pointsPassage) {
    ecrirePointPassage(racine, point);
  }
  for (const trace of document.traces) {
    ecrireTrace(racine, trace);
  }
  return racine.end({ prettyPrint: false });
}

/**
 * Crée l'écrivain XML GPX injecté dans le service d'export.
 *
 * @returns L'écrivain figé (`ecrire`).
 */
export function creerEcrivainXmlGpx(): EcrivainXmlGpx {
  return Object.freeze({ ecrire: ecrireDocumentGpx });
}
