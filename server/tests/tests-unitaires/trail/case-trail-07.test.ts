/**
 * CASE-TRAIL-07 — Dénivelé accepté et difficulté maximale respectés
 * (SPEC-TRAIL-02 AC-2 ; REQ-003, REQ-008 ; équipe : filtre difficulté et
 * dénivelé positif sur toute la sortie).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Deux réseaux indépendants.
 *
 * Frontière : plus court / égalités → TRAIL-57 ; ajustement dépassement →
 * TRAIL-56 ; absence d'itinéraire → TRAIL-11/38/40 ; critères formulaire →
 * TRAIL-02 ; difficulté globale → TRAIL-23.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-042 constrained-path ;
 *   `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE`, `TYPE_SORTIE_ALLER_RETOUR`
 *   ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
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
const ID_M = "M";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_M1 = "M1";
const ID_M2 = "M2";
const ID_M3 = "M3";

/** Échelle de cotation de test : facile < moyen < difficile. */
const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

/** Points fictifs — réseaux indépendants (longueurs via `longueurM`). */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.4, lat: -21.1, alt: 200 });
const PT_M: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 200 });

/**
 * Réseau 1 — trois sentiers directs A→B (dénivelés dans le sens A→B).
 * | S1 | 5 km | +900 / −100 | moyen     |
 * | S2 | 7 km | +600 / −200 | difficile |
 * | S3 | 9 km | +400 / −300 | facile    |
 */
const SENTIER_S1: SentierReferentiel = Object.freeze({
  id: ID_S1,
  nom: "S1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 5000,
  denivelePositifM: 900,
  deniveleNegatifM: 100,
  cotation: COTATION_MOYEN,
  geometrie: Object.freeze([PT_A, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const SENTIER_S2: SentierReferentiel = Object.freeze({
  id: ID_S2,
  nom: "S2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 7000,
  denivelePositifM: 600,
  deniveleNegatifM: 200,
  cotation: COTATION_DIFFICILE,
  geometrie: Object.freeze([
    PT_A,
    Object.freeze({ lon: 55.35, lat: -21.105, alt: 200 }),
    PT_B,
  ]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const SENTIER_S3: SentierReferentiel = Object.freeze({
  id: ID_S3,
  nom: "S3",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_B,
  longueurM: 9000,
  denivelePositifM: 400,
  deniveleNegatifM: 300,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([
    PT_A,
    Object.freeze({ lon: 55.35, lat: -21.095, alt: 200 }),
    PT_B,
  ]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_B]),
});

const JONCTIONS_RESEAU_1 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
]);

/**
 * Réseau 2 — M1/M2 : A→M ; M3 : M→B ; tous « facile », D− = 0, sans
 * difficulté maximale. Chemin le plus court jusqu'à M = M1 (2 km < 4 km).
 */
const SENTIER_M1: SentierReferentiel = Object.freeze({
  id: ID_M1,
  nom: "M1",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_M,
  longueurM: 2000,
  denivelePositifM: 500,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_A, PT_M]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_M]),
});

const SENTIER_M2: SentierReferentiel = Object.freeze({
  id: ID_M2,
  nom: "M2",
  jonctionDepartId: ID_A,
  jonctionArriveeId: ID_M,
  longueurM: 4000,
  denivelePositifM: 100,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([
    PT_A,
    Object.freeze({ lon: 55.32, lat: -21.11, alt: 200 }),
    PT_M,
  ]),
  jonctionsDeclarees: Object.freeze([ID_A, ID_M]),
});

const SENTIER_M3: SentierReferentiel = Object.freeze({
  id: ID_M3,
  nom: "M3",
  jonctionDepartId: ID_M,
  jonctionArriveeId: ID_B,
  longueurM: 3000,
  denivelePositifM: 400,
  deniveleNegatifM: 0,
  cotation: COTATION_FACILE,
  geometrie: Object.freeze([PT_M, PT_B]),
  jonctionsDeclarees: Object.freeze([ID_M, ID_B]),
});

const JONCTIONS_RESEAU_2 = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_M, ...PT_M }),
  Object.freeze({ id: ID_B, ...PT_B }),
]);

