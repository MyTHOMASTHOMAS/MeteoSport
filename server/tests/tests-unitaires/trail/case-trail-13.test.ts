/**
 * CASE-TRAIL-13 — Aucun parcours proche : aucun tracé inventé
 * (SPEC-TRAIL-03 AC-3, cas limite 2 ; R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Trois réseaux testés séparément.
 *
 * Frontière : parcours proche existant → TRAIL-11/12/40 ; plusieurs
 * contraintes → TRAIL-38 ; hors référentiel → TRAIL-39 ; affichage →
 * TRAIL-65 ; suggestion → TRAIL-17 ; trajet conseillé absent → TRAIL-31.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → SRV-DOM-040/042/043 ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `CONTRAINTE_DENIVELE_ACCEPTE`,
 *   `CONTRAINTE_DIFFICULTE_MAXIMALE`, `CONTRAINTE_POINTS_NON_RELIES`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_POINTS_NON_RELIES,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import {
  construireGraphe,
  construireTrajetChoisi,
  identifierContraintesBloquantes,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type ResultatContraintesBloquantes,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";

/** Jonctions / sentiers — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_G = "G";

const ID_S1 = "S1";
const ID_S2 = "S2";

/** Échelle de cotation de test : facile < moyen < difficile. */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const DENIVELE_ACCEPTE_BLOQUE_M = 500;
const DENIVELE_ACCEPTE_OK_M = 800;
const LONGUEUR_S1_M = 4_000;
const LONGUEUR_S2_M = 2_000;

const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 200 });
const PT_D: Point3d = Object.freeze({ lon: 55.42, lat: -21.12, alt: 200 });
const PT_C: Point3d = Object.freeze({ lon: 55.5, lat: -21.1, alt: 200 });
const PT_G: Point3d = Object.freeze({ lon: 55.52, lat: -21.1, alt: 200 });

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
  de: string;
  vers: string;
  longueurM: number;
  denivelePositifM: number;
  cotation: string;
  geometrie: readonly Point3d[];
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: params.de,
    jonctionArriveeId: params.vers,
    longueurM: params.longueurM,
    denivelePositifM: params.denivelePositifM,
    deniveleNegatifM: 0,
    cotation: params.cotation,
    geometrie: Object.freeze([...params.geometrie]),
    jonctionsDeclarees: Object.freeze([params.de, params.vers]),
  });
}

/** Réseau 1 — S1 A→B facile +800 m. */
const SENTIER_R1_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_B,
  longueurM: LONGUEUR_S1_M,
  denivelePositifM: 800,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_B],
});
const JONCTIONS_R1 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
]);

/** Réseau 2 — S1 A→B difficile +400 m. */
const SENTIER_R2_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_B,
  longueurM: LONGUEUR_S1_M,
  denivelePositifM: 400,
  cotation: COTATION_DIFFICILE,
  geometrie: [PT_A, PT_B],
});
const JONCTIONS_R2 = JONCTIONS_R1;

/** Réseau 3 — S1 A→D facile +800 ; S2 C→G facile +100 ; aucune jonction. */
const SENTIER_R3_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_D,
  longueurM: LONGUEUR_S1_M,
  denivelePositifM: 800,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_D],
});
const SENTIER_R3_S2 = sentier({
  id: ID_S2,
  de: ID_C,
  vers: ID_G,
  longueurM: LONGUEUR_S2_M,
  denivelePositifM: 100,
  cotation: COTATION_FACILE,
  geometrie: [PT_C, PT_G],
});
const JONCTIONS_R3 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_G, ...PT_G }),
]);

function construireGrapheTest(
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

function criteresBase(options: {
  departId: string;
  arriveeId: string;
  deniveleAccepteM: number;
  difficulteMaximale: string | null;
}) {
  return gelerProfond({
    departId: options.departId,
    arriveeId: options.arriveeId,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepteM: options.deniveleAccepteM,
    difficulteMaximale: options.difficulteMaximale,
  });
}

function tenterTrajetChoisi(
  graphe: GrapheSentiers,
  options: {
    departId: string;
    arriveeId: string;
    deniveleAccepteM: number;
    difficulteMaximale: string | null;
  },
): TrajetChoisi | null | undefined {
  return construireTrajetChoisi(
    gelerProfond({
      graphe,
      ...criteresBase(options),
    }),
  ) as TrajetChoisi | null | undefined;
}

function diagnostiquer(
  graphe: GrapheSentiers,
  options: {
    departId: string;
    arriveeId: string;
    deniveleAccepteM: number;
    difficulteMaximale: string | null;
  },
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    gelerProfond({
      graphe,
      ...criteresBase(options),
    }),
  );
  expect(resultat, "diagnostic contraintes bloquantes").toBeTruthy();
  return resultat;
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
    return String(
      co.code ??
        co.contrainte ??
        co.type ??
        co.enCause ??
        co.contrainteEnCause ??
        "",
    );
  });
}

