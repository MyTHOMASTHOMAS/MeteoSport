/**
 * CASE-TRAIL-39 — Départ ou arrivée trop éloigné des sentiers
 * (SPEC-TRAIL-03 AC-5, cas limite 3 ; P-5 ; REQ-003, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Distance max = paramètre de test 200 m.
 *
 * Frontière : les deux points hors réf. → TRAIL-38 ; hors La Réunion →
 * TRAIL-04 ; non reliés → TRAIL-12 ; choix parcours proche → TRAIL-11/12 ;
 * affichage → TRAIL-65.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `rattacherPoint`, `construireTrajetChoisi`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → 040/041/042/043 ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_PARCOURS_PROCHE`,
 *   `CONTRAINTE_DEPART_HORS_REFERENTIEL`, `CONTRAINTE_ARRIVEE_HORS_REFERENTIEL`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
  CONTRAINTE_DEPART_HORS_REFERENTIEL,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  identifierContraintesBloquantes,
  rattacherPoint,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type PointRattache,
  type ResultatContraintesBloquantes,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const ID_A = "A";
const ID_B = "B";
const ID_D = "D";
const ID_S1 = "S1";
const ID_S2 = "S2";

const COTATION_FACILE = "facile";
const DENIVELE_ACCEPTE_M = 500;
/** Paramètre de test — fourni aux moteurs, jamais codé en dur métier. */
const DISTANCE_MAX_RATTACHEMENT_M = 200;
const OFFSET_OK_M = 190;
const OFFSET_HORS_M = 210;
const M_PAR_DEG_LAT = 111_000;

const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 200 });
const PT_D: Point3d = Object.freeze({ lon: 55.4, lat: -21.14, alt: 200 });

/** Points saisis près de A (A = plus proche sur S1 et S2). */
const DEPART_190: Point3d = Object.freeze({
  lon: PT_A.lon,
  lat: PT_A.lat + OFFSET_OK_M / M_PAR_DEG_LAT,
  alt: PT_A.alt,
});
const DEPART_210: Point3d = Object.freeze({
  lon: PT_A.lon,
  lat: PT_A.lat + OFFSET_HORS_M / M_PAR_DEG_LAT,
  alt: PT_A.alt,
});

/** Points saisis près de B (B = plus proche sur les sentiers). */
const ARRIVEE_190: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + OFFSET_OK_M / M_PAR_DEG_LAT,
  alt: PT_B.alt,
});
const ARRIVEE_210: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + OFFSET_HORS_M / M_PAR_DEG_LAT,
  alt: PT_B.alt,
});

/** S1 : A→B, 5 km, +400, facile. */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 5_000,
  denivelePositifM: 400,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

/** S2 : A→D, 4 km, +300, facile. */
const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_D,
  longueurM: 4_000,
  denivelePositifM: 300,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_D]),
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_D, ...PT_D }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function distanceLatM(a: Point3d, b: Point3d): number {
  return Math.abs(a.lat - b.lat) * M_PAR_DEG_LAT;
}

function construireGrapheTest(): GrapheSentiers {
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [SENTIER_S1, SENTIER_S2],
      jonctions: [...JONCTIONS],
    }),
  );
  expect(graphe, "graphe S1+S2").toBeTruthy();
  return graphe;
}

function rattacher(
  graphe: GrapheSentiers,
  point: Point3d,
): PointRattache {
  return rattacherPoint(
    gelerProfond({
      graphe,
      point,
      distanceMaximaleM: DISTANCE_MAX_RATTACHEMENT_M,
    }),
  );
}

function estHorsReferentiel(rattache: unknown): boolean {
  if (rattache == null || typeof rattache !== "object") return true;
  const o = rattache as Record<string, unknown>;
  return (
    o.horsReferentiel === true ||
    o.contrainte === "hors_referentiel" ||
    enTexte(o.code ?? o.statut ?? "").includes("hors_referentiel")
  );
}

function noeudRattacheId(rattache: PointRattache): string {
  const o = rattache as unknown as Record<string, unknown>;
  return enTexte(
    o.jonctionId ?? o.noeudId ?? o.pointId ?? o.id ?? o.extremiteId ?? "",
  );
}

