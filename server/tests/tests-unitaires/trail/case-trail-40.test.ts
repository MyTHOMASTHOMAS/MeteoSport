/**
 * CASE-TRAIL-40 — Difficulté maximale trop basse : parcours proche
 * (SPEC-TRAIL-03 AC-6 ; REQ-003, REQ-008 ; équipe : filtre difficulté).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`).
 *
 * Frontière : dénivelé + difficulté → TRAIL-38 ; aucun parcours proche →
 * TRAIL-13 ; filtre sur trajet valide → TRAIL-07 ; affichage → TRAIL-65 ;
 * dénivelé seul → TRAIL-11.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`,
 *   `identifierContraintesBloquantes` ← `server/src/domain/trail/index.js`
 *   (SRV-DOM-049 → 040/042/043 ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_PARCOURS_PROCHE`,
 *   `CONTRAINTE_DIFFICULTE_MAXIMALE`, `CONTRAINTE_DENIVELE_ACCEPTE`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  TYPE_PARCOURS_PROCHE,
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
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const ID_A = "A";
const ID_B = "B";
const ID_N = "N";
const ID_P = "P";
const ID_Q = "Q";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";

/** Échelle de cotation de test : facile < moyen < difficile. */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const DENIVELE_ACCEPTE_M = 1_000;

const PT_A: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.45, lat: -21.1, alt: 200 });
const PT_N: Point3d = Object.freeze({ lon: 55.4, lat: -21.14, alt: 200 });
const PT_P: Point3d = Object.freeze({ lon: 55.38, lat: -21.12, alt: 200 });
const PT_Q: Point3d = Object.freeze({ lon: 55.42, lat: -21.13, alt: 200 });

/**
 * Référentiel — tableau Gherkin (D− = 0).
 * | S1 | A→B | 4 km | +800 | difficile |
 * | S2 | A→N | 5 km | +600 | moyen     |
 * | S3 | A→P | 3 km | +900 | difficile |
 * | S4 | A→Q | 3 km | +500 | facile    |
 */
function sentier(params: {
  id: string;
  vers: string;
  longueurM: number;
  denivelePositifM: number;
  cotation: string;
  geometrie: readonly Point3d[];
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: ID_A,
    jonctionArriveeId: params.vers,
    longueurM: params.longueurM,
    denivelePositifM: params.denivelePositifM,
    deniveleNegatifM: 0,
    cotation: params.cotation,
    geometrie: Object.freeze([...params.geometrie]),
    jonctionsDeclarees: Object.freeze([ID_A, params.vers]),
  });
}

const SENTIER_S1 = sentier({
  id: ID_S1,
  vers: ID_B,
  longueurM: 4_000,
  denivelePositifM: 800,
  cotation: COTATION_DIFFICILE,
  geometrie: [PT_A, PT_B],
});
const SENTIER_S2 = sentier({
  id: ID_S2,
  vers: ID_N,
  longueurM: 5_000,
  denivelePositifM: 600,
  cotation: COTATION_MOYEN,
  geometrie: [PT_A, PT_N],
});
const SENTIER_S3 = sentier({
  id: ID_S3,
  vers: ID_P,
  longueurM: 3_000,
  denivelePositifM: 900,
  cotation: COTATION_DIFFICILE,
  geometrie: [PT_A, PT_P],
});
const SENTIER_S4 = sentier({
  id: ID_S4,
  vers: ID_Q,
  longueurM: 3_000,
  denivelePositifM: 500,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_Q],
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_N, ...PT_N }),
  Object.freeze({ id: ID_P, ...PT_P }),
  Object.freeze({ id: ID_Q, ...PT_Q }),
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
      sentiers: [SENTIER_S1, SENTIER_S2, SENTIER_S3, SENTIER_S4],
      jonctions: [...JONCTIONS],
    }),
  );
  expect(graphe, "graphe S1..S4").toBeTruthy();
  return graphe;
}

