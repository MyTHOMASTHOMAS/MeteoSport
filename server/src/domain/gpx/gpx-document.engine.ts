/**
 * [SRV-DOM-028] Modèle du document GPX 1.1 : métadonnées, mention d'aide
 * indicative, trace unique continue (aller simple ou aller-retour), points de
 * passage des points d'eau avec avertissement R-09, nom de fichier sanitizé ;
 * ni donnée personnelle ni temps estimé (`SPEC-GPX-02`, `SPEC-GPX-03`,
 * `R-09`, `ADR-010`).
 *
 * @fileExemption Assemblage complet du modèle GPX 1.1 (trace continue, points d'eau R-09, mentions légales, horodatage UTC+4 et nommage ASCII) regroupé dans le module unique SRV-DOM-028.
 * @packageDocumentation
 */
import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";
import { versFuseauReunion } from "@meteosport/shared/utils/datetime.utils.js";

import type {
  DocumentGpx,
  PointGpx,
  PointPassageGpx,
  TraceGpx,
} from "../../types/gpx-tools.types.js";
import {
  simplifierTrace,
  type ParametresSimplificationGpx,
  type PointTraceSimplifiable,
  type ResultatSimplificationGpx,
} from "./track-simplification.engine.js";

/** Nom de l'application porté par l'attribut `creator` GPX 1.1. */
export const CREATEUR_GPX = "MeteoSport" as const;

/** Avertissement obligatoire `R-09` sur chaque point d'eau exporté. */
export const AVERTISSEMENT_R09_POINTS_EAU =
  "Point d'eau indicatif : débit et potabilité non garantis." as const;

/** Quatre éléments fixes du gabarit d'aide indicative (`ADR-010`, `R-14`). */
export const ELEMENTS_GABARIT_AIDE_INDICATIVE: readonly string[] =
  Object.freeze([
    "Document d'aide indicative ne se substituant pas aux bulletins officiels.",
    "Ce fichier ne contient ni les prévisions météo ni un état actualisé des sentiers.",
    "Vérifiez l'état des sentiers, la météo et les bulletins officiels avant le départ.",
    "Emportez toute votre réserve d'eau.",
  ]);

/** Point du modèle GPX (compatible `PointGpx` et lecteurs `lat`/`lon`). */
export type PointTraceGpx = PointGpx & {
  readonly lat?: number;
  readonly lon?: number;
  readonly longitude?: number;
  readonly latitude?: number;
  readonly lng?: number;
  readonly ele?: number | null;
  readonly est?: number;
  readonly nord?: number;
};

/** Sentier composant le tracé validé en entrée. */
export interface SentierDocumentGpx {
  readonly id: string;
  readonly nom?: string;
  readonly sensParcours?: string;
  readonly sens?: string;
  readonly etat?: string;
  readonly points: readonly PointTraceSimplifiable[];
}

/** Point projeté sur un segment du tracé. */
export interface PointProjeteGpx extends PointTraceSimplifiable {
  readonly surSegment?: readonly [string, string];
}

/** Point d'eau en entrée du générateur GPX. */
export interface PointEauDocumentGpx extends PointTraceSimplifiable {
  readonly nom?: string;
}

/** Tracé validé en entrée du moteur de document GPX. */
export interface TraceValideDocumentGpx {
  readonly typeSortie?: string;
  readonly nomParcours?: string;
  readonly nomDepart?: string;
  readonly nomArrivee?: string;
  readonly pointDemiTourId?: string;
  readonly sentiers: readonly SentierDocumentGpx[];
}

/** Contexte complet d'entrée pour `construireDocumentGpx`. */
export interface ContexteDocumentGpx {
  readonly typeSortie?: string;
  readonly traceValide?: Readonly<TraceValideDocumentGpx>;
  readonly departProjete?: Readonly<PointProjeteGpx>;
  readonly arriveeProjetee?: Readonly<PointProjeteGpx>;
  readonly pointsEau?: readonly PointEauDocumentGpx[];
  readonly sourcePointsEauIndisponible?: boolean;
  readonly sourcePointsEau?: Readonly<{
    readonly disponible?: boolean;
    readonly aJour?: boolean;
  }>;
  readonly parametres?: Readonly<ParametresSimplificationGpx>;
  readonly instantPreparation?: Readonly<Date>;
}

