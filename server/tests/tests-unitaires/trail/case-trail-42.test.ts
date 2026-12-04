/**
 * CASE-TRAIL-42 — Suggestion par distance la plus proche du milieu
 * (SPEC-TRAIL-04 AC-7, cas limite 5 ; REQ-010 ; P-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Deux réseaux indépendants.
 *
 * Frontière : longueur dans la plage / AR → TRAIL-14 ; aucune trace →
 * TRAIL-17 ; choix par niveau → TRAIL-51 ; plus court départ→arrivée →
 * TRAIL-57 ; état des sentiers → TRAIL-44.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `suggererTrace` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-044 route-suggestion ;
 *   `signature-server-domain.md`)
 * - Types graphe / trace ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `MODE_RECHERCHE_DISTANCE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  MODE_RECHERCHE_DISTANCE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  suggererTrace,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type SentierReferentiel,
  type TraceSuggeree,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";
const ID_F = "F";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";

const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const DISTANCE_MIN_KM = 40;
const DISTANCE_MAX_KM = 50;
const MILIEU_PLAGE_KM = 45; // (40 + 50) / 2

const NOMBRE_MAXIMAL_CHEMINS_EXPLORES = 100;

const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 100 });
const PT_E: Point3d = Object.freeze({ lon: 55.5, lat: -21.1, alt: 100 });
const PT_F: Point3d = Object.freeze({ lon: 55.55, lat: -21.1, alt: 100 });

/** Réseau 1 — trois sentiers depuis A (Données). */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 42_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_C,
  longueurM: 44_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_DIFFICILE,
  geometrie: Object.freeze([PT_A, PT_C]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_C]),
});

const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 49_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

/** Réseau 2 — écarts égaux au milieu (Données). */
const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 47_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_E]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

const SENTIER_S5: SentierReferentiel = Object.freeze({
  id: ID_S5,
  nom: "S5",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_F,
  longueurM: 43_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_F]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_F]),
});

const JONCTIONS_R1 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
]);

const JONCTIONS_R2 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_E, ...PT_E }),
  Object.freeze({ id: ID_F, ...PT_F }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function construireGrapheReseau(
  sentiers: readonly SentierReferentiel[],
  jonctions: readonly { id: string; lon: number; lat: number; alt: number }[],
): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...sentiers],
      jonctions: [...jonctions],
    }),
  );
  expect(graphe, "graphe construit").toBeTruthy();
  return graphe;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDeLaTrace(trace: TraceSuggeree): PassageTrajet[] {
  const o = trace as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages").toBe(true);
  return passages;
}

function idsSentiers(trace: TraceSuggeree): string[] {
  return passagesDeLaTrace(trace).map(idSentier);
}

function longueurKm(trace: TraceSuggeree): number | null {
  const o = trace as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  const totalM = passagesDeLaTrace(trace).reduce((acc, p) => {
    const po = p as unknown as Record<string, unknown>;
    if (typeof po.longueurM === "number") return acc + po.longueurM;
    if (typeof po.longueurKm === "number") return acc + po.longueurKm * 1000;
    return acc;
  }, 0);
  return totalM > 0 ? totalM / 1000 : null;
}

function extraireTraceUnique(resultat: unknown): TraceSuggeree {
  expect(resultat, "résultat de suggestion").toBeTruthy();
  const o = resultat as Record<string, unknown>;

  if (Array.isArray(o.traces)) {
    expect(o.traces, "une seule trace suggérée").toHaveLength(1);
    return o.traces[0] as TraceSuggeree;
  }
  if (Array.isArray(resultat)) {
    expect(resultat, "une seule trace suggérée").toHaveLength(1);
    return (resultat as TraceSuggeree[])[0]!;
  }
  if (o.trace != null) {
    expect(
      Array.isArray(o.traces) ? o.traces : [o.trace],
      "une seule trace",
    ).toHaveLength(1);
    return o.trace as TraceSuggeree;
  }
  return resultat as TraceSuggeree;
}

function suggererDistance(
  graphe: GrapheSentiers,
  options: { difficulteMaximale?: string | null } = {},
): TraceSuggeree {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_DISTANCE,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      distanceMinM: DISTANCE_MIN_KM * 1000,
      distanceMaxM: DISTANCE_MAX_KM * 1000,
      deniveleAccepteM: null,
      difficulteMaximale:
        options.difficulteMaximale === undefined
          ? null
          : options.difficulteMaximale,
      nombreMaximalCheminsExplores: NOMBRE_MAXIMAL_CHEMINS_EXPLORES,
    }),
  );
  return extraireTraceUnique(resultat);
}

function assertTraceUnique(
  trace: TraceSuggeree,
  sentierAttendu: string,
  libelle: string,
): void {
  const ids = idsSentiers(trace);
  expect(ids, `${libelle} : une seule trace / un sentier`).toEqual([
    sentierAttendu,
  ]);
  const longKm = longueurKm(trace);
  expect(longKm, `${libelle} : longueur exposée`).not.toBeNull();
  expect(longKm!).toBeGreaterThanOrEqual(DISTANCE_MIN_KM);
  expect(longKm!).toBeLessThanOrEqual(DISTANCE_MAX_KM);
}

