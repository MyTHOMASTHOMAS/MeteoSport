/**
 * CASE-TRAIL-17 — Aucune trace dans la plage : trace la plus proche proposée
 * (SPEC-TRAIL-04 AC-4, cas limites 1 et 7 ; REQ-010 ; P-9, P-15).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Onze réseaux testés séparément.
 *
 * Frontière : multi-traces dans la plage → TRAIL-42/51 ; AR → TRAIL-14/15 ;
 * hors référentiel → TRAIL-39 ; alertes → TRAIL-50 ; affichage → TRAIL-79.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `suggererTrace` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-044 route-suggestion ; durée via calc
 *   SRV-DOM-033 — `signature-server-domain.md`)
 * - Types graphe / résultat ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `MODE_RECHERCHE_*`,
 *   `CONTRAINTE_DISTANCE`, `CONTRAINTE_NIVEAU`,
 *   `CONTRAINTE_DENIVELE_ACCEPTE`, `CONTRAINTE_DIFFICULTE_MAXIMALE`,
 *   `TYPE_PARCOURS_PROCHE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_DISTANCE,
  CONTRAINTE_NIVEAU,
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  suggererTrace,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type ResultatSuggestion,
  type SentierReferentiel,
  type TraceSuggeree,
} from "../../../src/domain/trail/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_S1 = "S1";
const ID_S2 = "S2";

const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const NIVEAU_CONFIRME = "confirme";
const PLAGE_DISTANCE_MIN_KM = 40;
const PLAGE_DISTANCE_MAX_KM = 50;
const DENIVELE_ACCEPTE_1000_M = 1_000;
const NOMBRE_MAXIMAL_CHEMINS_EXPLORES = 100;

/** Vitesse de test 5 km/h (VMA 10 × 50 %) — réseaux 5, 6, 11. */
const VMA_KM_H = 10;
const POURCENTAGE_ALLURE_VMA = 50;
const PLAGE_DUREE_CONFIRME = Object.freeze({
  niveau: NIVEAU_CONFIRME,
  dureeMinMinutes: 360,
  dureeMaxMinutes: 480,
});

const PARAMETRES_NIVEAU = Object.freeze({
  paliersVma: Object.freeze([
    Object.freeze({
      identifiant: NIVEAU_CONFIRME,
      vminInclusive: 0,
      vmaxExclusive: Number.POSITIVE_INFINITY,
    }),
  ]),
  plagesDureeParNiveau: Object.freeze([PLAGE_DUREE_CONFIRME]),
  pourcentageAllureRandonnee: POURCENTAGE_ALLURE_VMA,
  pourcentageAllureTrail: POURCENTAGE_ALLURE_VMA,
});

const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 100 });

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function sentier(params: {
  id: string;
  vers: string;
  ptVers: Point3d;
  longueurKm: number;
  denivelePositifM?: number;
  cotation?: string;
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: ID_A,
    jonctionArriveeId: params.vers,
    longueurM: params.longueurKm * 1000,
    denivelePositifM: params.denivelePositifM ?? 0,
    deniveleNegatifM: 0,
    cotation: params.cotation ?? COTATION_FACILE,
    geometrie: Object.freeze([PT_A, params.ptVers]),
    jonctionsDeclarees: Object.freeze([ID_A, params.vers]),
  });
}

function construireGrapheReseau(
  sentiers: readonly SentierReferentiel[],
): GrapheSentiers {
  const idsJonctions = new Set<string>([ID_A]);
  for (const s of sentiers) {
    for (const j of s.jonctionsDeclarees!) idsJonctions.add(j);
  }
  const pts: Record<string, Point3d> = {
    [ID_A]: PT_A,
    [ID_B]: PT_B,
    [ID_C]: PT_C,
  };
  const jonctions = [...idsJonctions].map((id) =>
    Object.freeze({ id, ...(pts[id] ?? PT_A) }),
  );
  const graphe = construireGraphe(
    gelerProfond({
      sentiers: [...sentiers],
      jonctions,
    }),
  );
  expect(graphe, "graphe construit").toBeTruthy();
  return graphe;
}

