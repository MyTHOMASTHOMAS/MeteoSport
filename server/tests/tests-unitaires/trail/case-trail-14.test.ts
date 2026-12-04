/**
 * CASE-TRAIL-14 — Suggestion par distance, pour toute la sortie
 * (SPEC-TRAIL-04 AC-1 ; REQ-010, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Graphe construit depuis sentiers +
 * jonctions déclarées (ADR-007) ; énumération plafonnée (100 chemins).
 *
 * Frontière : choix multi-traces → TRAIL-42 ; aucune trace → TRAIL-17 ;
 * plages invalides → TRAIL-41 ; filtres facultatifs → TRAIL-33 ;
 * trajet conseillé après suggestion → TRAIL-44.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `suggererTrace` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-044 route-suggestion ;
 *   `signature-server-domain.md`)
 * - Types graphe / trace ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`,
 *   `SENS_PASSAGE_ALLER`, `SENS_PASSAGE_RETOUR`,
 *   `MODE_RECHERCHE_DISTANCE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  MODE_RECHERCHE_DISTANCE,
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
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
const ID_G = "G";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";

/** Paramètre de test — Données CASE. */
const NOMBRE_MAXIMAL_CHEMINS_EXPLORES = 100;

/**
 * Coordonnées fictives cohérentes.
 * Chaîne A→B→C ; branches A→D, A→E ; îlot F→G (S5 non relié).
 * Les longueurs métier sont portées par `longueurM`.
 */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.36, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.42, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.3, lat: -21.14, alt: 100 });
const PT_E: Point3d = Object.freeze({ lon: 55.3, lat: -21.18, alt: 100 });
const PT_F: Point3d = Object.freeze({ lon: 55.5, lat: -21.05, alt: 100 });
const PT_G: Point3d = Object.freeze({ lon: 55.55, lat: -21.05, alt: 100 });

/** S1 : A → B, 20 km, 0 m / 0 m, « facile ». */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 20_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

/** S2 : B → C, 22 km, plat, « facile ». */
const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_B,
  jonctionArriveeId: ID_C,
  longueurM: 22_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  geometrie: Object.freeze([PT_B, PT_C]),
  jonctionsDeclarees: Object.freeze([ID_B, ID_C]),
});

/** S3 : A → D, 30 km. */
const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 30_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

/** S4 : A → E, 55 km. */
const SENTIER_S4: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 55_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  geometrie: Object.freeze([PT_A, PT_E]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

/**
 * S5 : F → G, 45 km — aucune jonction avec les autres (Données CASE).
 * Écartée : ne part pas de A et n'y est pas relié.
 */
const SENTIER_S5: SentierReferentiel = Object.freeze({
  id: ID_S5,
  nom: "S5",
  jonctionDepartId: ID_F,
  jonctionArriveeId: ID_G,
  longueurM: 45_000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  geometrie: Object.freeze([PT_F, PT_G]),
  jonctionsDeclarees: Object.freeze([ID_F, ID_G]),
});

/** Jonctions A (S1, S3, S4) et B (S1, S2) + extrémités. */
const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_E, ...PT_E }),
  Object.freeze({ id: ID_F, ...PT_F }),
  Object.freeze({ id: ID_G, ...PT_G }),
]);

const SENTIERS = Object.freeze([
  SENTIER_S1,
  SENTIER_S2,
  SENTIER_S3,
  SENTIER_S4,
  SENTIER_S5,
]);