describe("CASE-TRAIL-42 — distance la plus proche du milieu", () => {
  it("test_CASE_TRAIL_42_distance_la_plus_proche_du_milieu", () => {
    // Préconditions calculées à la main (Résultat attendu)
    expect(MILIEU_PLAGE_KM).toBe((DISTANCE_MIN_KM + DISTANCE_MAX_KM) / 2);
    expect(Math.abs(42 - MILIEU_PLAGE_KM)).toBe(3);
    expect(Math.abs(44 - MILIEU_PLAGE_KM)).toBe(1);
    expect(Math.abs(49 - MILIEU_PLAGE_KM)).toBe(4);
    expect(Math.abs(47 - MILIEU_PLAGE_KM)).toBe(2);
    expect(Math.abs(43 - MILIEU_PLAGE_KM)).toBe(2);
    // S5 plus court que S4 ; écarts égaux
    expect(SENTIER_S5.longueurM).toBeLessThan(SENTIER_S4.longueurM!);
    // S2 ni plus courte, ni plus longue, ni première de la liste
    expect(SENTIER_S2.longueurM).toBeGreaterThan(SENTIER_S1.longueurM!);
    expect(SENTIER_S2.longueurM).toBeLessThan(SENTIER_S3.longueurM!);
    expect([ID_S1, ID_S2, ID_S3][0]).toBe(ID_S1);
    expect([ID_S1, ID_S2, ID_S3][0]).not.toBe(ID_S2);

    // Toutes les longueurs du réseau 1 sont dans la plage (avant filtre)
    for (const s of [SENTIER_S1, SENTIER_S2, SENTIER_S3]) {
      const km = s.longueurM! / 1000;
      expect(km).toBeGreaterThanOrEqual(DISTANCE_MIN_KM);
      expect(km).toBeLessThanOrEqual(DISTANCE_MAX_KM);
    }
    for (const s of [SENTIER_S4, SENTIER_S5]) {
      const km = s.longueurM! / 1000;
      expect(km).toBeGreaterThanOrEqual(DISTANCE_MIN_KM);
      expect(km).toBeLessThanOrEqual(DISTANCE_MAX_KM);
    }

    // ------------------------------------------------------------------
    // Réseau 1 — ordre nominal
    // ------------------------------------------------------------------
    const graphe1 = construireGrapheReseau(
      [SENTIER_S1, SENTIER_S2, SENTIER_S3],
      JONCTIONS_R1,
    );

    const t1SansFiltre = suggererDistance(graphe1);
    assertTraceUnique(t1SansFiltre, ID_S2, "réseau 1 sans filtre");
    // Pas la plus courte (S1) ni la plus longue (S3)
    expect(idsSentiers(t1SansFiltre)).not.toEqual([ID_S1]);
    expect(idsSentiers(t1SansFiltre)).not.toEqual([ID_S3]);
    expect(longueurKm(t1SansFiltre)).toBe(44);
    expect(longueurKm(t1SansFiltre)).not.toBe(42);
    expect(longueurKm(t1SansFiltre)).not.toBe(49);

    const t1Moyen = suggererDistance(graphe1, {
      difficulteMaximale: COTATION_MOYEN,
    });
    assertTraceUnique(t1Moyen, ID_S1, "réseau 1 difficulté moyen");
    // S2 écartée par le filtre (trop difficile) ; pas S3 (écart 4 > 3)
    expect(idsSentiers(t1Moyen)).not.toEqual([ID_S2]);
    expect(idsSentiers(t1Moyen)).not.toEqual([ID_S3]);
    expect(longueurKm(t1Moyen)).toBe(42);

    // ------------------------------------------------------------------
    // Réseau 2 — écarts égaux → S4 (ordre des identifiants, P-9)
    // ------------------------------------------------------------------
    const graphe2 = construireGrapheReseau(
      [SENTIER_S4, SENTIER_S5],
      JONCTIONS_R2,
    );

    const t2 = suggererDistance(graphe2);
    assertTraceUnique(t2, ID_S4, "réseau 2 égalité");
    // Pas départagé par la longueur (S5 plus court) ni par l'ordre « plus court »
    expect(idsSentiers(t2)).not.toEqual([ID_S5]);
    expect(longueurKm(t2)).toBe(47);
    expect(longueurKm(t2)).not.toBe(43);

    // ------------------------------------------------------------------
    // Trois demandes refaites avec sentiers dans l'ordre inverse → mêmes traces
    // ------------------------------------------------------------------
    const graphe1Inv = construireGrapheReseau(
      [SENTIER_S3, SENTIER_S2, SENTIER_S1],
      JONCTIONS_R1,
    );
    const graphe2Inv = construireGrapheReseau(
      [SENTIER_S5, SENTIER_S4],
      JONCTIONS_R2,
    );

    const t1SansFiltreInv = suggererDistance(graphe1Inv);
    assertTraceUnique(
      t1SansFiltreInv,
      ID_S2,
      "réseau 1 inversé sans filtre",
    );
    expect(idsSentiers(t1SansFiltreInv)).toEqual(idsSentiers(t1SansFiltre));

    const t1MoyenInv = suggererDistance(graphe1Inv, {
      difficulteMaximale: COTATION_MOYEN,
    });
    assertTraceUnique(t1MoyenInv, ID_S1, "réseau 1 inversé difficulté moyen");
    expect(idsSentiers(t1MoyenInv)).toEqual(idsSentiers(t1Moyen));

    const t2Inv = suggererDistance(graphe2Inv);
    assertTraceUnique(t2Inv, ID_S4, "réseau 2 inversé");
    expect(idsSentiers(t2Inv)).toEqual(idsSentiers(t2));
    // L'ordre des données ne favorise pas S5 (premier dans l'ordre inversé)
    expect(idsSentiers(t2Inv)).not.toEqual([ID_S5]);
  });
});