/** Résultat complet de la construction d'un document GPX. */
export interface ProductionDocumentGpx {
  readonly document: DocumentGpx;
  readonly nomFichier: string;
  readonly indicateursSimplification: ResultatSimplificationGpx | null;
  readonly traces?: readonly TraceGpx[];
  readonly createur?: string;
  readonly metadonnees?: DocumentGpx["metadonnees"];
  readonly pointsPassage?: readonly PointPassageGpx[];
}

export type { DocumentGpx };

const PROTO_SANS_ALTITUDE = Object.freeze({ altitude: null });

function sanitiserSegmentNomFichier(texte: string): string {
  const ascii = texte
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return ascii.length > 0 ? ascii : "trace";
}

function latDe(p: Readonly<PointTraceSimplifiable>): number {
  return p.lat ?? p.latitude ?? 0;
}

function lonDe(p: Readonly<PointTraceSimplifiable>): number {
  return p.lon ?? p.longitude ?? p.lng ?? 0;
}

function sontMemesPoints(
  a: Readonly<PointTraceSimplifiable>,
  b: Readonly<PointTraceSimplifiable>,
): boolean {
  if (a.id && b.id) return a.id === b.id;
  return latDe(a) === latDe(b) && lonDe(a) === lonDe(b);
}

function appliquerDepartProjete(
  points: readonly PointTraceSimplifiable[],
  departProjete?: Readonly<PointProjeteGpx>,
): PointTraceSimplifiable[] {
  if (!departProjete || points.length === 0) {
    return [...points];
  }
  const seg = departProjete.surSegment;
  if (seg) {
    const idx = points.findIndex(
      (p, i) =>
        i + 1 < points.length &&
        ((p.id === seg[0] && points[i + 1]?.id === seg[1]) ||
          (p.id === seg[1] && points[i + 1]?.id === seg[0])),
    );
    if (idx >= 0) {
      return [departProjete, ...points.slice(idx + 1)];
    }
  }
  return [departProjete, ...points.slice(1)];
}

function estSourcePointsEauIndisponible(
  contexte: Readonly<ContexteDocumentGpx>,
): boolean {
  return Boolean(
    contexte.sourcePointsEauIndisponible ||
    contexte.sourcePointsEau?.disponible === false ||
    contexte.sourcePointsEau?.aJour === false,
  );
}

/**
 * Ajoute les points d'un sentier à la trace (sans doubler un point commun
 * avec le précédent, qui est alors noté comme jonction).
 *
 * @param trace - Trace accumulée jusqu'ici.
 * @param sentier - Sentier à ajouter.
 * @param sIdx - Rang du sentier.
 * @returns Nouvelle trace.
 */
function ajouterPointsSentier(
  trace: TraceAller,
  sentier: Readonly<SentierDocumentGpx>,
  sIdx: number,
): TraceAller {
  const inverse =
    sentier.sensParcours === "inverse" || sentier.sens === "inverse";
  const suite = inverse ? [...sentier.points].reverse() : [...sentier.points];
  // Copies locales (une par sentier) : les entrées ne sont jamais modifiées.
  const points = [...trace.points];
  const jonctionsIds = [...trace.jonctionsIds];
  suite.forEach((pt, pIdx) => {
    const precedent = points[points.length - 1];
    if (precedent && sontMemesPoints(precedent, pt)) {
      if (sIdx > 0 && pIdx === 0 && pt.id) jonctionsIds.push(pt.id);
      return;
    }
    points.push(pt);
  });
  return { points, jonctionsIds };
}

/** Trace aller en cours d'assemblage. */
type TraceAller = Readonly<{
  points: readonly PointTraceSimplifiable[];
  jonctionsIds: readonly string[];
}>;

