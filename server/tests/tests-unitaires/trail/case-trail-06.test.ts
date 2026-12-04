/**
 * CASE-TRAIL-06 — Trajet choisi construit seulement sur le référentiel
 * (SPEC-TRAIL-02 AC-1, cas limite 4 ; REQ-003, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Graphe construit depuis sentiers +
 * jonctions déclarées (ADR-007), sans portions pré-découpées attendues.
 *
 * Frontière : dénivelé / difficulté → TRAIL-07 ; choix multi-itinéraires →
 * TRAIL-57 ; point trop loin → TRAIL-39 ; ajustement hors réf. → TRAIL-10 ;
 * messages trajet conseillé hors panel → TRAIL-29/30.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `rattacherPoint`, `construireTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-041 point-snapping, SRV-DOM-042
 *   constrained-path ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  rattacherPoint,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type PointRattache,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/** Critères — Données CASE. */
const DENIVELE_ACCEPTE_M = 500;
const DISTANCE_MAX_RATTACHEMENT_M = 200;
const OFFSET_DEPART_M = 40;

/**
 * Coordonnées fictives cohérentes.
 * Chaîne A→B→C→D ; X = milieu de S3 ; S4 part de A, passe par X, finit en E.
 * Les longueurs métier sont portées par `longueurM` (pas par la géodésie).
 */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.34, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.37, lat: -21.1, alt: 100 });
/** Milieu de S3 (C→D, 2 km) — croisement avec S4. */
const PT_X: Point3d = Object.freeze({ lon: 55.38, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.39, lat: -21.1, alt: 100 });
/** Extrémité de S4 au-delà de X (reste 2 km sur les 3 km). */
const PT_E: Point3d = Object.freeze({ lon: 55.4, lat: -21.12, alt: 100 });

/**
 * Départ saisi à 40 m de A, hors de tout sentier (Données).
 * Décalage en latitude ≈ 40 m (~1° lat ≈ 111 km).
 */
const DELTA_LAT_40M = OFFSET_DEPART_M / 111_000;
const DEPART_SAISI: Point3d = Object.freeze({
  lon: PT_A.lon,
  lat: PT_A.lat + DELTA_LAT_40M,
  alt: PT_A.alt,
});

/** S1 : A → B, 4 km, 0 m, « facile ». */
const SENTIER_S1_HORS_PANEL: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 4000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  dansPanelPilote: false,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

/**
 * S2 : enregistré de C → B (sens inverse du parcours B→C), 3 km.
 * Géométrie dans le sens d'enregistrement.
 */
const SENTIER_S2_HORS_PANEL: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_C,
  jonctionArriveeId: ID_B,
  longueurM: 3000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  dansPanelPilote: false,
  geometrie: Object.freeze([PT_C, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_C, ID_B]),
});

/**
 * S3 : C → D, 2 km ; X au milieu dans la géométrie, mais X n'est déclaré
 * sur aucun des deux sentiers (revue automatisée).
 */
const SENTIER_S3_HORS_PANEL: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_C,
  jonctionArriveeId: ID_D,
  longueurM: 2000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  dansPanelPilote: false,
  geometrie: Object.freeze([PT_C, PT_X, PT_D]),
  jonctionsDeclarees: Object.freeze([ID_C, ID_D]),
});

/**
 * S4 : A → E, 3 km ; X à 1 km de A dans la géométrie, sans jonction déclarée
 * en X (faux raccourci 2 km via X interdit).
 */
const SENTIER_S4_HORS_PANEL: SentierReferentiel = Object.freeze({
  id: ID_S4,
  nom: "S4",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_E,
  longueurM: 3000,
  denivelePositifM: 0,
  deniveleNegatifM: 0,
  cotation: "facile",
  dansPanelPilote: false,
  geometrie: Object.freeze([PT_A, PT_X, PT_E]),
  // X figure dans la géométrie (croisement) mais pas dans les jonctions
  jonctionsDeclarees: Object.freeze([ID_A, ID_E]),
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_E, ...PT_E }),
]);

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function avecPanel(
  sentier: SentierReferentiel,
  dansPanel: boolean,
): SentierReferentiel {
  return gelerProfond({ ...sentier, dansPanelPilote: dansPanel });
}

