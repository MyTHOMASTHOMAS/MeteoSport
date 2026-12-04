/**
 * CASE-GPX-07 — Trace unique continue suivant le tracé validé sentier par
 * sentier, sans tronçon hors référentiel ni segment vers un lieu saisi
 * (SPEC-GPX-02 AC-1, REQ-011, R-01, ADR-010, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (jeux de référence) — ADR-011 pts 1, 2 bis, 7, 15 :
 * lit le jeu, appelle le moteur du document GPX, sans base ni réseau.
 * Hors portée : aller-retour (`CASE-GPX-08`), altitudes (`CASE-GPX-09`),
 * simplification au-delà du plafond (`CASE-GPX-19`), export session
 * (`CASE-GPX-01`), calcul d'itinéraire (`TRAIL`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `construireDocumentGpx` ← `server/src/domain/gpx/index.js`
 *   (SRV-DOM-029 → SRV-DOM-028 gpx-document.engine, signature-server-domain.md)
 * - types de modèle document / contexte ← même index gpx/
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← `@meteosport/shared/constants/trail.constants.js`
 *   (SHD-CST-004, signature-shared.md)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

import {
  construireDocumentGpx,
  type ContexteDocumentGpx,
  type PointTraceGpx,
} from "../../../src/domain/gpx/index.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — jeu de référence. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx/aller-simple-deux-sentiers.json",
);

/** Données CASE — plafond de points (non atteint). */
const PLAFOND_POINTS = 500;

/** Données CASE — positions UTM locales (m Est, Nord) pour assertions métriques. */
const UTM = Object.freeze({
  a1: Object.freeze({ est: 0, nord: 0 }),
  a2: Object.freeze({ est: 150, nord: 40 }),
  a3: Object.freeze({ est: 300, nord: 0 }),
  c2: Object.freeze({ est: 450, nord: 60 }),
  c1: Object.freeze({ est: 600, nord: 0 }),
  d0: Object.freeze({ est: 75, nord: 20 }),
  /** « La Possession », 1 200 m à l'ouest de a1 — hors référentiel. */
  possession: Object.freeze({ est: -1200, nord: 0 }),
});

/** Résultat attendu — ordre situation 1 (S1 à l'endroit, S2 à l'envers, J1 non dupliqué). */
const ORDRE_SITUATION_1 = Object.freeze([
  "a1",
  "a2",
  "a3",
  "c2",
  "c1",
] as const);

/** Résultat attendu — ordre situation 2 (départ projeté d0, a1 absent). */
const ORDRE_SITUATION_2 = Object.freeze([
  "d0",
  "a2",
  "a3",
  "c2",
  "c1",
] as const);

/** Tolérance métrique pour d0 sur le segment a1–a2 (revue CASE). */
const TOLERANCE_DISTANCE_D0_M = 0.01;

type PointUtm = { readonly est: number; readonly nord: number };

type PointJeu = {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  readonly est?: number;
  readonly nord?: number;
};

