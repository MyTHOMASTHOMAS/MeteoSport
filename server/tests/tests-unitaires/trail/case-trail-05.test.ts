/**
 * CASE-TRAIL-05 — Aller-retour : deux passages distincts par sentier
 * (SPEC-TRAIL-01 AC-5, REQ-002 ; retour = tracé inverse).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`).
 *
 * Frontière : heures → CALC-04 ; météo passages → METEO-17 ;
 * règle au retour → TRAIL-20 ; limite dénivelé → TRAIL-07 ;
 * ajustement → TRAIL-09 (P-6).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-042 constrained-path ;
 *   `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `SENS_PASSAGE_ALLER`, `SENS_PASSAGE_RETOUR`,
 *   `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  SENS_PASSAGE_ALLER,
  SENS_PASSAGE_RETOUR,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_J = "J";
const ID_S1 = "S1";
const ID_S2 = "S2";

const DENIVELE_ACCEPTE_M = 1000;

/** Coordonnées fictives cohérentes (km ≈ degrés grossiers pour le test). */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.34, lat: -21.1, alt: 500 });
const PT_J: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 450 });
const PT_C: Point3d = Object.freeze({ lon: 55.37, lat: -21.1, alt: 400 });

/**
 * S1 : A → B, 4 km, +300 / −50 (Données).
 * Géométrie sans jonction intermédiaire déclarée.
 */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 4000,
  denivelePositifM: 300,
  deniveleNegatifM: 50,
  cotation: "facile",
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

/**
 * S2 : B → J → C, portions 1 km + 2 km ; dénivelés totaux +200 / −100.
 * Jonction J déclarée sur S2 (ne crée pas un 2ᵉ passage du même sens).
 */