/** Demandes Gherkin (n°, type, plage km, attendu). */
const DEMANDES = Object.freeze([
  Object.freeze({
    n: 1,
    allerRetour: false,
    distanceMinKm: 40,
    distanceMaxKm: 50,
    sentiersAttendus: Object.freeze([
      Object.freeze({ sentier: ID_S1, sens: "aller" as const }),
      Object.freeze({ sentier: ID_S2, sens: "aller" as const }),
    ]),
    longueurKmAttendue: 42,
  }),
  Object.freeze({
    n: 2,
    allerRetour: false,
    distanceMinKm: 35,
    distanceMaxKm: 42,
    sentiersAttendus: Object.freeze([
      Object.freeze({ sentier: ID_S1, sens: "aller" as const }),
      Object.freeze({ sentier: ID_S2, sens: "aller" as const }),
    ]),
    longueurKmAttendue: 42,
  }),
  Object.freeze({
    n: 3,
    allerRetour: true,
    distanceMinKm: 40,
    distanceMaxKm: 50,
    sentiersAttendus: Object.freeze([
      Object.freeze({ sentier: ID_S1, sens: "aller" as const }),
      Object.freeze({ sentier: ID_S1, sens: "retour" as const }),
    ]),
    longueurKmAttendue: 40,
  }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function construireGrapheTest(): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...SENTIERS],
      jonctions: [...JONCTIONS],
    }),
  );
  expect(
    graphe,
    "graphe construit à partir de S1..S5 et jonctions A/B (+ extrémités)",
  ).toBeTruthy();
  return graphe;
}

function normaliserSens(sens: unknown): "aller" | "retour" | null {
  if (sens == null) return null;
  if (sens === SENS_PASSAGE_ALLER || sens === "aller" || sens === "ALLER") {
    return "aller";
  }
  if (sens === SENS_PASSAGE_RETOUR || sens === "retour" || sens === "RETOUR") {
    return "retour";
  }
  const t = enTexte(sens).toLowerCase();
  if (t.includes("aller") && !t.includes("retour")) return "aller";
  if (t.includes("retour")) return "retour";
  return null;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDeLaTrace(trace: TraceSuggeree): PassageTrajet[] {
  const o = trace as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages / tronçons").toBe(true);
  return passages;
}

function resumePassages(
  trace: TraceSuggeree,
): ReadonlyArray<{ sentier: string; sens: "aller" | "retour" }> {
  return passagesDeLaTrace(trace).map((p) => {
    const sens = normaliserSens(
      (p as unknown as Record<string, unknown>).sens ??
        (p as unknown as Record<string, unknown>).sensPassage,
    );
    // Aller simple : sens peut être omis → traité comme aller
    const sensEffectif = sens ?? "aller";
    return { sentier: idSentier(p), sens: sensEffectif };
  });
}

function longueurPassageM(passage: PassageTrajet): number {
  const o = passage as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM;
  if (typeof o.distanceM === "number") return o.distanceM;
  if (typeof o.longueurKm === "number") return o.longueurKm * 1000;
  // Repli : longueur du sentier référentiel (même id)
  const sid = idSentier(passage);
  const sentier = SENTIERS.find((s) => s.id === sid);
  return sentier?.longueurM ?? 0;
}

/**
 * Longueur de toute la sortie = somme des tronçons renvoyés
 * (revue CASE : pas seulement un champ agrégé, pour échouer si l'aller seul
 * est comparé à la plage).
 */
function longueurTotaleKmDepuisTroncons(trace: TraceSuggeree): number {
  const totalM = passagesDeLaTrace(trace).reduce(
    (acc, p) => acc + longueurPassageM(p),
    0,
  );
  return totalM / 1000;
}

function longueurExposeeKm(trace: TraceSuggeree): number | null {
  const o = trace as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

function pointsDuPassage(passage: PassageTrajet): Point3d[] {
  const o = passage as unknown as Record<string, unknown>;
  const g = o.geometrie ?? o.points;
  if (!Array.isArray(g)) return [];
  return g as Point3d[];
}

function pointsDeLaTrace(trace: TraceSuggeree): Point3d[] {
  const o = trace as unknown as Record<string, unknown>;
  if (Array.isArray(o.geometrie)) return o.geometrie as Point3d[];
  if (Array.isArray(o.points)) return o.points as Point3d[];
  const points: Point3d[] = [];
  for (const p of passagesDeLaTrace(trace)) {
    for (const pt of pointsDuPassage(p)) {
      const dernier = points[points.length - 1];
      if (
        dernier &&
        dernier.lon === pt.lon &&
        dernier.lat === pt.lat &&
        dernier.alt === pt.alt
      ) {
        continue;
      }
      points.push(pt);
    }
  }
  return points;
}

function pointsEgaux(a: Point3d, b: Point3d): boolean {
  return a.lon === b.lon && a.lat === b.lat && a.alt === b.alt;
}

function geometrieSentierAttendue(
  sentierId: string,
  sens: "aller" | "retour",
): Point3d[] {
  const sentier = SENTIERS.find((s) => s.id === sentierId);
  expect(sentier, `sentier référentiel ${sentierId}`).toBeTruthy();
  const geo = [...(sentier!.geometrie as Point3d[])];
  return sens === "retour" ? geo.reverse() : geo;
}

function extraireTraceUnique(resultat: unknown): TraceSuggeree {
  expect(resultat, "résultat de suggestion").toBeTruthy();
  const o = resultat as Record<string, unknown>;

  // Une seule trace : pas de liste multi-candidats exposée
  if (Array.isArray(o.traces)) {
    expect(o.traces, "une seule trace suggérée").toHaveLength(1);
    return o.traces[0] as TraceSuggeree;
  }
  if (Array.isArray(resultat)) {
    expect(resultat, "une seule trace suggérée").toHaveLength(1);
    return (resultat as TraceSuggeree[])[0]!;
  }
  if (o.trace != null) {
    expect(Array.isArray(o.traces) ? o.traces : [o.trace]).toHaveLength(1);
    return o.trace as TraceSuggeree;
  }
  // Résultat = la trace elle-même
  return resultat as TraceSuggeree;
}

function suggererParDistance(
  graphe: GrapheSentiers,
  options: {
    allerRetour: boolean;
    distanceMinKm: number;
    distanceMaxKm: number;
  },
): TraceSuggeree {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_DISTANCE,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      distanceMinM: options.distanceMinKm * 1000,
      distanceMaxM: options.distanceMaxKm * 1000,
      // Filtres facultatifs non saisis (Données CASE)
      deniveleAccepteM: null,
      difficulteMaximale: null,
      nombreMaximalCheminsExplores: NOMBRE_MAXIMAL_CHEMINS_EXPLORES,
    }),
  );
  return extraireTraceUnique(resultat);
}