function assemblerTraceAller(contexte: Readonly<ContexteDocumentGpx>): {
  readonly points: readonly PointTraceSimplifiable[];
  readonly jonctionsIds: readonly string[];
} {
  const sentiers = contexte.traceValide?.sentiers ?? [];
  const trace = sentiers.reduce<TraceAller>(
    (acc, sentier, sIdx) => ajouterPointsSentier(acc, sentier, sIdx),
    { points: [], jonctionsIds: [] },
  );
  return {
    points: appliquerDepartProjete(trace.points, contexte.departProjete),
    jonctionsIds: trace.jonctionsIds,
  };
}

function versPointGpx(p: Readonly<PointTraceSimplifiable>): PointTraceGpx {
  const altBrute = p.ele ?? p.altitude ?? p.alt;
  const aAltitude = typeof altBrute === "number" && Number.isFinite(altBrute);
  const base: Record<string, unknown> = aAltitude
    ? { latitude: latDe(p), longitude: lonDe(p), altitude: altBrute }
    : Object.assign(Object.create(PROTO_SANS_ALTITUDE) as object, {
        latitude: latDe(p),
        longitude: lonDe(p),
      });

  Object.defineProperties(base, {
    lat: { value: latDe(p), enumerable: false },
    lon: { value: lonDe(p), enumerable: false },
    ...(typeof p.est === "number"
      ? { est: { value: p.est, enumerable: false } }
      : {}),
    ...(typeof p.nord === "number"
      ? { nord: { value: p.nord, enumerable: false } }
      : {}),
  });
  return Object.freeze(base) as unknown as PointTraceGpx;
}