/** Essais réseau 1 — table Gherkin (n°, type, D+ accepté, difficulté, attendu). */
const ESSAIS_RESEAU_1 = Object.freeze([
  Object.freeze({
    n: 1,
    allerRetour: false,
    deniveleAccepteM: 900,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S1,
    longueurKmAttendu: 5,
    denivelePositifAttenduM: 900,
  }),
  Object.freeze({
    n: 2,
    allerRetour: false,
    deniveleAccepteM: 899,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S2,
    longueurKmAttendu: 7,
    denivelePositifAttenduM: 600,
  }),
  Object.freeze({
    n: 3,
    allerRetour: true,
    deniveleAccepteM: 1000,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S1,
    longueurKmAttendu: 10,
    denivelePositifAttenduM: 1000, // 900 + 100 (D− aller → montées retour)
  }),
  Object.freeze({
    n: 4,
    allerRetour: true,
    deniveleAccepteM: 999,
    difficulteMaximale: null as string | null,
    sentierAttendu: ID_S2,
    longueurKmAttendu: 14,
    denivelePositifAttenduM: 800, // 600 + 200
  }),
  Object.freeze({
    n: 5,
    allerRetour: false,
    deniveleAccepteM: 900,
    difficulteMaximale: COTATION_MOYEN,
    sentierAttendu: ID_S1,
    longueurKmAttendu: 5,
    denivelePositifAttenduM: 900,
  }),
  Object.freeze({
    n: 6,
    allerRetour: false,
    deniveleAccepteM: 899,
    difficulteMaximale: COTATION_MOYEN,
    sentierAttendu: ID_S3,
    longueurKmAttendu: 9,
    denivelePositifAttenduM: 400,
  }),
  Object.freeze({
    n: 7,
    allerRetour: false,
    deniveleAccepteM: 900,
    difficulteMaximale: COTATION_FACILE,
    sentierAttendu: ID_S3,
    longueurKmAttendu: 9,
    denivelePositifAttenduM: 400,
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

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function passagesAller(trajet: TrajetChoisi): PassageTrajet[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  expect(Array.isArray(passages), "liste de passages").toBe(true);
  return passages.filter((p) => {
    const sens =
      (p as unknown as Record<string, unknown>).sens ??
      (p as unknown as Record<string, unknown>).sensPassage;
    if (sens == null) return true;
    const t = enTexte(sens).toLowerCase();
    return !t.includes("retour");
  });
}

function idsSentiersAller(trajet: TrajetChoisi): string[] {
  return passagesAller(trajet).map(idSentier);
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

function construireTrajet(
  graphe: GrapheSentiers,
  options: {
    allerRetour: boolean;
    deniveleAccepteM: number;
    difficulteMaximale: string | null;
  },
): TrajetChoisi {
  const trajet = construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_B,
      typeSortie: options.allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour: options.allerRetour,
      deniveleAccepteM: options.deniveleAccepteM,
      difficulteMaximale: options.difficulteMaximale,
    }),
  );
  expect(trajet, "trajet choisi construit A→B").toBeTruthy();
  return trajet!;
}

describe("CASE-TRAIL-07 — dénivelé et difficulté respectés", () => {
  it("test_CASE_TRAIL_07_denivele_et_difficulte_respectes", () => {
    // ------------------------------------------------------------------
    // Réseau 1 — 7 essais (limites exactes et limite − 1 m)
    // ------------------------------------------------------------------
    const graphe1 = construireGrapheTest(
      [SENTIER_S1, SENTIER_S2, SENTIER_S3],
      JONCTIONS_RESEAU_1,
    );

    for (const essai of ESSAIS_RESEAU_1) {
      const trajet = construireTrajet(graphe1, {
        allerRetour: essai.allerRetour,
        deniveleAccepteM: essai.deniveleAccepteM,
        difficulteMaximale: essai.difficulteMaximale,
      });

      const idsAller = idsSentiersAller(trajet);
      expect(
        idsAller,
        `essai ${essai.n} : sentier(s) aller attendu(s)`,
      ).toEqual([essai.sentierAttendu]);

      const longKm = longueurKm(trajet);
      expect(longKm, `essai ${essai.n} : longueur exposée`).not.toBeNull();
      expect(longKm, `essai ${essai.n} : longueur de toute la sortie`).toBe(
        essai.longueurKmAttendu,
      );

      const dPlus = denivelePositifM(trajet);
      expect(
        dPlus,
        `essai ${essai.n} : dénivelé positif de toute la sortie`,
      ).not.toBeNull();
      expect(dPlus).toBe(essai.denivelePositifAttenduM);
      expect(dPlus!).toBeLessThanOrEqual(essai.deniveleAccepteM);
    }

    // Essais 3 et 4 : D− de l'aller compté au retour (pas seul l'aller,
    // pas 2× le D+ aller).
    const arS1 = construireTrajet(graphe1, {
      allerRetour: true,
      deniveleAccepteM: 1000,
      difficulteMaximale: null,
    });
    expect(denivelePositifM(arS1)).toBe(1000);
    expect(denivelePositifM(arS1)).not.toBe(900);
    expect(denivelePositifM(arS1)).not.toBe(1800);

    const arS2 = construireTrajet(graphe1, {
      allerRetour: true,
      deniveleAccepteM: 999,
      difficulteMaximale: null,
    });
    expect(denivelePositifM(arS2)).toBe(800);
    expect(denivelePositifM(arS2)).not.toBe(600);
    expect(denivelePositifM(arS2)).not.toBe(1200);

    // ------------------------------------------------------------------
    // Réseau 2 — plus court jusqu'à M = M1, mais M1+M3 dépasse 600 m
    // ------------------------------------------------------------------
    const graphe2 = construireGrapheTest(
      [SENTIER_M1, SENTIER_M2, SENTIER_M3],
      JONCTIONS_RESEAU_2,
    );

    // Précondition revue : M1 est bien le plus court A→M (2 km < 4 km)
    expect(SENTIER_M1.longueurM).toBeLessThan(SENTIER_M2.longueurM!);
    expect(SENTIER_M1.longueurM! + SENTIER_M3.longueurM!).toBe(5000);
    expect(SENTIER_M1.denivelePositifM! + SENTIER_M3.denivelePositifM!).toBe(
      900,
    );
    expect(900).toBeGreaterThan(600);

    const trajetR2 = construireTrajet(graphe2, {
      allerRetour: false,
      deniveleAccepteM: 600,
      difficulteMaximale: null,
    });

    expect(
      idsSentiersAller(trajetR2),
      "réseau 2 : M2 puis M3 (pas le plus court M1+M3)",
    ).toEqual([ID_M2, ID_M3]);
    expect(idsSentiersAller(trajetR2)).not.toContain(ID_M1);

    expect(longueurKm(trajetR2)).toBe(7);
    expect(denivelePositifM(trajetR2)).toBe(500);
    expect(denivelePositifM(trajetR2)!).toBeLessThanOrEqual(600);
    // Refus implicite du chemin M1+M3 (900 m > 600)
    expect(longueurKm(trajetR2)).not.toBe(5);
    expect(denivelePositifM(trajetR2)).not.toBe(900);
  });
});