const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_B,
  jonctionArriveeId: ID_C,
  longueurM: 3000,
  denivelePositifM: 200,
  deniveleNegatifM: 100,
  cotation: "facile",
  geometrie: Object.freeze([PT_B, PT_J, PT_C]),
  jonctionsDeclarees: Object.freeze([ID_B, ID_J, ID_C]),
  portions: Object.freeze([
    Object.freeze({
      de: ID_B,
      vers: ID_J,
      longueurM: 1000,
      geometrie: Object.freeze([PT_B, PT_J]),
    }),
    Object.freeze({
      de: ID_J,
      vers: ID_C,
      longueurM: 2000,
      geometrie: Object.freeze([PT_J, PT_C]),
    }),
  ]),
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_J, ...PT_J }),
  Object.freeze({ id: ID_C, ...PT_C }),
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
      sentiers: [SENTIER_S1, SENTIER_S2],
      jonctions: JONCTIONS,
    }),
  );
  expect(
    graphe,
    "graphe construit à partir de S1, S2 et jonctions",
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

function resumePassages(
  trajet: TrajetChoisi,
): ReadonlyArray<{ sentier: string; sens: "aller" | "retour" }> {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages").toBe(true);
  return passages.map((p) => {
    const sens = normaliserSens(
      (p as unknown as Record<string, unknown>).sens ??
        (p as unknown as Record<string, unknown>).sensPassage,
    );
    expect(sens, `sens du passage ${idSentier(p)}`).toBeTruthy();
    return { sentier: idSentier(p), sens: sens! };
  });
}

function pointsDuTrajet(trajet: TrajetChoisi): Point3d[] {
  const o = trajet as unknown as Record<string, unknown>;
  if (Array.isArray(o.geometrie)) {
    return o.geometrie as Point3d[];
  }
  if (Array.isArray(o.points)) {
    return o.points as Point3d[];
  }
  // Concaténer les géométries des passages dans l'ordre
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  const points: Point3d[] = [];
  for (const p of passages) {
    const g =
      (p as unknown as Record<string, unknown>).geometrie ??
      (p as unknown as Record<string, unknown>).points;
    if (Array.isArray(g)) {
      for (const pt of g as Point3d[]) {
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
  }
  return points;
}

function pointsEgaux(a: Point3d, b: Point3d): boolean {
  return a.lon === b.lon && a.lat === b.lat && a.alt === b.alt;
}

function longueurKm(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

function denivelePositifM(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.denivelePositifM === "number") return o.denivelePositifM;
  if (typeof o.denivelePositif === "number") return o.denivelePositif;
  return null;
}

describe("CASE-TRAIL-05 — deux passages par sentier en aller-retour", () => {
  it("test_CASE_TRAIL_05_deux_passages_par_sentier_en_aller_retour", () => {
    const graphe = construireGrapheTest();

    // ------------------------------------------------------------------
    // Aller-retour A → C
    // ------------------------------------------------------------------
    const allerRetour = construireTrajetChoisi(
      gelerProfond({
        graphe,
        departId: ID_A,
        arriveeId: ID_C,
        typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        allerRetour: true,
        deniveleAccepteM: DENIVELE_ACCEPTE_M,
        difficulteMaximale: null,
      }),
    );

    expect(allerRetour, "trajet aller-retour construit").toBeTruthy();

    const passagesAR = resumePassages(allerRetour!);
    expect(
      passagesAR,
      "passages ordonnés : S1 aller, S2 aller, S2 retour, S1 retour",
    ).toEqual([
      { sentier: ID_S1, sens: "aller" },
      { sentier: ID_S2, sens: "aller" },
      { sentier: ID_S2, sens: "retour" },
      { sentier: ID_S1, sens: "retour" },
    ]);

    // Exactement un aller et un retour par sentier (J ne duplique pas S2)
    for (const sid of [ID_S1, ID_S2]) {
      const duSentier = passagesAR.filter((p) => p.sentier === sid);
      expect(
        duSentier.filter((p) => p.sens === "aller"),
        `${sid} : un seul passage aller`,
      ).toHaveLength(1);
      expect(
        duSentier.filter((p) => p.sens === "retour"),
        `${sid} : un seul passage retour`,
      ).toHaveLength(1);
    }
    expect(passagesAR).toHaveLength(4);

    // Longueurs / dénivelé (Résultat attendu) — ne bloquent pas
    const longAR = longueurKm(allerRetour!);
    if (longAR != null) {
      expect(longAR).toBe(14);
    }
    const dPlus = denivelePositifM(allerRetour!);
    if (dPlus != null) {
      expect(dPlus).toBe(650);
      expect(dPlus).toBeLessThanOrEqual(DENIVELE_ACCEPTE_M);
    }

    // Tracé retour = aller en sens inverse
    const points = pointsDuTrajet(allerRetour!);
    expect(points.length, "géométrie du trajet non vide").toBeGreaterThan(1);

    // Séparer aller (jusqu'à C) et retour (après C)
    const idxC = points.findIndex((p, i) => i > 0 && pointsEgaux(p, PT_C));
    expect(idxC, "point C présent dans le tracé").toBeGreaterThan(0);

    const allerPts = points.slice(0, idxC + 1);
    const retourPts = points.slice(idxC);
    const allerInverse = [...allerPts].reverse();

    expect(
      retourPts.length,
      "retour : autant de points que l'aller (bornes partagées)",
    ).toBe(allerInverse.length);

    for (let i = 0; i < allerInverse.length; i += 1) {
      expect(
        pointsEgaux(retourPts[i]!, allerInverse[i]!),
        `point retour[${i}] = aller inversé[${i}]`,
      ).toBe(true);
    }

    // Ordre retour ≠ ordre aller des sentiers
    const ordreAller = passagesAR
      .filter((p) => p.sens === "aller")
      .map((p) => p.sentier);
    const ordreRetour = passagesAR
      .filter((p) => p.sens === "retour")
      .map((p) => p.sentier);
    expect(ordreRetour).toEqual([...ordreAller].reverse());
    expect(ordreRetour).not.toEqual(ordreAller);

    // ------------------------------------------------------------------
    // Aller simple A → C : pas de passage retour
    // ------------------------------------------------------------------
    const allerSimple = construireTrajetChoisi(
      gelerProfond({
        graphe,
        departId: ID_A,
        arriveeId: ID_C,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        allerRetour: false,
        deniveleAccepteM: DENIVELE_ACCEPTE_M,
        difficulteMaximale: null,
      }),
    );

    const passagesAS = resumePassages(allerSimple!);
    expect(passagesAS).toEqual([
      { sentier: ID_S1, sens: "aller" },
      { sentier: ID_S2, sens: "aller" },
    ]);
    expect(
      passagesAS.filter((p) => p.sens === "retour"),
      "aucun passage retour en aller simple",
    ).toHaveLength(0);
    expect(passagesAS).toHaveLength(2);

    const longAS = longueurKm(allerSimple!);
    if (longAS != null) {
      expect(longAS).toBe(7);
    }
  });
});