function codesContraintes(resultat: ResultatSuggestion): string[] {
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

function expectContraintesEgalesSansOrdre(
  obtenu: readonly string[],
  attendu: readonly string[],
  libelle: string,
): void {
  expect(
    [...obtenu].sort(),
    `${libelle} : contraintes (ordre indifférent)`,
  ).toEqual([...attendu].sort());
  expect(obtenu).toHaveLength(attendu.length);
}

function champTraceProche(resultat: ResultatSuggestion): unknown {
  const o = resultat as unknown as Record<string, unknown>;
  if ("traceProche" in o) return o.traceProche;
  if ("trace_proche" in o) return o.trace_proche;
  if ("parcoursProche" in o) return o.parcoursProche;
  if ("proche" in o) return o.proche;
  return undefined;
}

function indiqueAucuneTraceProche(resultat: ResultatSuggestion): boolean {
  const o = resultat as unknown as Record<string, unknown>;
  if (o.aucuneTraceProche === true) return true;
  if (o.traceProcheTrouvee === false) return true;
  if (o.traceProcheAbsente === true) return true;
  if (o.aucuneTraceProcheTrouvee === true) return true;

  const msg = enTexte(
    o.messageTraceProche ??
      o.messageAucuneTraceProche ??
      o.message ??
      o.libelle ??
      "",
  ).toLowerCase();
  if (
    msg.includes("aucune trace proche") ||
    (msg.includes("trace proche") && msg.includes("trouv"))
  ) {
    return true;
  }

  return champTraceProche(resultat) == null;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesDeLaTrace(trace: TraceSuggeree): PassageTrajet[] {
  const o = trace as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages de la trace").toBe(true);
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

function dureeEstimeeMinutes(trace: TraceSuggeree): number {
  const o = trace as unknown as Record<string, unknown>;
  if (typeof o.dureeEstimeeMinutes === "number") return o.dureeEstimeeMinutes;
  if (typeof o.dureeMinutes === "number") return o.dureeMinutes;
  if (typeof o.tempsTotalBrutMin === "number") return o.tempsTotalBrutMin;
  if (typeof o.dureeEstimeeH === "number") return o.dureeEstimeeH * 60;
  if (typeof o.dureeHeures === "number") return o.dureeHeures * 60;
  const nested = o.temps ?? o.estimation ?? o.calcul;
  if (nested && typeof nested === "object") {
    const n = nested as Record<string, unknown>;
    if (typeof n.dureeEstimeeMinutes === "number") return n.dureeEstimeeMinutes;
    if (typeof n.tempsTotalBrutMin === "number") return n.tempsTotalBrutMin;
  }
  throw new Error("durée estimée absente de la trace proche");
}

function pointsDeLaTrace(trace: TraceSuggeree): Point3d[] {
  const o = trace as unknown as Record<string, unknown>;
  if (Array.isArray(o.geometrie)) return o.geometrie as Point3d[];
  if (Array.isArray(o.points)) return o.points as Point3d[];
  const points: Point3d[] = [];
  for (const p of passagesDeLaTrace(trace)) {
    const g =
      (p as unknown as Record<string, unknown>).geometrie ??
      (p as unknown as Record<string, unknown>).points;
    if (Array.isArray(g)) {
      for (const pt of g as Point3d[]) points.push(pt);
    }
  }
  return points;
}

function estPresenteeCommeDansLaPlage(trace: TraceSuggeree): boolean {
  const o = trace as unknown as Record<string, unknown>;
  if (o.dansLaPlage === true || o.dansPlage === true) return true;
  if (o.suggestionValide === true) return true;
  const type = enTexte(o.type ?? o.typeTrajet ?? o.kind ?? "").toLowerCase();
  if (
    type.includes("proche") ||
    type === String(TYPE_PARCOURS_PROCHE).toLowerCase()
  ) {
    return false;
  }
  if (o.traceProche === true || o.estTraceProche === true) return false;
  // Par défaut : si le résultat parent marque la proximité, ce n'est pas « dans la plage »
  return false;
}

function extraireTraceProche(
  resultat: ResultatSuggestion,
): TraceSuggeree | null {
  const proche = champTraceProche(resultat);
  if (proche == null) return null;
  expect(
    estPresenteeCommeDansLaPlage(proche as TraceSuggeree),
    "trace proche ≠ suggestion dans la plage",
  ).toBe(false);
  const o = proche as Record<string, unknown>;
  // Ne doit pas être exposée aussi comme suggestion valide unique
  const parent = resultat as unknown as Record<string, unknown>;
  if (parent.trace != null && parent.trace === proche) {
    expect(
      parent.dansLaPlage === true || parent.suggestionValide === true,
      "trace proche ne doit pas être une suggestion dans la plage",
    ).toBe(false);
  }
  if (o.type != null) {
    const t = enTexte(o.type).toLowerCase();
    expect(
      t.includes("proche") ||
        t === String(TYPE_PARCOURS_PROCHE).toLowerCase() ||
        o.estTraceProche === true ||
        o.dansLaPlage === false,
      "type de trace proche",
    ).toBe(true);
  }
  return proche as TraceSuggeree;
}

function assertAucunTracet(
  resultat: ResultatSuggestion,
  libelle: string,
): void {
  expect(
    indiqueAucuneTraceProche(resultat),
    `${libelle} : aucune trace proche`,
  ).toBe(true);
  expect(champTraceProche(resultat), `${libelle} : pas de tracé`).toBeFalsy();
  const o = resultat as unknown as Record<string, unknown>;
  if (
    o.trace != null &&
    o.suggestionValide !== false &&
    o.dansLaPlage !== false
  ) {
    // Si un champ trace existe, il ne doit pas porter de géométrie de parcours
    const t = o.trace as TraceSuggeree;
    expect(
      pointsDeLaTrace(t).length,
      `${libelle} : aucun tracé géométrique`,
    ).toBe(0);
  }
  if (Array.isArray(o.traces)) {
    expect(o.traces, `${libelle} : pas de liste de traces`).toHaveLength(0);
  }
}

function suggererDistance(
  graphe: GrapheSentiers,
  options: {
    deniveleAccepteM?: number | null;
    difficulteMaximale?: string | null;
  } = {},
): ResultatSuggestion {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_DISTANCE,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      distanceMinM: PLAGE_DISTANCE_MIN_KM * 1000,
      distanceMaxM: PLAGE_DISTANCE_MAX_KM * 1000,
      deniveleAccepteM:
        options.deniveleAccepteM === undefined
          ? null
          : options.deniveleAccepteM,
      difficulteMaximale:
        options.difficulteMaximale === undefined
          ? null
          : options.difficulteMaximale,
      nombreMaximalCheminsExplores: NOMBRE_MAXIMAL_CHEMINS_EXPLORES,
    }),
  );
  expect(resultat, "résultat de suggestion").toBeTruthy();
  return resultat;
}

