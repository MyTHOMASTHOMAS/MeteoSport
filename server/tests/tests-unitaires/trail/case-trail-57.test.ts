/**
 * CASE-TRAIL-57 — Le plus court itinéraire conforme est choisi
 * (SPEC-TRAIL-02 AC-7, cas limite 3 ; REQ-003 ; équipe ; P-9 égalité).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). ADR-007 : égalités départagées par id.
 *
 * Frontière : limites dénivelé/difficulté → TRAIL-07 ; état → TRAIL-08 ;
 * ajustement → TRAIL-09 ; suggestion → TRAIL-42/51 ; conseillé → TRAIL-59.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-042 constrained-path ;
 *   `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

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

const ID_A = "A";
const ID_B = "B";
const ID_M = "M";
const ID_C = "C";
const ID_D = "D";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";
const ID_S6 = "S6";

const COTATION_FACILE = "facile";
const COTATION_DIFFICILE = "difficile";

/** Points fictifs — réseaux A/M/B et C/D indépendants. */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_M: Point3d = Object.freeze({ lon: 55.33, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.37, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.5, lat: -21.2, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.55, lat: -21.2, alt: 100 });

function sentier(params: {
  id: string;
  de: string;
  vers: string;
  longueurM: number;
  dPlus: number;
  cotation: string;
  geometrie: readonly Point3d[];
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: params.de,
    jonctionArriveeId: params.vers,
    longueurM: params.longueurM,
    denivelePositifM: params.dPlus,
    deniveleNegatifM: 0,
    cotation: params.cotation,
    geometrie: Object.freeze([...params.geometrie]),
    jonctionsDeclarees: Object.freeze([params.de, params.vers]),
  });
}

/** Réseau 1 — A→B : S1 (8 km), S2+S3 (7 km), S4 (6 km). */
const SENTIER_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_B,
  longueurM: 8000,
  dPlus: 200,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_B],
});
const SENTIER_S2 = sentier({
  id: ID_S2,
  de: ID_A,
  vers: ID_M,
  longueurM: 3000,
  dPlus: 200,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_M],
});
const SENTIER_S3 = sentier({
  id: ID_S3,
  de: ID_M,
  vers: ID_B,
  longueurM: 4000,
  dPlus: 300,
  cotation: COTATION_FACILE,
  geometrie: [PT_M, PT_B],
});
/** Plus court, mais D+ 900 et cotation difficile — ni plus plat ni plus facile. */
const SENTIER_S4 = sentier({
  id: ID_S4,
  de: ID_A,
  vers: ID_B,
  longueurM: 6000,
  dPlus: 900,
  cotation: COTATION_DIFFICILE,
  geometrie: [
    PT_A,
    Object.freeze({ lon: 55.335, lat: -21.11, alt: 400 }),
    PT_B,
  ],
});

/**
 * Réseau 2 — C→D : S5 et S6 exactement 5 km.
 * S5 : D+ 300, difficile ; S6 : D+ 100, facile — seul l'id départage (P-9).
 */
const SENTIER_S5 = sentier({
  id: ID_S5,
  de: ID_C,
  vers: ID_D,
  longueurM: 5000,
  dPlus: 300,
  cotation: COTATION_DIFFICILE,
  geometrie: [PT_C, PT_D],
});
const SENTIER_S6 = sentier({
  id: ID_S6,
  de: ID_C,
  vers: ID_D,
  longueurM: 5000,
  dPlus: 100,
  cotation: COTATION_FACILE,
  geometrie: [
    PT_C,
    Object.freeze({ lon: 55.525, lat: -21.21, alt: 100 }),
    PT_D,
  ],
});

const JONCTIONS_AB = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_M, ...PT_M }),
  Object.freeze({ id: ID_B, ...PT_B }),
]);
const JONCTIONS_CD = Object.freeze([
  Object.freeze({ id: ID_C, ...PT_C }),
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

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiers(trajet: TrajetChoisi): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  expect(Array.isArray(passages), "un seul trajet = liste de passages").toBe(
    true,
  );
  return passages.map(idSentier);
}

function longueurKm(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

function nombreTrajets(resultat: unknown): number {
  if (resultat == null) return 0;
  if (typeof resultat !== "object") return 0;
  const o = resultat as Record<string, unknown>;
  if (Array.isArray(o.itineraires) || Array.isArray(o.trajets)) {
    return (
      (o.itineraires as unknown[] | undefined)?.length ??
      (o.trajets as unknown[]).length
    );
  }
  if (o.trajetChoisi != null || o.passages != null || o.troncons != null) {
    return 1;
  }
  return 1;
}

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

function construire(
  graphe: GrapheSentiers,
  departId: string,
  arriveeId: string,
  deniveleAccepteM: number,
): TrajetChoisi {
  const trajet = construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId,
      arriveeId,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: false,
      deniveleAccepteM,
      difficulteMaximale: null,
    }),
  );
  expect(trajet, "un seul trajet choisi").toBeTruthy();
  expect(nombreTrajets(trajet)).toBe(1);
  return trajet!;
}