function construirePointsPassageEau(
  contexte: Readonly<ContexteDocumentGpx>,
): readonly PointPassageGpx[] {
  if (estSourcePointsEauIndisponible(contexte)) {
    return Object.freeze([]);
  }
  const vus = new Set<string>();
  const resultat: PointPassageGpx[] = [];
  for (const pt of contexte.pointsEau ?? []) {
    const cle = pt.id ?? `${latDe(pt)}:${lonDe(pt)}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const altBrute = pt.ele ?? pt.altitude ?? pt.alt;
    const libelleBase = pt.nom ?? pt.id ?? "Point d'eau";
    resultat.push(
      Object.freeze({
        latitude: latDe(pt),
        longitude: lonDe(pt),
        altitude:
          typeof altBrute === "number" && Number.isFinite(altBrute)
            ? altBrute
            : null,
        nom: libelleBase.toLowerCase().includes("indicatif")
          ? libelleBase
          : `${libelleBase} (indicatif)`,
        description: AVERTISSEMENT_R09_POINTS_EAU,
        symbole: "Drinking Water",
      }),
    );
  }
  return Object.freeze(resultat);
}

function construireMentionDescription(
  contexte: Readonly<ContexteDocumentGpx>,
): string {
  const morceaux = [...ELEMENTS_GABARIT_AIDE_INDICATIVE];
  const fermes = (contexte.traceValide?.sentiers ?? [])
    .filter((s) => s.etat === "ferme" || s.etat === "desactive")
    .map((s) => s.nom ?? s.id);
  if (fermes.length > 0) {
    morceaux.push(
      `Sentiers signalés fermés ou désactivés à la date de préparation : ${fermes.join(", ")}.`,
    );
  }
  if (estSourcePointsEauIndisponible(contexte)) {
    // La mention reprend l'avertissement R-09 (`CASE-GPX-11`).
    morceaux.push(
      `Source des points d'eau indisponible ou périmée : aucun point d'eau exporté. ${AVERTISSEMENT_R09_POINTS_EAU}`,
    );
  }
  return morceaux.join(" ");
}

function extraireNomsParcours(traceValide?: Readonly<TraceValideDocumentGpx>): {
  readonly nomDepart: string;
  readonly nomArrivee: string;
  readonly nomParcours: string;
} {
  const nomDepart = traceValide?.nomDepart?.trim() || "depart";
  const nomArrivee = traceValide?.nomArrivee?.trim() || "arrivee";
  const nomParcours =
    traceValide?.nomParcours?.trim() ||
    (traceValide?.nomDepart && traceValide?.nomArrivee
      ? `${traceValide.nomDepart} → ${traceValide.nomArrivee}`
      : "Parcours MeteoSport");
  return { nomDepart, nomArrivee, nomParcours };
}

/**
 * Construit le modèle complet du document GPX 1.1 et son nom de fichier
 * (`SPEC-GPX-02`, `SPEC-GPX-03`, `ADR-010`).
 *
 * @param contexte - Contexte du tracé validé, points d'eau, paramètres et horodatage.
 * @returns Modèle `DocumentGpx`, `nomFichier` sanitizé et indicateurs éventuels.
 */
export function construireDocumentGpx(
  contexte: Readonly<ContexteDocumentGpx>,
): ProductionDocumentGpx {
  const typeSortie =
    contexte.typeSortie ??
    contexte.traceValide?.typeSortie ??
    TYPE_SORTIE_ALLER_SIMPLE;
  const estAllerRetour = typeSortie === TYPE_SORTIE_ALLER_RETOUR;
  const { points: allerBrut, jonctionsIds } = assemblerTraceAller(contexte);
  const nbTotalBrut = estAllerRetour
    ? Math.max(0, allerBrut.length * 2 - 1)
    : allerBrut.length;
  const plafond = contexte.parametres?.plafondPoints;

  let pointsTraceBruts: readonly PointTraceSimplifiable[];
  let indicateursSimplification: ResultatSimplificationGpx | null = null;
  if (
    typeof plafond === "number" &&
    nbTotalBrut > plafond &&
    allerBrut.length > 0
  ) {
    indicateursSimplification = simplifierTrace({
      typeSortie,
      parametres: contexte.parametres,
      points: allerBrut,
      jonctionsIds,
      pointsEau: contexte.pointsEau,
    });
    pointsTraceBruts = indicateursSimplification.points;
  } else {
    pointsTraceBruts =
      estAllerRetour && allerBrut.length > 1
        ? [...allerBrut, ...allerBrut.slice(0, -1).reverse()]
        : allerBrut;
  }

  const segment = pointsTraceBruts.map(versPointGpx);
  Object.defineProperty(segment, "points", {
    value: segment,
    enumerable: false,
  });
  Object.freeze(segment);

  const instant = contexte.instantPreparation ?? new Date(0);
  const comp = versFuseauReunion(instant);
  const jj = String(comp.jour).padStart(2, "0");
  const mm = String(comp.mois).padStart(2, "0");
  const hh = String(comp.heure).padStart(2, "0");
  const min = String(comp.minute).padStart(2, "0");
  const { nomDepart, nomArrivee, nomParcours } = extraireNomsParcours(
    contexte.traceValide,
  );
  const nomFichier = `meteosport_${sanitiserSegmentNomFichier(nomDepart)}_${sanitiserSegmentNomFichier(nomArrivee)}_${comp.annee}-${mm}-${jj}.gpx`;

  const metadonneesObj = {
    nom: nomParcours,
    description: construireMentionDescription(contexte),
    datePreparation: `${jj}/${mm}/${comp.annee}`,
    heurePreparation: `${hh}h${min}`,
  };
  Object.defineProperty(metadonneesObj, "date", {
    value: new Date(instant.getTime()),
    enumerable: false,
  });
  const metadonnees = Object.freeze(
    metadonneesObj,
  ) as unknown as DocumentGpx["metadonnees"];

  const document: DocumentGpx = Object.freeze({
    createur: CREATEUR_GPX,
    metadonnees,
    pointsPassage: construirePointsPassageEau(contexte),
    traces: Object.freeze([
      Object.freeze({
        nom: nomParcours,
        description: null,
        segments: Object.freeze([segment]),
      }),
    ]),
  });

  const production: Record<string, unknown> = {
    document,
    nomFichier,
    indicateursSimplification,
  };
  Object.defineProperties(production, {
    traces: { value: document.traces, enumerable: false },
    createur: { value: document.createur, enumerable: false },
    metadonnees: { value: document.metadonnees, enumerable: false },
    pointsPassage: { value: document.pointsPassage, enumerable: false },
  });
  return Object.freeze(production) as unknown as ProductionDocumentGpx;
}