function criteres(difficulteMaximale: string) {
  return gelerProfond({
    departId: ID_A,
    arriveeId: ID_B,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepteM: DENIVELE_ACCEPTE_M,
    difficulteMaximale,
  });
}

function tenterTrajet(
  graphe: GrapheSentiers,
  difficulteMaximale: string,
): TrajetChoisi | null | undefined {
  return construireTrajetChoisi(
    gelerProfond({ graphe, ...criteres(difficulteMaximale) }),
  );
}

function diagnostiquer(
  graphe: GrapheSentiers,
  difficulteMaximale: string,
): ResultatContraintesBloquantes {
  const resultat = identifierContraintesBloquantes(
    gelerProfond({ graphe, ...criteres(difficulteMaximale) }),
  );
  expect(resultat, "diagnostic").toBeTruthy();
  return resultat;
}

function codesContraintes(resultat: ResultatContraintesBloquantes): string[] {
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

function deniveleMinimalNecessaireM(
  resultat: ResultatContraintesBloquantes,
): number | null | undefined {
  const o = resultat as unknown as Record<string, unknown>;
  if ("deniveleMinimalNecessaireM" in o) {
    return o.deniveleMinimalNecessaireM as number | null | undefined;
  }
  if ("deniveleMinimalNecessaire" in o) {
    return o.deniveleMinimalNecessaire as number | null | undefined;
  }
  if ("deniveleMinimalM" in o) {
    return o.deniveleMinimalM as number | null | undefined;
  }
  const liste = (o.contraintes ?? o.contraintesBloquantes ?? []) as Record<
    string,
    unknown
  >[];
  for (const c of liste) {
    if (c && "deniveleMinimalNecessaireM" in c) {
      return c.deniveleMinimalNecessaireM as number | null | undefined;
    }
    if (c && "deniveleMinimalNecessaire" in c) {
      return c.deniveleMinimalNecessaire as number | null | undefined;
    }
    if (c && "deniveleMinimalM" in c) {
      return c.deniveleMinimalM as number | null | undefined;
    }
  }
  return undefined;
}

function parcoursProcheDuResultat(
  resultat: ResultatContraintesBloquantes,
): TrajetChoisi {
  const o = resultat as unknown as Record<string, unknown>;
  const proche =
    o.parcoursProche ??
    o.parcours_proche ??
    o.proche ??
    (o.itineraire as Record<string, unknown> | undefined)?.parcoursProche;
  expect(
    proche !== null && typeof proche === "object",
    "parcours proche présent",
  ).toBe(true);
  return proche as TrajetChoisi;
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

function finParcoursId(parcours: TrajetChoisi): string {
  const o = parcours as unknown as Record<string, unknown>;
  const direct = o.arriveeId ?? o.finId ?? o.jonctionArriveeId;
  if (direct != null && enTexte(direct) !== "") return enTexte(direct);
  const passages = (o.passages ?? o.troncons ?? []) as PassageTrajet[];
  if (!Array.isArray(passages) || passages.length === 0) return "";
  const dernier = passages[passages.length - 1] as unknown as Record<
    string,
    unknown
  >;
  return enTexte(
    dernier.arriveeId ??
      dernier.jonctionArriveeId ??
      dernier.finId ??
      dernier.versId ??
      "",
  );
}

function denivelePositifM(parcours: TrajetChoisi): number | null {
  const o = parcours as unknown as Record<string, unknown>;
  if (typeof o.denivelePositifM === "number") return o.denivelePositifM;
  if (typeof o.denivelePositif === "number") return o.denivelePositif;
  return null;
}

function cotationParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const c =
    o.cotation ?? o.difficulte ?? o.difficulteGlobale ?? o.cotationMaximale;
  return c == null ? null : enTexte(c);
}

function typeParcours(parcours: TrajetChoisi): string | null {
  const o = parcours as unknown as Record<string, unknown>;
  const t = o.type ?? o.typeTrajet ?? o.typeTrace;
  return t == null ? null : enTexte(t);
}

function longueurKm(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

describe("CASE-TRAIL-40 — difficulté bloquante avec parcours proche", () => {
  it("test_CASE_TRAIL_40_difficulte_bloquante_avec_parcours_proche", () => {
    // Préconditions résultat attendu
    expect(SENTIER_S1.denivelePositifM).toBeLessThanOrEqual(DENIVELE_ACCEPTE_M);
    expect(SENTIER_S1.cotation).toBe(COTATION_DIFFICILE);
    // S3 : dénivelé le plus proche de 1000, mais trop difficile
    expect(DENIVELE_ACCEPTE_M - SENTIER_S3.denivelePositifM!).toBe(100);
    expect(DENIVELE_ACCEPTE_M - SENTIER_S2.denivelePositifM!).toBe(400);
    expect(DENIVELE_ACCEPTE_M - SENTIER_S4.denivelePositifM!).toBe(500);
    expect(SENTIER_S3.cotation).toBe(COTATION_DIFFICILE);
    expect(SENTIER_S2.cotation).toBe(COTATION_MOYEN);

    const graphe = construireGrapheTest();

    // ------------------------------------------------------------------
    // Difficulté max « moyen » : bloque A→B, propose S2→N
    // ------------------------------------------------------------------
    const trajetBloque = tenterTrajet(graphe, COTATION_MOYEN);
    const jusquaB =
      trajetBloque != null &&
      typeof trajetBloque === "object" &&
      (finParcoursId(trajetBloque) === ID_B ||
        idsSentiersOrdre(trajetBloque).includes(ID_S1));
    expect(jusquaB, "aucun trajet choisi jusqu'à B").toBe(false);

    const diag = diagnostiquer(graphe, COTATION_MOYEN);
    expect(codesContraintes(diag)).toEqual([CONTRAINTE_DIFFICULTE_MAXIMALE]);
    expect(codesContraintes(diag)).not.toContain(CONTRAINTE_DENIVELE_ACCEPTE);

    const min = deniveleMinimalNecessaireM(diag);
    expect(
      min == null || Number.isNaN(min),
      "aucun dénivelé minimal nécessaire",
    ).toBe(true);

    const proche = parcoursProcheDuResultat(diag);
    expect(idsSentiersOrdre(proche)).toEqual([ID_S2]);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S3);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S4);
    expect(idsSentiersOrdre(proche)).not.toContain(ID_S1);
    expect(finParcoursId(proche)).toBe(ID_N);
    expect(finParcoursId(proche)).not.toBe(ID_B);

    const dPlus = denivelePositifM(proche);
    expect(dPlus).toBe(600);
    expect(dPlus!).toBeLessThanOrEqual(DENIVELE_ACCEPTE_M);

    const cot = cotationParcours(proche);
    if (cot != null) {
      expect(cot).toBe(COTATION_MOYEN);
    }
    // Cotation égale à la difficulté maximale acceptée (S2)
    expect(SENTIER_S2.cotation).toBe(COTATION_MOYEN);

    const type = typeParcours(proche);
    if (type != null) {
      expect(type).toBe(TYPE_PARCOURS_PROCHE);
    }

    // ------------------------------------------------------------------
    // Difficulté max « difficile » : trajet S1 jusqu'à B, sans contrainte
    // ------------------------------------------------------------------
    const trajetOk = tenterTrajet(graphe, COTATION_DIFFICILE);
    expect(trajetOk, "trajet choisi avec difficulté difficile").toBeTruthy();
    expect(idsSentiersOrdre(trajetOk as TrajetChoisi)).toEqual([ID_S1]);
    expect(finParcoursId(trajetOk as TrajetChoisi)).toBe(ID_B);
    expect(longueurKm(trajetOk as TrajetChoisi)).toBe(4);
    expect(denivelePositifM(trajetOk as TrajetChoisi)).toBe(800);

    const diagOk = diagnostiquer(graphe, COTATION_DIFFICILE);
    expect(codesContraintes(diagOk)).toEqual([]);
  });
});