function codesContraintes(
  resultat: ResultatContraintesBloquantes,
): string[] {
  const o = resultat as unknown as Record<string, unknown>;
  const liste = (o.contraintes ??
    o.contraintesBloquantes ??
    o.blockingConstraints ??
    []) as unknown[];
  expect(Array.isArray(liste), "liste des contraintes").toBe(true);
  return liste.map((c) => {
    if (typeof c === "string") return c;
    const co = c as Record<string, unknown>;
    return enTexte(
      co.code ??
        co.contrainte ??
        co.type ??
        co.enCause ??
        co.contrainteEnCause ??
        "",
    );
  });
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiersOrdre(trajet: TrajetChoisi): string[] {
  const o = trajet as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages").toBe(true);
  return passages.map(idSentier);
}

function pointsDuTrajet(trajet: TrajetChoisi): Point3d[] {
  const o = trajet as unknown as Record<string, unknown>;
  if (Array.isArray(o.geometrie)) return o.geometrie as Point3d[];
  if (Array.isArray(o.points)) return o.points as Point3d[];
  const points: Point3d[] = [];
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  for (const p of passages) {
    const po = p as unknown as Record<string, unknown>;
    const g = (po.geometrie ?? po.points) as Point3d[] | undefined;
    if (!Array.isArray(g)) continue;
    for (const pt of g) {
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

function finParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.arriveeId ?? o.finId ?? o.jonctionArriveeId;
  if (direct != null && enTexte(direct) !== "") return enTexte(direct);
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  if (!Array.isArray(passages) || passages.length === 0) return "";
  const dernier = passages[passages.length-1] as unknown as Record<string, unknown>;
  return enTexte(
    dernier.arriveeId ??
      dernier.jonctionArriveeId ??
      dernier.finId ??
      dernier.versId ??
      "",
  );
}

function debutParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.departId ?? o.debutId ?? o.jonctionDepartId;
  if (direct != null && enTexte(direct) !== "") return enTexte(direct);
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  if (!Array.isArray(passages) || passages.length === 0) return "";
  const premier = passages[0] as unknown as Record<string, unknown>;
  return enTexte(
    premier.departId ??
      premier.jonctionDepartId ??
      premier.debutId ??
      premier.deId ??
      "",
  );
}

function parcoursProcheDuResultat(
  resultat: ResultatContraintesBloquantes,
): TrajetChoisi | null {
  const o = resultat as unknown as Record<string, unknown>;
  const proche =
    o.parcoursProche ??
    o.parcours_proche ??
    o.proche ??
    (o.itineraire as Record<string, unknown> | undefined)?.parcoursProche;
  if (proche == null || typeof proche !== "object") return null;
  return proche as TrajetChoisi;
}

function trajetChoisiDuResultat(
  resultat: ResultatContraintesBloquantes,
): TrajetChoisi | null {
  const o = resultat as unknown as Record<string, unknown>;
  const t = o.trajetChoisi ?? o.trajet_choisi ?? o.itineraireChoisi;
  if (t == null || typeof t !== "object") return null;
  return t as TrajetChoisi;
}

function indiqueAucunParcoursProche(
  resultat: ResultatContraintesBloquantes,
): boolean {
  const o = resultat as unknown as Record<string, unknown>;
  if (o.aucunParcoursProche === true) return true;
  if (o.parcoursProcheTrouve === false) return true;
  const msg = enTexte(
    o.messageParcoursProche ??
      o.messageAucunParcoursProche ??
      o.message ??
      "",
  ).toLowerCase();
  if (msg.includes("aucun parcours proche")) return true;
  return parcoursProcheDuResultat(resultat) == null;
}

function typeParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const t = o.type ?? o.typeTrajet ?? o.typeTrace;
  return t == null ? null : enTexte(t);
}

function assertTraceSansLiaisonHorsSentier(
  trajet: TrajetChoisi,
  pointSaisi: Point3d,
  libelle: string,
): void {
  const pts = pointsDuTrajet(trajet);
  expect(
    pts.some((p) => pointsEgaux(p, pointSaisi)),
    `${libelle} : pas de liaison point saisi → sentier dans le tracé`,
  ).toBe(false);
}

function construireDepuisPoints(
  graphe: GrapheSentiers,
  depart: Point3d,
  arrivee: Point3d,
): TrajetChoisi | null | undefined {
  const rDep = rattacher(graphe, depart);
  const rArr = rattacher(graphe, arrivee);
  if (estHorsReferentiel(rDep) || estHorsReferentiel(rArr)) {
    return null;
  }
  return construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId: noeudRattacheId(rDep),
      arriveeId: noeudRattacheId(rArr),
      depart: rDep,
      arrivee: rArr,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: null,
      distanceMaximaleRattachementM: DISTANCE_MAX_RATTACHEMENT_M,
    }),
  );
}

function diagnostiquerDepuisPoints(
  graphe: GrapheSentiers,
  depart: Point3d,
  arrivee: Point3d,
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    (gelerProfond({
      graphe,
      depart,
      arrivee,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: null,
      distanceMaximaleRattachementM: DISTANCE_MAX_RATTACHEMENT_M,
    })) as unknown as Parameters<typeof identifierContraintesBloquantes>[0],
  );
  expect(resultat, "diagnostic").toBeTruthy();
  return resultat;
}