function deniveleMinimalNecessaireM(
  resultat: ResultatContraintesBloquantes,
): number | null | undefined {
  const o = resultat as unknown as Record<string, unknown>;
  if (typeof o.deniveleMinimalNecessaireM === "number") {
    return o.deniveleMinimalNecessaireM;
  }
  if (typeof o.deniveleMinimalNecessaire === "number") {
    return o.deniveleMinimalNecessaire;
  }
  if (typeof o.deniveleMinimalM === "number") return o.deniveleMinimalM;

  const liste = (o.contraintes ??
    o.contraintesBloquantes ??
    []) as Record<string, unknown>[];
  for (const c of liste) {
    if (typeof c?.deniveleMinimalNecessaireM === "number") {
      return c.deniveleMinimalNecessaireM;
    }
    if (typeof c?.deniveleMinimalNecessaire === "number") {
      return c.deniveleMinimalNecessaire;
    }
    if (typeof c?.deniveleMinimalM === "number") return c.deniveleMinimalM;
  }
  return undefined;
}

function champParcoursProche(
  resultat: ResultatContraintesBloquantes,
): unknown {
  const o = resultat as unknown as Record<string, unknown>;
  if ("parcoursProche" in o) return o.parcoursProche;
  if ("parcours_proche" in o) return o.parcours_proche;
  if ("proche" in o) return o.proche;
  const it = o.itineraire as Record<string, unknown> | undefined;
  if (it && "parcoursProche" in it) return it.parcoursProche;
  return undefined;
}

function indiqueAucunParcoursProche(
  resultat: ResultatContraintesBloquantes,
): boolean {
  const o = resultat as unknown as Record<string, unknown>;
  if (o.aucunParcoursProche === true) return true;
  if (o.parcoursProcheTrouve === false) return true;
  if (o.parcoursProcheAbsent === true) return true;

  const msg = String(
    o.messageParcoursProche ??
      o.messageAucunParcoursProche ??
      o.message ??
      o.libelle ??
      "",
  ).toLowerCase();
  if (
    msg.includes("aucun parcours proche") ||
    msg.includes("parcours proche") && msg.includes("trouv")
  ) {
    return true;
  }

  const proche = champParcoursProche(resultat);
  return proche == null;
}

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiersOrdre(trajet: TrajetChoisi): string[] {
  const o = trajet as unknown as Record<string, unknown>;
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  expect(Array.isArray(passages), "passages").toBe(true);
  return passages.map(idSentier);
}

function extraitTraces(resultat: ResultatContraintesBloquantes): unknown[] {
  const o = resultat as unknown as Record<string, unknown>;
  const candidats = [
    o.trajetChoisi,
    o.trajet_choisi,
    o.itineraireChoisi,
    o.parcoursProche,
    o.parcours_proche,
    o.proche,
    o.trajetConseille,
    o.trajet_conseille,
    o.trace,
    o.geometrie,
    o.troncons,
    o.passages,
  ];
  return candidats.filter((c) => {
    if (c == null) return false;
    if (Array.isArray(c)) return c.length > 0;
    if (typeof c === "object") return Object.keys(c as object).length > 0;
    return true;
  });
}

function assertAucunTraceNiParcoursProche(
  diagnostic: ResultatContraintesBloquantes,
  libelle: string,
): void {
  expect(
    indiqueAucunParcoursProche(diagnostic),
    `${libelle} : indique qu'aucun parcours proche n'a été trouvé`,
  ).toBe(true);

  const proche = champParcoursProche(diagnostic);
  expect(
    proche == null ||
      (typeof proche === "object" &&
        Object.keys(proche as object).length === 0),
    `${libelle} : pas de parcours proche`,
  ).toBe(true);

  expect(
    extraitTraces(diagnostic),
    `${libelle} : aucun tracé (choisi / proche / conseillé)`,
  ).toEqual([]);
}

