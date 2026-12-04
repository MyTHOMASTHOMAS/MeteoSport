/**
 * CASE-GPX-09 — Altitude du référentiel sur chaque point, jamais supposée
 * (SPEC-GPX-02 AC-3, REQ-011, SPEC-CALC-01 cas limite 5, ADR-010, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (jeux de référence) — ADR-011 pts 1, 2 bis, 7, 15 :
 * lit le jeu, appelle le moteur du document GPX, sans base ni réseau.
 * Hors portée : conformité XSD point sans altitude (`CASE-GPX-16`), refus
 * à l'import (`SPEC-REF-04` AC-7), altitudes des points d'eau.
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
  "server/tests/jeux-reference/gpx/point-sans-altitude.json",
);

/** Données CASE — altitudes du référentiel (mètres), sans arrondi. */
const ALT_P1 = 1203.4;
const ALT_P2 = 1251.0;
/** p3 : absente du référentiel. */
const ALT_P4 = 1348.7;
const ALT_P5 = 1402.2;

/** Résultat attendu — altitude interpolée interdite pour p3. */
const ALT_INTERPOLEE_INTERDITE = 1299.85;

/** Résultat attendu — altitude nulle interdite. */
const ALT_NULLE_INTERDITE = 0;

type PointJeu = {
  readonly id: string;
  readonly lat: number;
  readonly lon: number;
  /** Absente ou `null` / `undefined` si le référentiel ne fournit pas d'altitude. */
  readonly ele?: number | null;
  readonly altitude?: number | null;
};

type JeuGpx09 = {
  readonly contexte: ContexteDocumentGpx;
  readonly attendu: {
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

function chargerJeu(): JeuGpx09 {
  const brut = JSON.parse(fs.readFileSync(CHEMIN_JEU, "utf8")) as JeuGpx09;
  return gelerProfond(brut) as JeuGpx09;
}

function pointsDeLaTrace(document: DocumentGpxInspecte): readonly PointTraceGpx[] {
  const traces = document.traces ?? document.trk ?? [];
  expect(traces.length, "nombre de traces").toBeGreaterThanOrEqual(1);
  const premiere = traces[0] as {
    segments?: readonly {
      points?: readonly PointTraceGpx[];
      trkpt?: readonly PointTraceGpx[];
    }[];
    trkseg?: readonly {
      points?: readonly PointTraceGpx[];
      trkpt?: readonly PointTraceGpx[];
    }[];
  };
  const segments = premiere.segments ?? premiere.trkseg ?? [];
  expect(segments.length, "nombre de segments").toBeGreaterThanOrEqual(1);
  return segments[0]!.points ?? segments[0]!.trkpt ?? [];
}

/**
 * Lit le champ d'altitude du modèle objet GPX (`ele` / `altitude`).
 * Distingue « champ absent » de « valeur présente » (y compris 0).
 */
function champAltitude(point: PointTraceGpx): {
  readonly present: boolean;
  readonly valeur: number | null | undefined;
} {
  const cleEle = Object.prototype.hasOwnProperty.call(point, "ele");
  const cleAltitude = Object.prototype.hasOwnProperty.call(point, "altitude");
  if (cleEle) {
    return { present: true, valeur: point.ele as number | null | undefined };
  }
  if (cleAltitude) {
    return {
      present: true,
      valeur: point.altitude as number | null | undefined,
    };
  }
  return { present: false, valeur: undefined };
}

describe("CASE-GPX-09 — altitude du référentiel jamais supposée", () => {
  it("test_CASE_GPX_09_altitude_du_referentiel_jamais_supposee", () => {
    const jeu = chargerJeu();

    const contexte = gelerProfond({
      ...jeu.contexte,
      typeSortie:
        (jeu.contexte as { typeSortie?: string }).typeSortie ??
        TYPE_SORTIE_ALLER_SIMPLE,
    }) as ContexteDocumentGpx;

    expect(Object.isFrozen(contexte)).toBe(true);

    const document = construireDocumentGpx(contexte);
    const points = pointsDeLaTrace((document) as unknown as Parameters<typeof pointsDeLaTrace>[0]);

    expect(points.length).toBe(5);
    expect(jeu.attendu.points.length).toBe(5);

    const [p1, p2, p3, p4, p5] = points;
    const ids = jeu.attendu.points.map((p) => p.id);
    expect(ids).toEqual(["p1", "p2", "p3", "p4", "p5"]);

    // p1, p2, p4, p5 : altitude exacte du référentiel (sans arrondi).
    const altP1 = champAltitude(p1!);
    expect(altP1.present).toBe(true);
    expect(altP1.valeur).toBe(ALT_P1);

    const altP2 = champAltitude(p2!);
    expect(altP2.present).toBe(true);
    expect(altP2.valeur).toBe(ALT_P2);

    const altP4 = champAltitude(p4!);
    expect(altP4.present).toBe(true);
    expect(altP4.valeur).toBe(ALT_P4);

    const altP5 = champAltitude(p5!);
    expect(altP5.present).toBe(true);
    expect(altP5.valeur).toBe(ALT_P5);

    // p3 : aucune altitude — champ absent (pas seulement vide / null / 0).
    const altP3 = champAltitude(p3!);
    expect(
      altP3.present,
      "p3 ne doit pas porter de champ d'altitude (ele absent)",
    ).toBe(false);

    // Aucun point avec 0 m ou l'interpolation (1 251,0 + 1 348,7) / 2.
    for (const point of points) {
      const alt = champAltitude(point);
      if (!alt.present) {
        continue;
      }
      expect(alt.valeur).not.toBe(ALT_NULLE_INTERDITE);
      expect(alt.valeur).not.toBe(ALT_INTERPOLEE_INTERDITE);
    }

    const avecAltitude = points.filter((p) => champAltitude(p).present);
    const sansAltitude = points.filter((p) => !champAltitude(p).present);
    expect(avecAltitude.length).toBe(4);
    expect(sansAltitude.length).toBe(1);
  });
});
