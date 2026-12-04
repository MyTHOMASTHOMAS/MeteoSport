/**
 * CASE-GPX-08 — Aller-retour : l'aller puis le retour dans un seul segment
 * continu, terminé au point de départ (SPEC-GPX-02 AC-2, REQ-011, ADR-010,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (jeux de référence) — ADR-011 pts 1, 2 bis, 7, 15 :
 * lit le jeu, appelle le moteur du document GPX, sans base ni réseau.
 * Hors portée : validation sortie entière (`CASE-GPX-01`), simplification
 * aller-retour sous plafond (`CASE-GPX-19`), retour par un autre chemin
 * (`ARB-TRAIL-03`), nom de fichier (`CASE-GPX-10`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `construireDocumentGpx` ← `server/src/domain/gpx/index.js`
 *   (SRV-DOM-029 → SRV-DOM-028 gpx-document.engine, signature-server-domain.md)
 * - types de modèle document / contexte ← même index gpx/
 * - `TYPE_SORTIE_ALLER_RETOUR` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_RETOUR } from "@meteosport/shared/constants/trail.constants.js";

import {
  construireDocumentGpx,
  type ContexteDocumentGpx,
  type DocumentGpx,
  type PointTraceGpx,
} from "../../../src/domain/gpx/index.js";

/** Vue d'inspection permissive de `DocumentGpx` : variantes de noms de champs tolérées par le CASE. */
type DocumentGpxInspecte = DocumentGpx & {
  readonly trk?: unknown;
};

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — jeu de référence. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx/aller-retour-roche-ecrite.json",
);

/** Données CASE — plafond de points (non atteint). */
const PLAFOND_POINTS = 500;

/**
 * Données CASE — positions UTM locales (m Est, Nord ; stockées WGS 84 dans le jeu) :
 * r1 (0, 0) ; r2 (200, 150) ; r3 (350, 400) ; r4 (500, 700) — demi-tour = r4.
 * Assertions de position : lat/lon du jeu, sans arrondi (revue CASE).
 */

/** Résultat attendu — ordre aller puis retour, demi-tour r4 non dupliqué. */
const ORDRE_POINTS = Object.freeze([
  "r1",
  "r2",
  "r3",
  "r4",
  "r3",
  "r2",
  "r1",
] as const);

type PointJeu = {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
};

type JeuGpx08 = {
  readonly contexte: ContexteDocumentGpx;
  readonly attendu: {
    readonly nombreTraces: number;
    readonly nombreSegments: number;
    readonly points: readonly PointJeu[];
  };
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function chargerJeu(): JeuGpx08 {
  const brut = JSON.parse(fs.readFileSync(CHEMIN_JEU, "utf8")) as JeuGpx08;
  return gelerProfond(brut);
}

function latDe(point: PointTraceGpx): number {
  return point.lat ?? point.latitude;
}

function lonDe(point: PointTraceGpx): number {
  return point.lon ?? point.longitude ?? point.lng;
}

function tracesEtSegments(document: DocumentGpxInspecte): {
  readonly traces: readonly unknown[];
  readonly segments: readonly unknown[];
  readonly points: readonly PointTraceGpx[];
} {
  const traces = document.traces ?? document.trk ?? [];
  const premiere = traces[0] as
    | {
        segments?: readonly {
          points?: readonly PointTraceGpx[];
          trkpt?: readonly PointTraceGpx[];
        }[];
        trkseg?: readonly {
          points?: readonly PointTraceGpx[];
          trkpt?: readonly PointTraceGpx[];
        }[];
      }
    | undefined;
  const segments = premiere?.segments ?? premiere?.trkseg ?? [];
  const premierSegment = segments[0];
  const points = premierSegment?.points ?? premierSegment?.trkpt ?? [];
  return { traces, segments, points };
}

describe("CASE-GPX-08 — aller-retour un segment fin au départ", () => {
  it("test_CASE_GPX_08_aller_retour_un_segment_fin_au_depart", () => {
    const jeu = chargerJeu();

    const contexte = gelerProfond({
      ...jeu.contexte,
      typeSortie:
        (jeu.contexte as { typeSortie?: string }).typeSortie ??
        TYPE_SORTIE_ALLER_RETOUR,
      parametres: gelerProfond({
        ...((jeu.contexte as { parametres?: Record<string, unknown> })
          .parametres ?? {}),
        plafondPoints: PLAFOND_POINTS,
      }),
    }) as ContexteDocumentGpx;

    expect(Object.isFrozen(contexte)).toBe(true);

    const document = construireDocumentGpx(contexte);
    const { traces, segments, points } = tracesEtSegments(
      document as unknown as Parameters<typeof tracesEtSegments>[0],
    );

    // Une seule trace, un seul segment (pas un segment/trace par sens).
    expect(jeu.attendu.nombreTraces).toBe(1);
    expect(jeu.attendu.nombreSegments).toBe(1);
    expect(traces.length, "nombre de traces (trk)").toBe(1);
    expect(segments.length, "nombre de segments (trkseg)").toBe(1);

    // 7 points : 2 × 4 − 1 (demi-tour r4 non dupliqué).
    expect(points.length).toBe(7);
    expect(jeu.attendu.points.length).toBe(7);
    expect(ORDRE_POINTS.length).toBe(7);

    // Ordre complet aller puis retour.
    for (let i = 0; i < ORDRE_POINTS.length; i += 1) {
      const id = ORDRE_POINTS[i]!;
      const attendu = jeu.attendu.points[i]!;
      expect(attendu.id, `id attendu à l'index ${i}`).toBe(id);

      const obtenu = points[i]!;
      expect(latDe(obtenu), `lat point ${id} index ${i}`).toBe(attendu.lat);
      expect(lonDe(obtenu), `lon point ${id} index ${i}`).toBe(attendu.lon);
    }

    // Dernier point = premier (retour au départ), sans arrondi.
    const premier = points[0]!;
    const dernier = points[6]!;
    expect(latDe(dernier)).toBe(latDe(premier));
    expect(lonDe(dernier)).toBe(lonDe(premier));
    expect(latDe(dernier)).toBe(jeu.attendu.points[0]!.lat);
    expect(lonDe(dernier)).toBe(jeu.attendu.points[0]!.lon);

    // Demi-tour r4 une seule occurrence (non dupliqué au retournement).
    const r4 = jeu.attendu.points[3]!;
    expect(r4.id).toBe("r4");
    const occurrencesR4 = points.filter(
      (p) => latDe(p) === r4.lat && lonDe(p) === r4.lon,
    ).length;
    expect(occurrencesR4, "occurrences du demi-tour r4").toBe(1);
  });
});