describe("CASE-TRAIL-57 — itinéraire le plus court choisi", () => {
  it("test_CASE_TRAIL_57_itineraire_le_plus_court_choisi", () => {
    // Préconditions revue : S4 plus court mais pas plus plat ni plus facile
    expect(SENTIER_S4.longueurM).toBeLessThan(
      SENTIER_S2.longueurM! + SENTIER_S3.longueurM!,
    );
    expect(SENTIER_S4.longueurM).toBeLessThan(SENTIER_S1.longueurM!);
    expect(SENTIER_S4.denivelePositifM).toBeGreaterThan(
      SENTIER_S1.denivelePositifM!,
    );
    expect(SENTIER_S4.denivelePositifM).toBeGreaterThan(
      SENTIER_S2.denivelePositifM! + SENTIER_S3.denivelePositifM!,
    );
    expect(SENTIER_S4.cotation).toBe(COTATION_DIFFICILE);

    // S5 / S6 : même longueur exacte ; S5 plus dur (id seul départage)
    expect(SENTIER_S5.longueurM).toBe(SENTIER_S6.longueurM);
    expect(SENTIER_S5.longueurM).toBe(5000);
    expect(SENTIER_S5.denivelePositifM).toBeGreaterThan(
      SENTIER_S6.denivelePositifM!,
    );
    expect(SENTIER_S5.cotation).toBe(COTATION_DIFFICILE);
    expect(SENTIER_S6.cotation).toBe(COTATION_FACILE);
    expect(ID_S5 < ID_S6).toBe(true);

    const sentiersAB = [SENTIER_S1, SENTIER_S2, SENTIER_S3, SENTIER_S4];
    const sentiersCD = [SENTIER_S5, SENTIER_S6];

    // ------------------------------------------------------------------
    // Ordre nominal des données
    // ------------------------------------------------------------------
    const grapheAB = construireGrapheTest(sentiersAB, JONCTIONS_AB);
    const grapheCD = construireGrapheTest(sentiersCD, JONCTIONS_CD);

    // Dénivelé 1000 m → S4 (6 km), plus court conforme
    const t1000 = construire(grapheAB, ID_A, ID_B, 1000);
    expect(idsSentiers(t1000)).toEqual([ID_S4]);
    expect(longueurKm(t1000)).toBe(6);
    expect(idsSentiers(t1000)).not.toEqual([ID_S1]);
    expect(idsSentiers(t1000)).not.toEqual([ID_S2, ID_S3]);

    // Dénivelé 600 m → S2 puis S3 (7 km) ; S4 exclu (900 > 600)
    const t600 = construire(grapheAB, ID_A, ID_B, 600);
    expect(idsSentiers(t600)).toEqual([ID_S2, ID_S3]);
    expect(longueurKm(t600)).toBe(7);
    expect(idsSentiers(t600)).not.toContain(ID_S4);
    expect(idsSentiers(t600)).not.toEqual([ID_S1]);

    // Distances égales → S5 (P-9 : ordre des identifiants, pas D+/cotation)
    const tEgal = construire(grapheCD, ID_C, ID_D, 1000);
    expect(idsSentiers(tEgal)).toEqual([ID_S5]);
    expect(longueurKm(tEgal)).toBe(5);
    expect(idsSentiers(tEgal)).not.toEqual([ID_S6]);

    // ------------------------------------------------------------------
    // Mêmes constructions avec sentiers et jonctions en ordre inverse
    // ------------------------------------------------------------------
    const grapheABInv = construireGrapheTest(
      [...sentiersAB].reverse(),
      [...JONCTIONS_AB].reverse(),
    );
    const grapheCDInv = construireGrapheTest(
      [...sentiersCD].reverse(),
      [...JONCTIONS_CD].reverse(),
    );

    const t1000Inv = construire(grapheABInv, ID_A, ID_B, 1000);
    const t600Inv = construire(grapheABInv, ID_A, ID_B, 600);
    const tEgalInv = construire(grapheCDInv, ID_C, ID_D, 1000);

    expect(idsSentiers(t1000Inv)).toEqual(idsSentiers(t1000));
    expect(longueurKm(t1000Inv)).toBe(longueurKm(t1000));
    expect(idsSentiers(t600Inv)).toEqual(idsSentiers(t600));
    expect(longueurKm(t600Inv)).toBe(longueurKm(t600));
    expect(idsSentiers(tEgalInv)).toEqual(idsSentiers(tEgal));
    expect(longueurKm(tEgalInv)).toBe(longueurKm(tEgal));
  });
});