function construireGrapheTest(tousDansPanel: boolean): GrapheSentiers {
  const sentiers = [
    avecPanel(SENTIER_S1_HORS_PANEL, tousDansPanel),
    avecPanel(SENTIER_S2_HORS_PANEL, tousDansPanel),
    avecPanel(SENTIER_S3_HORS_PANEL, tousDansPanel),
    avecPanel(SENTIER_S4_HORS_PANEL, tousDansPanel),
  ];
  const graphe = construireGraphe(
    gelerProfond({
      sentiers,
      jonctions: JONCTIONS,
    }),
  );
  expect(
    graphe,
    "graphe construit à partir de S1..S4 et jonctions A/B/C (X non déclaré)",
  ).toBeTruthy();
  return graphe;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDuTrajet(trajet: TrajetChoisi): PassageTrajet[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages / tronçons").toBe(true);
  return passages;
}

function idsSentiersOrdre(trajet: TrajetChoisi): string[] {
  return passagesDuTrajet(trajet).map(idSentier);
}

function pointsDuPassage(passage: PassageTrajet): Point3d[] {
  const o = passage as unknown as Record<string, unknown>;
  const g = o.geometrie ?? o.points;
  if (!Array.isArray(g)) return [];
  return g as Point3d[];
}

function pointsDuTrajet(trajet: TrajetChoisi): Point3d[] {
  const o = trajet as unknown as Record<string, unknown>;
  if (Array.isArray(o.geometrie)) return o.geometrie as Point3d[];
  if (Array.isArray(o.points)) return o.points as Point3d[];
  const points: Point3d[] = [];
  for (const p of passagesDuTrajet(trajet)) {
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

function longueurKm(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

function noeudRattacheId(rattache: PointRattache): string {
  const o = rattache as unknown as Record<string, unknown>;
  return enTexte(
    o.jonctionId ??
      o.noeudId ??
      o.pointId ??
      o.id ??
      o.extremiteId ??
      "",
  );
}

function construireTrajetVersD(
  graphe: GrapheSentiers,
  idsPanelPilote: readonly string[],
): TrajetChoisi {
  const rattachement = rattacherPoint(
    gelerProfond({
      graphe,
      point: DEPART_SAISI,
      distanceMaximaleM: DISTANCE_MAX_RATTACHEMENT_M,
    }),
  );
  expect(rattachement, "rattachement du départ saisi").toBeTruthy();
  expect(
    (rattachement as unknown as Record<string, unknown>).horsReferentiel === true ||
      (rattachement as unknown as Record<string, unknown>).contrainte ===
        "hors_referentiel",
    "40 m ≤ 200 m : pas hors référentiel",
  ).toBe(false);

  const departId = noeudRattacheId(rattachement);
  expect(departId, "départ rattaché à A").toBe(ID_A);

  const trajet = construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId,
      arriveeId: ID_D,
      depart: rattachement,
      arrivee: { jonctionId: ID_D, ...PT_D },
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM: DENIVELE_ACCEPTE_M,
      difficulteMaximale: null,
      idsPanelPilote,
    }),
  );
  expect(trajet, "trajet choisi construit jusqu'à D").toBeTruthy();
  return trajet!;
}

function assertTrajetSurReferentiel(trajet: TrajetChoisi): void {
  const ordre = idsSentiersOrdre(trajet);
  expect(
    ordre,
    "sentiers empruntés dans l'ordre : S1, S2, S3",
  ).toEqual([ID_S1, ID_S2, ID_S3]);
  expect(ordre).not.toContain(ID_S4);

  // Tous les tronçons appartiennent à S1, S2 ou S3
  for (const sid of ordre) {
    expect([ID_S1, ID_S2, ID_S3]).toContain(sid);
  }

  // Longueur 9 km (4+3+2), sans les 40 m hors sentier
  const longKm = longueurKm(trajet);
  expect(longKm, "longueur du trajet exposée").not.toBeNull();
  expect(longKm).toBe(9);
  // Faux raccourci via X = 2 km : interdit
  expect(longKm).not.toBe(2);

  const passages = passagesDuTrajet(trajet);
  const passageS2 = passages.find((p) => idSentier(p) === ID_S2);
  expect(passageS2, "passage S2 présent").toBeTruthy();

  // S2 parcouru de B → C (inverse de l'enregistrement C → B)
  const ptsS2 = pointsDuPassage(passageS2!);
  expect(ptsS2.length, "géométrie S2 non vide").toBeGreaterThan(1);
  expect(
    pointsEgaux(ptsS2[0]!, PT_B),
    "S2 commence en B (sens parcours, pas enregistrement)",
  ).toBe(true);
  expect(
    pointsEgaux(ptsS2[ptsS2.length - 1]!, PT_C),
    "S2 se termine en C",
  ).toBe(true);
  // Ne doit pas rester dans le sens d'enregistrement C→B
  expect(pointsEgaux(ptsS2[0]!, PT_C)).toBe(false);

  const pts = pointsDuTrajet(trajet);
  expect(pts.length, "tracé non vide").toBeGreaterThan(1);
  expect(pointsEgaux(pts[0]!, PT_A), "tracé commence en A, sur S1").toBe(
    true,
  );
  expect(
    pointsEgaux(pts[pts.length - 1]!, PT_D),
    "tracé se termine en D",
  ).toBe(true);

  // Point saisi hors sentier absent du tracé (pas de ligne droite ajoutée)
  expect(
    pts.some((p) => pointsEgaux(p, DEPART_SAISI)),
    "point saisi hors sentier non ajouté au tracé",
  ).toBe(false);

  // Aucun passage par le croisement X comme jonction (pas de transfert S4→S3)
  const ids = ordre;
  expect(ids.includes(ID_S4) && ids.includes(ID_S3)).toBe(false);
}

describe("CASE-TRAIL-06 — trajet construit sur le référentiel", () => {
  it("test_CASE_TRAIL_06_trajet_construit_sur_le_referentiel", () => {
    // Exemple 1 — aucun des sentiers dans le panel
    const grapheHorsPanel = construireGrapheTest(false);
    const trajetHorsPanel = construireTrajetVersD(
      grapheHorsPanel,
      Object.freeze([] as const),
    );
    assertTrajetSurReferentiel(trajetHorsPanel);

    // Exemple 2 — tous les sentiers dans le panel
    const graphePanel = construireGrapheTest(true);
    const trajetPanel = construireTrajetVersD(
      graphePanel,
      Object.freeze([ID_S1, ID_S2, ID_S3, ID_S4]),
    );
    assertTrajetSurReferentiel(trajetPanel);

    // Panel sans effet sur la construction (Résultat attendu : 0 différence)
    expect(idsSentiersOrdre(trajetPanel)).toEqual(
      idsSentiersOrdre(trajetHorsPanel),
    );
    expect(longueurKm(trajetPanel)).toBe(longueurKm(trajetHorsPanel));
    expect(longueurKm(trajetPanel)).toBe(9);
  });
});