function suggererNiveau(
  graphe: GrapheSentiers,
  options: {
    deniveleAccepteM?: number | null;
  } = {},
): ResultatSuggestion {
  const resultat = suggererTrace(
    gelerProfond({
      graphe,
      departId: ID_A,
      mode: MODE_RECHERCHE_NIVEAU,
      niveauSouhaite: NIVEAU_CONFIRME,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM:
        options.deniveleAccepteM === undefined
          ? null
          : options.deniveleAccepteM,
      difficulteMaximale: null,
      profil: Object.freeze({ vma: VMA_KM_H }),
      parametres: PARAMETRES_NIVEAU,
      nombreMaximalCheminsExplores: NOMBRE_MAXIMAL_CHEMINS_EXPLORES,
    }),
  );
  expect(resultat, "résultat de suggestion").toBeTruthy();
  return resultat;
}

function assertTraceProcheSentier(
  resultat: ResultatSuggestion,
  sentierId: string,
  options: { longueurKm?: number; dureeMinutes?: number },
  libelle: string,
): void {
  const proche = extraireTraceProche(resultat);
  expect(proche, `${libelle} : trace proche présente`).toBeTruthy();
  expect(idsSentiers(proche!), `${libelle} : sentier`).toEqual([sentierId]);
  if (options.longueurKm != null) {
    expect(longueurKm(proche!), `${libelle} : longueur`).toBe(
      options.longueurKm,
    );
  }
  if (options.dureeMinutes != null) {
    expect(dureeEstimeeMinutes(proche!), `${libelle} : durée`).toBe(
      options.dureeMinutes,
    );
  }
  expect(estPresenteeCommeDansLaPlage(proche!)).toBe(false);
}

