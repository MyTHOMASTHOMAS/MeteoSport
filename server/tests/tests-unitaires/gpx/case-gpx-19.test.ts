/**
 * CASE-GPX-19 — Simplification sous le plafond de points, points clés
 * conservés (SPEC-GPX-03 AC-4, REQ-110, REQ-115, R-01, ADR-010 pts 8–11,
 * ADR-011 pts 2 bis, 7, 15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (jeux de référence) — moteur `simplifierTrace` seul,
 * paramètres injectés, sans base ni réseau ni journal service.
 * Hors portée : XSD (`CASE-GPX-16`), journalisation service (`ADR-010` pt 11),
 * valeurs finales appareil (`CASE-GPX-18`).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `simplifierTrace` ← `server/src/domain/gpx/index.js`
 *   (SRV-DOM-029 → SRV-DOM-027 track-simplification.engine,
 *   signature-server-domain.md)
 * - types résultat / entrée simplification ← même index gpx/
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← `@meteosport/shared/constants/trail.constants.js` (SHD-CST-004,
 *   signature-shared.md)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  simplifierTrace,
  type ContexteSimplificationGpx,
  type PointTraceGpx,
  type ResultatSimplificationGpx,
} from "../../../src/domain/gpx/index.js";

const RACINE_PROJET = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../..",
);

/** Données CASE — jeu de référence. */
const CHEMIN_JEU = path.join(
  RACINE_PROJET,
  "server/tests/jeux-reference/gpx/simplification-deux-sentiers.json",
);

/** Données CASE — tolérances (hypothèses spec, passées en paramètres). */
const TOLERANCE_ECART_M = 10;
const TOLERANCE_DISTANCE_PCT = 2;

/** Revue CASE — comparaisons de longueur. */
const TOLERANCE_LONGUEUR_M = 0.01;

/** Données CASE — positions UTM 40 Sud (m Est, Nord). */
const UTM = Object.freeze({
  P0: Object.freeze({ est: 0, nord: 0 }),
  P1: Object.freeze({ est: 100, nord: 3 }),
  P2: Object.freeze({ est: 200, nord: -2 }),
  P3: Object.freeze({ est: 300, nord: 4 }),
  J: Object.freeze({ est: 400, nord: 0 }),
  Q1: Object.freeze({ est: 500, nord: 19 }),
  Q2: Object.freeze({ est: 600, nord: 40 }),
  Q3: Object.freeze({ est: 700, nord: 21 }),
  A: Object.freeze({ est: 800, nord: 0 }),
  E: Object.freeze({ est: 300, nord: 15 }),
  L0: Object.freeze({ est: 0, nord: 0 }),
  L1: Object.freeze({ est: 10, nord: 9 }),
  L2: Object.freeze({ est: 20, nord: 0 }),
  L3: Object.freeze({ est: 30, nord: 9 }),
  L4: Object.freeze({ est: 40, nord: 0 }),
  L5: Object.freeze({ est: 50, nord: 9 }),
  L6: Object.freeze({ est: 60, nord: 0 }),
  L7: Object.freeze({ est: 70, nord: 9 }),
  L8: Object.freeze({ est: 80, nord: 0 }),
});

/** Résultat attendu — listes exactes de points (ids). */
const TRACE_CAS_1 = Object.freeze(["P0", "J", "Q2", "A"] as const);
const TRACE_CAS_2 = Object.freeze(["P0", "J", "A"] as const);
const TRACE_CAS_3 = Object.freeze([
  "P0",
  "J",
  "Q2",
  "A",
  "Q2",
  "J",
  "P0",
] as const);
const TRACE_CAS_4 = Object.freeze(["P0", "A"] as const);
const TRACE_CAS_5 = Object.freeze([
  "P0",
  "P1",
  "P2",
  "P3",
  "J",
  "Q1",
  "Q2",
  "Q3",
  "A",
] as const);
const TRACE_CAS_6 = Object.freeze(["L0", "L8"] as const);