describe("CASE-TRAIL-13 — aucun parcours proche, aucun tracé", () => {
  it("test_CASE_TRAIL_13_aucun_parcours_proche_aucun_trace", () => {
    // ------------------------------------------------------------------
    // Recherche 1 — réseau 1 : dénivelé 500 < 800, sans difficulté
    // ------------------------------------------------------------------
    const graphe1 = construireGrapheTest([SENTIER_R1_S1], JONCTIONS_R1);
    const opts1 = {
      departId: ID_A,
      arriveeId: ID_B,
      deniveleAccepteM: DENIVELE_ACCEPTE_BLOQUE_M,
      difficulteMaximale: null as string | null,
    };

    const trajet1 = tenterTrajetChoisi(graphe1, opts1);
    expect(
      trajet1 == null ||
        (typeof trajet1 === "object" &&
          idsSentiersOrdre(trajet1 as TrajetChoisi).length === 0),
      "recherche 1 : aucun trajet choisi",
    ).toBe(true);

    const diag1 = diagnostiquer(graphe1, opts1);
    expect(codesContraintes(diag1)).toEqual([CONTRAINTE_DENIVELE_ACCEPTE]);
    expect(deniveleMinimalNecessaireM(diag1)).toBe(800);
    assertAucunTraceNiParcoursProche(diag1, "recherche 1");
    // Ne doit pas proposer S1 (dépasse la limite) comme parcours proche
    expect(champParcoursProche(diag1) == null).toBe(true);

    // ------------------------------------------------------------------
    // Recherche 2 — réseau 2 : 400 ≤ 500 mais difficile > moyen
    // ------------------------------------------------------------------
    const graphe2 = construireGrapheTest([SENTIER_R2_S1], JONCTIONS_R2);
    const opts2 = {
      departId: ID_A,
      arriveeId: ID_B,
      deniveleAccepteM: DENIVELE_ACCEPTE_BLOQUE_M,
      difficulteMaximale: COTATION_MOYEN,
    };

    const trajet2 = tenterTrajetChoisi(graphe2, opts2);
    expect(
      trajet2 == null ||
        (typeof trajet2 === "object" &&
          idsSentiersOrdre(trajet2 as TrajetChoisi).length === 0),
      "recherche 2 : aucun trajet choisi",
    ).toBe(true);

    const diag2 = diagnostiquer(graphe2, opts2);
    expect(codesContraintes(diag2)).toEqual([CONTRAINTE_DIFFICULTE_MAXIMALE]);
    expect(codesContraintes(diag2)).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);
    assertAucunTraceNiParcoursProche(diag2, "recherche 2");

    // ------------------------------------------------------------------
    // Recherche 3 — réseau 3 : A et C non reliés
    // ------------------------------------------------------------------
    const graphe3 = construireGrapheTest(
      [SENTIER_R3_S1, SENTIER_R3_S2],
      JONCTIONS_R3,
    );
    const opts3 = {
      departId: ID_A,
      arriveeId: ID_C,
      deniveleAccepteM: DENIVELE_ACCEPTE_BLOQUE_M,
      difficulteMaximale: null as string | null,
    };

    const trajet3 = tenterTrajetChoisi(graphe3, opts3);
    expect(
      trajet3 == null ||
        (typeof trajet3 === "object" &&
          idsSentiersOrdre(trajet3 as TrajetChoisi).length === 0),
      "recherche 3 : aucun trajet choisi jusqu'à C",
    ).toBe(true);

    const diag3 = diagnostiquer(graphe3, opts3);
    expect(codesContraintes(diag3)).toEqual([CONTRAINTE_POINTS_NON_RELIES]);
    expect(codesContraintes(diag3)).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);
    assertAucunTraceNiParcoursProche(diag3, "recherche 3");
    // Pas de ligne droite A→C ni parcours depuis un autre point (S2)
    const proche3 = champParcoursProche(diag3);
    expect(proche3 == null || proche3 === false).toBe(true);

    // Chaque recherche bloquée a bien au moins une contrainte
    expect(codesContraintes(diag1).length).toBeGreaterThan(0);
    expect(codesContraintes(diag2).length).toBeGreaterThan(0);
    expect(codesContraintes(diag3).length).toBeGreaterThan(0);

    // ------------------------------------------------------------------
    // Contrôle — réseau 1 avec 800 m : S1 utilisable, sans contrainte
    // ------------------------------------------------------------------
    const optsOk = {
      departId: ID_A,
      arriveeId: ID_B,
      deniveleAccepteM: DENIVELE_ACCEPTE_OK_M,
      difficulteMaximale: null as string | null,
    };
    const trajetOk = tenterTrajetChoisi(graphe1, optsOk);
    expect(trajetOk, "recherche 1 à 800 m : trajet choisi").toBeTruthy();
    expect(idsSentiersOrdre(trajetOk as TrajetChoisi)).toEqual([ID_S1]);

    const diagOk = diagnostiquer(graphe1, optsOk);
    expect(
      codesContraintes(diagOk),
      "aucune contrainte bloquante à 800 m",
    ).toEqual([]);
  });
});