describe("CASE-TRAIL-14 — suggestion par distance, longueur totale", () => {
  it("test_CASE_TRAIL_14_suggestion_par_distance_totale", () => {
    // Préconditions réseau (Résultat attendu, calculé à la main)
    expect(SENTIER_S1.longueurM! + SENTIER_S2.longueurM!).toBe(42_000);
    expect(SENTIER_S1.longueurM! * 2).toBe(40_000);
    expect(SENTIER_S5.jonctionsDeclarees).not.toContain(ID_A);
    expect(SENTIER_S5.jonctionsDeclarees).not.toContain(ID_B);
    for (const s of [SENTIER_S1, SENTIER_S3, SENTIER_S4]) {
      expect(s.jonctionsDeclarees).toContain(ID_A);
    }
    expect(SENTIER_S2.jonctionsDeclarees).toContain(ID_B);

    const graphe = construireGrapheTest();

    for (const demande of DEMANDES) {
      const trace = suggererParDistance(graphe, {
        allerRetour: demande.allerRetour,
        distanceMinKm: demande.distanceMinKm,
        distanceMaxKm: demande.distanceMaxKm,
      });

      // Une seule trace ; sentiers, ordre et sens
      const passages = resumePassages(trace);
      expect(
        passages,
        `demande ${demande.n} : sentiers empruntés (ordre et sens)`,
      ).toEqual([...demande.sentiersAttendus]);

      // Aucun tronçon hors des sentiers indiqués
      for (const p of passages) {
        const idsAttendus = demande.sentiersAttendus.map((s) => s.sentier);
        expect(idsAttendus).toContain(p.sentier);
        expect(p.sentier, `demande ${demande.n} : S5 écartée`).not.toBe(
          ID_S5,
        );
      }

      // Longueur de toute la sortie depuis les tronçons (dans la plage)
      const longKm = longueurTotaleKmDepuisTroncons(trace);
      expect(
        longKm,
        `demande ${demande.n} : longueur totale ${demande.longueurKmAttendue} km`,
      ).toBe(demande.longueurKmAttendue);
      expect(longKm).toBeGreaterThanOrEqual(demande.distanceMinKm);
      expect(longKm).toBeLessThanOrEqual(demande.distanceMaxKm);

      const exposee = longueurExposeeKm(trace);
      if (exposee != null) {
        expect(exposee).toBe(demande.longueurKmAttendue);
      }

      // Trace commence en A
      const pts = pointsDeLaTrace(trace);
      expect(pts.length, `demande ${demande.n} : tracé non vide`).toBeGreaterThan(
        1,
      );
      expect(
        pointsEgaux(pts[0]!, PT_A),
        `demande ${demande.n} : commence en A`,
      ).toBe(true);

      // Points du tracé = ceux des sentiers (sens compris)
      for (const attendu of demande.sentiersAttendus) {
        const passage = passagesDeLaTrace(trace).find((p, i) => {
          const r = resumePassages(trace)[i];
          return (
            r?.sentier === attendu.sentier && r.sens === attendu.sens
          );
        });
        expect(
          passage,
          `demande ${demande.n} : passage ${attendu.sentier} ${attendu.sens}`,
        ).toBeTruthy();
        const ptsPassage = pointsDuPassage(passage!);
        const geoAttendue = geometrieSentierAttendue(
          attendu.sentier,
          attendu.sens,
        );
        expect(ptsPassage.length).toBeGreaterThan(1);
        expect(
          pointsEgaux(ptsPassage[0]!, geoAttendue[0]!),
          `demande ${demande.n} : début ${attendu.sentier} ${attendu.sens}`,
        ).toBe(true);
        expect(
          pointsEgaux(
            ptsPassage[ptsPassage.length - 1]!,
            geoAttendue[geoAttendue.length - 1]!,
          ),
          `demande ${demande.n} : fin ${attendu.sentier} ${attendu.sens}`,
        ).toBe(true);
      }
    }

    // Demandes 1 et 2 : enchaînement multi-sentiers (S1 puis S2)
    const t1 = suggererParDistance(graphe, {
      allerRetour: false,
      distanceMinKm: 40,
      distanceMaxKm: 50,
    });
    const t2 = suggererParDistance(graphe, {
      allerRetour: false,
      distanceMinKm: 35,
      distanceMaxKm: 42,
    });
    expect(resumePassages(t1).map((p) => p.sentier)).toEqual([ID_S1, ID_S2]);
    expect(resumePassages(t2).map((p) => p.sentier)).toEqual([ID_S1, ID_S2]);

    // Demande 2 : maximum de plage accepté (42 ∈ [35 ; 42])
    expect(longueurTotaleKmDepuisTroncons(t2)).toBe(42);
    expect(longueurTotaleKmDepuisTroncons(t2)).not.toBe(20);
    expect(longueurTotaleKmDepuisTroncons(t2)).not.toBe(30);

    // Demande 3 : minimum de plage accepté ; longueur = toute la sortie
    // (aller+retour), pas l'aller seul (20 km serait hors [40 ; 50])
    const t3 = suggererParDistance(graphe, {
      allerRetour: true,
      distanceMinKm: 40,
      distanceMaxKm: 50,
    });
    expect(resumePassages(t3)).toEqual([
      { sentier: ID_S1, sens: "aller" },
      { sentier: ID_S1, sens: "retour" },
    ]);
    expect(longueurTotaleKmDepuisTroncons(t3)).toBe(40);
    expect(longueurTotaleKmDepuisTroncons(t3)).not.toBe(20);
    expect(longueurTotaleKmDepuisTroncons(t3)).toBeGreaterThanOrEqual(40);
    expect(longueurTotaleKmDepuisTroncons(t3)).toBeLessThanOrEqual(50);

    // S5 (45 km) jamais retenue : ne part pas de A / non reliée
    for (const t of [t1, t2, t3]) {
      expect(resumePassages(t).some((p) => p.sentier === ID_S5)).toBe(false);
      expect(pointsEgaux(pointsDeLaTrace(t)[0]!, PT_A)).toBe(true);
      expect(pointsEgaux(pointsDeLaTrace(t)[0]!, PT_F)).toBe(false);
    }
  });
});