/** Résultat attendu — longueurs cas 1 (m). */
const LONGUEUR_ORIGINE_M = 808.37;
const LONGUEUR_CAS_1_M = 807.92;
const ECART_DISTANCE_CAS_1_PCT = 0.06;

/** Résultat attendu — écarts maximaux effectifs (m). */
const ECART_MAX_CAS_1_M = 4;
const ECART_MAX_CAS_2_M = 40;
const ECART_MAX_CAS_4_M = 40;
const ECART_MAX_CAS_6_M = 9;
const ECART_DISTANCE_CAS_6_PCT = 25.67;

type PointUtm = { readonly est: number; readonly nord: number };

type JeuGpx19 = {
  readonly contexteAllerSimple: ContexteSimplificationGpx;
  readonly contexteLacets: ContexteSimplificationGpx;
  readonly pointEauE?: { readonly id: string; readonly est: number; readonly nord: number };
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

function chargerJeu(): JeuGpx19 {
  const brut = JSON.parse(fs.readFileSync(CHEMIN_JEU, "utf8")) as JeuGpx19;
  return gelerProfond(brut) as JeuGpx19;
}

function avecParametres(
  base: ContexteSimplificationGpx,
  plafondPoints: number,
  typeSortie: string,
): ContexteSimplificationGpx {
  const parametresExistants =
    (base as { parametres?: Record<string, unknown> }).parametres ?? {};
  return gelerProfond({
    ...base,
    typeSortie,
    parametres: gelerProfond({
      ...parametresExistants,
      plafondPoints,
      toleranceEcartM: TOLERANCE_ECART_M,
      toleranceDistancePct: TOLERANCE_DISTANCE_PCT,
    }),
  }) as ContexteSimplificationGpx;
}

function idsTrace(resultat: ResultatSimplificationGpx): readonly string[] {
  const points =
    resultat.points ??
    resultat.trace ??
    (resultat as { trkpt?: readonly PointTraceGpx[] }).trkpt ??
    [];
  return points.map((p, i) => {
    const id = (p as { id?: string }).id;
    if (typeof id === "string" && id.length > 0) {
      return id;
    }
    return `idx:${i}`;
  });
}

function pointEauE(
  resultat: ResultatSimplificationGpx,
): PointUtm | undefined {
  const liste =
    resultat.pointsEau ??
    (resultat as { waypoints?: readonly PointTraceGpx[] }).waypoints ??
    [];
  const e = liste.find(
    (p) =>
      (p as { id?: string }).id === "E" ||
      ((p as { est?: number }).est === UTM.E.est &&
        (p as { nord?: number }).nord === UTM.E.nord),
  );
  if (!e) {
    return undefined;
  }
  const est = (e as { est?: number }).est;
  const nord = (e as { nord?: number }).nord;
  if (typeof est !== "number" || typeof nord !== "number") {
    return undefined;
  }
  return { est, nord };
}

function ecartMaximalM(resultat: ResultatSimplificationGpx): number {
  const v =
    resultat.ecartMaximalEffectifM ??
    resultat.ecartMaximalM ??
    (resultat as { ecartMaximal?: number }).ecartMaximal;
  expect(typeof v === "number", "écart maximal effectif numérique").toBe(true);
  return v as number;
}

function ecartDistancePct(resultat: ResultatSimplificationGpx): number {
  const v =
    resultat.ecartDistancePct ??
    (resultat as { ecartDistance?: number }).ecartDistance;
  expect(typeof v === "number", "écart de distance numérique").toBe(true);
  return v as number;
}

function depassementEcart(resultat: ResultatSimplificationGpx): boolean {
  if (typeof resultat.depassementEcart === "boolean") {
    return resultat.depassementEcart;
  }
  const ind = resultat.indicateursDepassement as
    | { ecart?: boolean; distance?: boolean }
    | undefined;
  if (ind && typeof ind.ecart === "boolean") {
    return ind.ecart;
  }
  return ecartMaximalM(resultat) > TOLERANCE_ECART_M;
}

function depassementDistance(resultat: ResultatSimplificationGpx): boolean {
  if (typeof resultat.depassementDistance === "boolean") {
    return resultat.depassementDistance;
  }
  const ind = resultat.indicateursDepassement as
    | { ecart?: boolean; distance?: boolean }
    | undefined;
  if (ind && typeof ind.distance === "boolean") {
    return ind.distance;
  }
  return ecartDistancePct(resultat) > TOLERANCE_DISTANCE_PCT;
}

function longueurSimplifieeM(resultat: ResultatSimplificationGpx): number {
  const v =
    resultat.longueurSimplifieeM ??
    (resultat as { longueurM?: number }).longueurM;
  if (typeof v === "number") {
    return v;
  }
  // Repli : somme des segments UTM des points conservés (ids connus).
  const ids = idsTrace(resultat);
  let total = 0;
  for (let i = 1; i < ids.length; i += 1) {
    const a = UTM[ids[i - 1] as keyof typeof UTM] as PointUtm | undefined;
    const b = UTM[ids[i] as keyof typeof UTM] as PointUtm | undefined;
    expect(a && b, `UTM connu pour ${ids[i - 1]}→${ids[i]}`).toBeTruthy();
    total += Math.hypot(b!.est - a!.est, b!.nord - a!.nord);
  }
  return total;
}

function assertIdsExactes(
  obtenus: readonly string[],
  attendus: readonly string[],
  libelle: string,
): void {
  expect(obtenus, libelle).toEqual([...attendus]);
}

describe("CASE-GPX-19 — simplification sous plafond, points clés", () => {
  it("test_CASE_GPX_19_simplification_sous_plafond_points_cles_conserves", () => {
    const jeu = chargerJeu();
    expect(Object.isFrozen(jeu)).toBe(true);

    const cas = Object.freeze([
      Object.freeze({
        n: 1,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        plafond: 7,
        ids: TRACE_CAS_1,
        depassementEcart: false,
        depassementDistance: false,
        base: "aller",
      }),
      Object.freeze({
        n: 2,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        plafond: 3,
        ids: TRACE_CAS_2,
        depassementEcart: true,
        depassementDistance: false,
        base: "aller",
      }),
      Object.freeze({
        n: 3,
        typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        plafond: 7,
        ids: TRACE_CAS_3,
        depassementEcart: false,
        depassementDistance: false,
        base: "aller",
      }),
      Object.freeze({
        n: 4,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        plafond: 2,
        ids: TRACE_CAS_4,
        depassementEcart: true,
        depassementDistance: false,
        base: "aller",
      }),
      Object.freeze({
        n: 5,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        plafond: 9,
        ids: TRACE_CAS_5,
        depassementEcart: false,
        depassementDistance: false,
        base: "aller",
      }),
      Object.freeze({
        n: 6,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        plafond: 7,
        ids: TRACE_CAS_6,
        depassementEcart: false,
        depassementDistance: true,
        base: "lacets",
      }),
    ] as const);

    const resultats: ResultatSimplificationGpx[] = [];

    for (const c of cas) {
      const base =
        c.base === "lacets" ? jeu.contexteLacets : jeu.contexteAllerSimple;
      const contexte = avecParametres(base, c.plafond, c.typeSortie);
      expect(Object.isFrozen(contexte)).toBe(true);

      // Plafond et tolérances passés en paramètres (pas codés dans le moteur).
      expect(
        (contexte as { parametres: { plafondPoints: number } }).parametres
          .plafondPoints,
      ).toBe(c.plafond);
      expect(
        (contexte as { parametres: { toleranceEcartM: number } }).parametres
          .toleranceEcartM,
      ).toBe(TOLERANCE_ECART_M);
      expect(
        (contexte as { parametres: { toleranceDistancePct: number } })
          .parametres.toleranceDistancePct,
      ).toBe(TOLERANCE_DISTANCE_PCT);

      const resultat = simplifierTrace(contexte);
      resultats.push(resultat);

      // Trace exacte (liste d'ids), pas seulement le nombre.
      assertIdsExactes(idsTrace(resultat), c.ids, `cas ${c.n} ids`);

      // Indicateurs de dépassement (écart / distance).
      expect(
        depassementEcart(resultat),
        `cas ${c.n} dépassement écart`,
      ).toBe(c.depassementEcart);
      expect(
        depassementDistance(resultat),
        `cas ${c.n} dépassement distance`,
      ).toBe(c.depassementDistance);

      // Trace toujours remise (cas 6 : production non bloquée).
      expect(idsTrace(resultat).length, `cas ${c.n} trace remise`).toBeGreaterThan(
        0,
      );
    }

    // Position de E inchangée dans les cinq premiers cas.
    for (let i = 0; i < 5; i += 1) {
      const e = pointEauE(resultats[i]!);
      expect(e, `cas ${i + 1} point d'eau E présent`).toBeDefined();
      expect(e!.est).toBe(UTM.E.est);
      expect(e!.nord).toBe(UTM.E.nord);
    }

    // Cas 1 — longueurs et écarts (tolérance 0,01 m).
    const r1 = resultats[0]!;
    expect(Math.abs(longueurSimplifieeM(r1) - LONGUEUR_CAS_1_M)).toBeLessThanOrEqual(
      TOLERANCE_LONGUEUR_M,
    );
    expect(ecartMaximalM(r1)).toBeCloseTo(ECART_MAX_CAS_1_M, 2);
    expect(ecartDistancePct(r1)).toBeCloseTo(ECART_DISTANCE_CAS_1_PCT, 2);
    // Longueur d'origine documentée (contrôle de cohérence du jeu).
    expect(LONGUEUR_ORIGINE_M).toBeCloseTo(808.37, 2);

    // Cas 2 / 4 — écart maximal 40 m.
    expect(ecartMaximalM(resultats[1]!)).toBeCloseTo(ECART_MAX_CAS_2_M, 2);
    expect(ecartMaximalM(resultats[3]!)).toBeCloseTo(ECART_MAX_CAS_4_M, 2);

    // Cas 3 — demi-tour A non dupliqué (une seule occurrence).
    expect(idsTrace(resultats[2]!).filter((id) => id === "A")).toHaveLength(1);

    // Cas 5 — aucune simplification à égalité plafond (9 ≯ 9).
    expect(idsTrace(resultats[4]!)).toHaveLength(9);

    // Cas 6 — lacets : écart ≤ 10 m, distance > 2 %, trace L0–L8 remise.
    const r6 = resultats[5]!;
    expect(ecartMaximalM(r6)).toBeCloseTo(ECART_MAX_CAS_6_M, 2);
    expect(ecartMaximalM(r6)).toBeLessThanOrEqual(TOLERANCE_ECART_M);
    expect(ecartDistancePct(r6)).toBeCloseTo(ECART_DISTANCE_CAS_6_PCT, 2);
    expect(depassementDistance(r6)).toBe(true);
    expect(depassementEcart(r6)).toBe(false);

    // Déterminisme : cas 1 simplifié une seconde fois → identique.
    const contexte1bis = avecParametres(
      jeu.contexteAllerSimple,
      7,
      TYPE_SORTIE_ALLER_SIMPLE,
    );
    const r1bis = simplifierTrace(contexte1bis);
    expect(idsTrace(r1bis)).toEqual(idsTrace(r1));
    expect(ecartMaximalM(r1bis)).toBe(ecartMaximalM(r1));
    expect(ecartDistancePct(r1bis)).toBe(ecartDistancePct(r1));
  });
});