describe("CASE-TRAIL-39 — point hors référentiel signalé", () => {
  it("test_CASE_TRAIL_39_point_hors_referentiel_signale", () => {
    // Distances ≈ 190 m / 210 m de A ou B (revue)
    expect(Math.round(distanceLatM(DEPART_190, PT_A))).toBe(OFFSET_OK_M);
    expect(Math.round(distanceLatM(DEPART_210, PT_A))).toBe(OFFSET_HORS_M);
    expect(Math.round(distanceLatM(ARRIVEE_190, PT_B))).toBe(OFFSET_OK_M);
    expect(Math.round(distanceLatM(ARRIVEE_210, PT_B))).toBe(OFFSET_HORS_M);
    expect(OFFSET_OK_M).toBeLessThanOrEqual(DISTANCE_MAX_RATTACHEMENT_M);
    expect(OFFSET_HORS_M).toBeGreaterThan(DISTANCE_MAX_RATTACHEMENT_M);
    // S1 plus proche de la limite dénivelé que S2 (400 vs 300 sous 500)
    expect(DENIVELE_ACCEPTE_M - SENTIER_S1.denivelePositifM!).toBe(100);
    expect(DENIVELE_ACCEPTE_M - SENTIER_S2.denivelePositifM!).toBe(200);

    const graphe = construireGrapheTest();

    // ------------------------------------------------------------------
    // Recherche 1 — départ à 190 m de A, arrivée en B → trajet S1
    // ------------------------------------------------------------------
    expect(estHorsReferentiel(rattacher(graphe, DEPART_190))).toBe(false);
    expect(estHorsReferentiel(rattacher(graphe, PT_B))).toBe(false);

    const trajet1 = construireDepuisPoints(graphe, DEPART_190, PT_B);
    expect(trajet1, "recherche 1 : trajet choisi").toBeTruthy();
    expect(idsSentiersOrdre(trajet1!)).toEqual([ID_S1]);
    assertTraceSansLiaisonHorsSentier(trajet1!, DEPART_190, "recherche 1");

    const diag1 = diagnostiquerDepuisPoints(graphe, DEPART_190, PT_B);
    expect(codesContraintes(diag1)).toEqual([]);

    // ------------------------------------------------------------------
    // Recherche 2 — départ à 210 m de A, arrivée en B → départ hors réf.
    // ------------------------------------------------------------------
    expect(estHorsReferentiel(rattacher(graphe, DEPART_210))).toBe(true);

    const trajet2 = construireDepuisPoints(graphe, DEPART_210, PT_B);
    expect(trajet2 == null, "recherche 2 : aucun trajet choisi").toBe(true);

    const diag2 = diagnostiquerDepuisPoints(graphe, DEPART_210, PT_B);
    expect(codesContraintes(diag2)).toEqual([
      CONTRAINTE_DEPART_HORS_REFERENTIEL,
    ]);
    expect(codesContraintes(diag2)).not.toContain(
      CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
    );
    expect(trajetChoisiDuResultat(diag2)).toBeNull();
    expect(parcoursProcheDuResultat(diag2)).toBeNull();
    expect(
      indiqueAucunParcoursProche(diag2),
      "recherche 2 : aucun parcours proche trouvé",
    ).toBe(true);

    // ------------------------------------------------------------------
    // Recherche 3 — départ en A, arrivée à 190 m de B → trajet S1
    // ------------------------------------------------------------------
    expect(estHorsReferentiel(rattacher(graphe, PT_A))).toBe(false);
    expect(estHorsReferentiel(rattacher(graphe, ARRIVEE_190))).toBe(false);

    const trajet3 = construireDepuisPoints(graphe, PT_A, ARRIVEE_190);
    expect(trajet3, "recherche 3 : trajet choisi").toBeTruthy();
    expect(idsSentiersOrdre(trajet3!)).toEqual([ID_S1]);
    assertTraceSansLiaisonHorsSentier(trajet3!, ARRIVEE_190, "recherche 3");

    const diag3 = diagnostiquerDepuisPoints(graphe, PT_A, ARRIVEE_190);
    expect(codesContraintes(diag3)).toEqual([]);

    // ------------------------------------------------------------------
    // Recherche 4 — départ en A, arrivée à 210 m de B → arrivée hors réf.
    // parcours proche S1 A→B (400 plus proche de 500 que 300)
    // ------------------------------------------------------------------
    expect(estHorsReferentiel(rattacher(graphe, ARRIVEE_210))).toBe(true);

    const trajet4 = construireDepuisPoints(graphe, PT_A, ARRIVEE_210);
    expect(trajet4 == null, "recherche 4 : aucun trajet choisi").toBe(true);

    const diag4 = diagnostiquerDepuisPoints(graphe, PT_A, ARRIVEE_210);
    expect(codesContraintes(diag4)).toEqual([
      CONTRAINTE_ARRIVEE_HORS_REFERENTIEL,
    ]);
    expect(codesContraintes(diag4)).not.toContain(
      CONTRAINTE_DEPART_HORS_REFERENTIEL,
    );
    expect(trajetChoisiDuResultat(diag4)).toBeNull();

    const proche4 = parcoursProcheDuResultat(diag4);
    expect(proche4, "recherche 4 : parcours proche S1").toBeTruthy();
    expect(idsSentiersOrdre(proche4!)).toEqual([ID_S1]);
    expect(idsSentiersOrdre(proche4!)).not.toContain(ID_S2);
    expect(debutParcoursId(proche4!)).toBe(ID_A);
    expect(finParcoursId(proche4!)).toBe(ID_B);
    assertTraceSansLiaisonHorsSentier(proche4!, ARRIVEE_210, "recherche 4");

    const type4 = typeParcours(proche4!);
    if (type4 != null) {
      expect(type4).toBe(TYPE_PARCOURS_PROCHE);
    }
  });
});