type JeuGpx07 = {
  readonly contexte: ContexteDocumentGpx;
  readonly attendu: {
    readonly nombreTraces: number;
    readonly nombreSegments: number;
    readonly points: readonly PointJeu[];
  };
  readonly contexteDepartProjete: ContexteDocumentGpx;
  readonly attenduDepartProjete: {
    readonly nombreTraces?: number;
    readonly nombreSegments?: number;
    readonly points: readonly PointJeu[];
  };
  /** Point du lieu saisi « La Possession » — ne doit jamais figurer dans la trace. */
  readonly lieuSaisi?: PointJeu;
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

function chargerJeu(): JeuGpx07 {
  const brut = JSON.parse(fs.readFileSync(CHEMIN_JEU, "utf8")) as JeuGpx07;
  return gelerProfond(brut);
}

/**
 * Vue d'inspection permissive de la production GPX : traces / segments /
 * points sous leurs noms GPX (`trk`, `trkseg`, `trkpt`) ou applicatifs.
 */
type SegmentInspecte = {
  readonly points?: readonly PointTraceGpx[];
  readonly trkpt?: readonly PointTraceGpx[];
};
type TraceInspectee = {
  readonly segments?: readonly SegmentInspecte[];
  readonly trkseg?: readonly SegmentInspecte[];
};
type DocumentInspecte = {
  readonly traces?: readonly TraceInspectee[];
  readonly trk?: readonly TraceInspectee[];
};

function pointsDeLaTrace(production: unknown): readonly PointTraceGpx[] {
  const document = production as DocumentInspecte;
  const traces = document.traces ?? document.trk ?? [];
  expect(traces.length, "nombre de traces (trk)").toBe(1);
  const segments = traces[0]!.segments ?? traces[0]!.trkseg ?? [];
  expect(segments.length, "nombre de segments (trkseg)").toBe(1);
  return segments[0]!.points ?? segments[0]!.trkpt ?? [];
}

function distancePointSegmentMetres(
  p: PointUtm,
  a: PointUtm,
  b: PointUtm,
): number {
  const abEst = b.est - a.est;
  const abNord = b.nord - a.nord;
  const apEst = p.est - a.est;
  const apNord = p.nord - a.nord;
  const ab2 = abEst * abEst + abNord * abNord;
  if (ab2 === 0) {
    return Math.hypot(apEst, apNord);
  }
  const t = Math.max(0, Math.min(1, (apEst * abEst + apNord * abNord) / ab2));
  const projEst = a.est + t * abEst;
  const projNord = a.nord + t * abNord;
  return Math.hypot(p.est - projEst, p.nord - projNord);
}

function utmDuPoint(
  point: PointTraceGpx,
  attendu: PointJeu,
  repli: PointUtm,
): PointUtm {
  if (typeof point.est === "number" && typeof point.nord === "number") {
    return { est: point.est, nord: point.nord };
  }
  if (typeof attendu.est === "number" && typeof attendu.nord === "number") {
    return { est: attendu.est, nord: attendu.nord };
  }
  return repli;
}

function assertPositionsExactes(
  obtenus: readonly PointTraceGpx[],
  attendus: readonly PointJeu[],
  ordreIds: readonly string[],
): void {
  expect(obtenus.length, "nombre de points de la trace").toBe(ordreIds.length);
  expect(attendus.length, "points attendus du jeu").toBe(ordreIds.length);

  for (let i = 0; i < ordreIds.length; i += 1) {
    const id = ordreIds[i]!;
    const attendu = attendus[i]!;
    expect(attendu.id, `id attendu à l'index ${i}`).toBe(id);

    const obtenu = obtenus[i]!;
    const lat = obtenu.lat ?? obtenu.latitude;
    const lon = obtenu.lon ?? obtenu.longitude ?? obtenu.lng;

    expect(lat, `lat point ${id}`).toBe(attendu.lat);
    expect(lon, `lon point ${id}`).toBe(attendu.lon);
  }
}

function assertAucunPointHorsReferentiel(
  obtenus: readonly PointTraceGpx[],
  pointsReferentiel: readonly PointJeu[],
  lieuSaisi: PointJeu | undefined,
): void {
  for (const obtenu of obtenus) {
    const lat = obtenu.lat ?? obtenu.latitude;
    const lon = obtenu.lon ?? obtenu.longitude ?? obtenu.lng;

    if (lieuSaisi !== undefined) {
      expect(
        lat === lieuSaisi.lat && lon === lieuSaisi.lon,
        "aucun point du lieu saisi « La Possession » en tête ni dans la trace",
      ).toBe(false);
    }

    const surReferentiel = pointsReferentiel.some(
      (ref) => ref.lat === lat && ref.lon === lon,
    );
    const estD0SurArete =
      typeof obtenu.est === "number" &&
      typeof obtenu.nord === "number" &&
      distancePointSegmentMetres(
        { est: obtenu.est, nord: obtenu.nord },
        UTM.a1,
        UTM.a2,
      ) <= TOLERANCE_DISTANCE_D0_M;

    expect(
      surReferentiel || estD0SurArete,
      "chaque point doit être sur la géométrie de S1 ou S2",
    ).toBe(true);
  }
}

describe("CASE-GPX-07 — trace suit tracé validé sans tronçon inventé", () => {
  it("test_CASE_GPX_07_trace_suit_trace_valide_sans_troncon_invente", () => {
    const jeu = chargerJeu();

    // --- Situation 1 : départ sur a1, lieu saisi à 1 200 m, S2 en sens inverse ---
    const contexte1 = gelerProfond({
      ...jeu.contexte,
      typeSortie:
        (jeu.contexte as { typeSortie?: string }).typeSortie ??
        TYPE_SORTIE_ALLER_SIMPLE,
      parametres: gelerProfond({
        ...((jeu.contexte as { parametres?: Record<string, unknown> })
          .parametres ?? {}),
        plafondPoints: PLAFOND_POINTS,
      }),
    }) as ContexteDocumentGpx;

    expect(Object.isFrozen(contexte1)).toBe(true);

    const document1 = construireDocumentGpx(contexte1);
    const points1 = pointsDeLaTrace(document1);

    expect(jeu.attendu.nombreTraces).toBe(1);
    expect(jeu.attendu.nombreSegments).toBe(1);
    expect(points1.length).toBe(5);

    assertPositionsExactes(points1, jeu.attendu.points, ORDRE_SITUATION_1);

    // J1 (a3) non dupliqué : exactement 5 points, a3 une seule fois dans l'ordre.
    // Comparaison sur (lat, lon) : a1, a3 et c1 partagent la même latitude.
    const a3 = jeu.attendu.points[2]!;
    expect(
      points1.filter(
        (p) =>
          (p.lat ?? p.latitude) === a3.lat &&
          (p.lon ?? p.longitude ?? p.lng) === a3.lon,
      ).length,
    ).toBe(1);

    // Sens de S2 respecté : c2 puis c1 (pas c1 puis c2).
    const lonC2 = jeu.attendu.points[3]!.lon;
    const lonC1 = jeu.attendu.points[4]!.lon;
    const lonAvantDernier =
      points1[3]!.lon ?? points1[3]!.longitude ?? points1[3]!.lng;
    const lonDernier =
      points1[4]!.lon ?? points1[4]!.longitude ?? points1[4]!.lng;
    expect(lonAvantDernier).toBe(lonC2);
    expect(lonDernier).toBe(lonC1);
    expect(lonAvantDernier).not.toBe(lonC1);

    const refsS1S2 = jeu.attendu.points;
    assertAucunPointHorsReferentiel(points1, refsS1S2, jeu.lieuSaisi);

    // Premier point = a1 (départ sur le référentiel, pas au lieu saisi).
    expect(points1[0]!.lat ?? points1[0]!.latitude).toBe(
      jeu.attendu.points[0]!.lat,
    );
    if (jeu.lieuSaisi !== undefined) {
      // Le lieu saisi est à la même latitude que a1 (1 200 m plein ouest) :
      // la différence se lit sur la longitude.
      expect(
        points1[0]!.lon ?? points1[0]!.longitude ?? points1[0]!.lng,
      ).not.toBe(jeu.lieuSaisi.lon);
    }

    // --- Situation 2 : même tracé, départ projeté d0 au milieu de a1–a2 ---
    const contexte2 = gelerProfond({
      ...jeu.contexteDepartProjete,
      typeSortie:
        (jeu.contexteDepartProjete as { typeSortie?: string }).typeSortie ??
        TYPE_SORTIE_ALLER_SIMPLE,
      parametres: gelerProfond({
        ...((
          jeu.contexteDepartProjete as {
            parametres?: Record<string, unknown>;
          }
        ).parametres ?? {}),
        plafondPoints: PLAFOND_POINTS,
      }),
    }) as ContexteDocumentGpx;

    expect(Object.isFrozen(contexte2)).toBe(true);

    const document2 = construireDocumentGpx(contexte2);
    const points2 = pointsDeLaTrace(document2);

    expect(points2.length).toBe(5);
    assertPositionsExactes(
      points2,
      jeu.attenduDepartProjete.points,
      ORDRE_SITUATION_2,
    );

    // d0 sur le segment a1–a2 à 0,01 m près (revue CASE) ; a1 absent.
    const d0Obtenu = points2[0]!;
    const d0Attendu = jeu.attenduDepartProjete.points[0]!;
    expect(d0Attendu.id).toBe("d0");

    const d0Utm = utmDuPoint(d0Obtenu, d0Attendu, UTM.d0);
    const distanceD0 = distancePointSegmentMetres(d0Utm, UTM.a1, UTM.a2);
    expect(distanceD0).toBeLessThanOrEqual(TOLERANCE_DISTANCE_D0_M);

    const a1Attendu = jeu.attendu.points[0]!;
    const a1Present = points2.some((p) => {
      const lat = p.lat ?? p.latitude;
      const lon = p.lon ?? p.longitude ?? p.lng;
      return lat === a1Attendu.lat && lon === a1Attendu.lon;
    });
    expect(
      a1Present,
      "a1 n'appartient pas à la trace (départ projeté d0)",
    ).toBe(false);

    const refsAvecD0 = [
      ...jeu.attendu.points.filter((p) => p.id !== "a1"),
      d0Attendu,
    ];
    assertAucunPointHorsReferentiel(points2, refsAvecD0, jeu.lieuSaisi);
  });
});