describe("CASE-TRAIL-17 — trace la plus proche de la plage", () => {
  it("test_CASE_TRAIL_17_trace_la_plus_proche_de_la_plage", () => {
    // ------------------------------------------------------------------
    // Réseaux 1 à 3 — distance 40–50 km, sans filtre
    // ------------------------------------------------------------------
    const s1_20 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 20,
    });
    const s2_32 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 32,
    });
    const r1 = suggererDistance(construireGrapheReseau([s1_20, s2_32]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r1),
      [CONTRAINTE_DISTANCE],
      "réseau 1",
    );
    assertTraceProcheSentier(r1, ID_S2, { longueurKm: 32 }, "réseau 1");

    const s1_32 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 32,
    });
    const s2_53 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 53,
    });
    const r2 = suggererDistance(construireGrapheReseau([s1_32, s2_53]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r2),
      [CONTRAINTE_DISTANCE],
      "réseau 2",
    );
    assertTraceProcheSentier(r2, ID_S2, { longueurKm: 53 }, "réseau 2");

    const s1_55 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 55,
    });
    const s2_35 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 35,
    });
    const r3 = suggererDistance(construireGrapheReseau([s1_55, s2_35]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r3),
      [CONTRAINTE_DISTANCE],
      "réseau 3",
    );
    assertTraceProcheSentier(r3, ID_S1, { longueurKm: 55 }, "réseau 3");

    // Réseau 3 refait avec sentiers dans l'ordre inverse → toujours S1 (P-9)
    const r3Inv = suggererDistance(construireGrapheReseau([s2_35, s1_55]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r3Inv),
      [CONTRAINTE_DISTANCE],
      "réseau 3 inversé",
    );
    assertTraceProcheSentier(
      r3Inv,
      ID_S1,
      { longueurKm: 55 },
      "réseau 3 inversé",
    );

    // ------------------------------------------------------------------
    // Réseau 4 — distance + dénivelé 1 000 m ; seul D+ écarte S2
    // ------------------------------------------------------------------
    const s1_32_500 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 32,
      denivelePositifM: 500,
    });
    const s2_38_1500 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 38,
      denivelePositifM: 1_500,
    });
    const r4 = suggererDistance(
      construireGrapheReseau([s1_32_500, s2_38_1500]),
      { deniveleAccepteM: DENIVELE_ACCEPTE_1000_M },
    );
    expectContraintesEgalesSansOrdre(
      codesContraintes(r4),
      [CONTRAINTE_DISTANCE],
      "réseau 4",
    );
    expect(codesContraintes(r4)).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);
    assertTraceProcheSentier(r4, ID_S1, { longueurKm: 32 }, "réseau 4");
    // S2 serait plus proche en distance (38) mais 1 500 > 1 000
    expect(idsSentiers(extraireTraceProche(r4)!)).not.toEqual([ID_S2]);

    // ------------------------------------------------------------------
    // Réseaux 5 et 6 — niveau « confirmé » 6–8 h (durées calculées)
    // ------------------------------------------------------------------
    const s1_20_n = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 20,
    });
    const s2_25 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 25,
    });
    const r5 = suggererNiveau(construireGrapheReseau([s1_20_n, s2_25]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r5),
      [CONTRAINTE_NIVEAU],
      "réseau 5",
    );
    assertTraceProcheSentier(r5, ID_S2, { dureeMinutes: 300 }, "réseau 5"); // 5 h

    const s2_45 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 45,
    });
    const r6 = suggererNiveau(construireGrapheReseau([s1_20_n, s2_45]));
    expectContraintesEgalesSansOrdre(
      codesContraintes(r6),
      [CONTRAINTE_NIVEAU],
      "réseau 6",
    );
    assertTraceProcheSentier(r6, ID_S2, { dureeMinutes: 540 }, "réseau 6"); // 9 h

    // ------------------------------------------------------------------
    // Réseaux 7 à 11 — P-15 (filtres qui empêchent une suggestion)
    // ------------------------------------------------------------------
    const s1_32_500_f = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 32,
      denivelePositifM: 500,
      cotation: COTATION_FACILE,
    });
    const s2_45_1500_f = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 45,
      denivelePositifM: 1_500,
      cotation: COTATION_FACILE,
    });
    const r7 = suggererDistance(
      construireGrapheReseau([s1_32_500_f, s2_45_1500_f]),
      { deniveleAccepteM: DENIVELE_ACCEPTE_1000_M },
    );
    expectContraintesEgalesSansOrdre(
      codesContraintes(r7),
      [CONTRAINTE_DISTANCE, CONTRAINTE_DENIVELE_ACCEPTE],
      "réseau 7",
    );
    assertTraceProcheSentier(r7, ID_S1, { longueurKm: 32 }, "réseau 7");

    const s1_32_1500 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 32,
      denivelePositifM: 1_500,
      cotation: COTATION_FACILE,
    });
    const s2_45_1500 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 45,
      denivelePositifM: 1_500,
      cotation: COTATION_FACILE,
    });
    const r8 = suggererDistance(
      construireGrapheReseau([s1_32_1500, s2_45_1500]),
      { deniveleAccepteM: DENIVELE_ACCEPTE_1000_M },
    );
    expectContraintesEgalesSansOrdre(
      codesContraintes(r8),
      [CONTRAINTE_DENIVELE_ACCEPTE],
      "réseau 8",
    );
    expect(codesContraintes(r8)).not.toContain(CONTRAINTE_DISTANCE);
    assertAucunTracet(r8, "réseau 8");

    const s1_45_1500_d = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 45,
      denivelePositifM: 1_500,
      cotation: COTATION_DIFFICILE,
    });
    const r9 = suggererDistance(construireGrapheReseau([s1_45_1500_d]), {
      deniveleAccepteM: DENIVELE_ACCEPTE_1000_M,
      difficulteMaximale: COTATION_MOYEN,
    });
    expectContraintesEgalesSansOrdre(
      codesContraintes(r9),
      [CONTRAINTE_DENIVELE_ACCEPTE, CONTRAINTE_DIFFICULTE_MAXIMALE],
      "réseau 9",
    );
    expect(codesContraintes(r9)).not.toContain(CONTRAINTE_DISTANCE);
    assertAucunTracet(r9, "réseau 9");

    const s2_32_1500_m = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 32,
      denivelePositifM: 1_500,
      cotation: COTATION_MOYEN,
    });
    const r10 = suggererDistance(
      construireGrapheReseau([s1_45_1500_d, s2_32_1500_m]),
      {
        deniveleAccepteM: DENIVELE_ACCEPTE_1000_M,
        difficulteMaximale: COTATION_MOYEN,
      },
    );
    // Trois contraintes : deux groupes de taille 2 (P-15 / P-3)
    expectContraintesEgalesSansOrdre(
      codesContraintes(r10),
      [
        CONTRAINTE_DISTANCE,
        CONTRAINTE_DENIVELE_ACCEPTE,
        CONTRAINTE_DIFFICULTE_MAXIMALE,
      ],
      "réseau 10",
    );
    assertAucunTracet(r10, "réseau 10");

    const s1_20_500 = sentier({
      id: ID_S1,
      vers: ID_B,
      ptVers: PT_B,
      longueurKm: 20,
      denivelePositifM: 500,
      cotation: COTATION_FACILE,
    });
    const s2_35_1500 = sentier({
      id: ID_S2,
      vers: ID_C,
      ptVers: PT_C,
      longueurKm: 35,
      denivelePositifM: 1_500,
      cotation: COTATION_FACILE,
    });
    const r11 = suggererNiveau(
      construireGrapheReseau([s1_20_500, s2_35_1500]),
      { deniveleAccepteM: DENIVELE_ACCEPTE_1000_M },
    );
    expectContraintesEgalesSansOrdre(
      codesContraintes(r11),
      [CONTRAINTE_NIVEAU, CONTRAINTE_DENIVELE_ACCEPTE],
      "réseau 11",
    );
    assertTraceProcheSentier(r11, ID_S1, { dureeMinutes: 240 }, "réseau 11"); // 4 h

    // Sous la plage (1, 5) et au-dessus (2, 6) toutes retenues comme proches
    expect(longueurKm(extraireTraceProche(r1)!)).toBeLessThan(
      PLAGE_DISTANCE_MIN_KM,
    );
    expect(longueurKm(extraireTraceProche(r2)!)).toBeGreaterThan(
      PLAGE_DISTANCE_MAX_KM,
    );
    expect(dureeEstimeeMinutes(extraireTraceProche(r5)!)).toBeLessThan(
      PLAGE_DUREE_CONFIRME.dureeMinMinutes,
    );
    expect(dureeEstimeeMinutes(extraireTraceProche(r6)!)).toBeGreaterThan(
      PLAGE_DUREE_CONFIRME.dureeMaxMinutes,
    );
  });
});
