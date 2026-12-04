/**
 * CASE-TRAIL-56 — Dépassement après un ajustement : avertissement non bloquant
 * (SPEC-TRAIL-02 AC-6, cas limite 2 ; REQ-003, REQ-008 ; équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Trajet S1+S2 rétabli avant chaque essai.
 *
 * Frontière : limites à la construction → TRAIL-07 ; hors réf. → TRAIL-10 ;
 * recalculs → TRAIL-09 ; affichage → TRAIL-63 ; difficulté globale → TRAIL-23.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`, `ajusterTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-042 constrained-path, SRV-DOM-045
 *   route-adjustment ; `signature-server-domain.md`)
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
  ajusterTrajetChoisi,
  construireGraphe,
  construireTrajetChoisi,
  type GrapheSentiers,
  type PassageTrajet,
  type Point3d,
  type SentierReferentiel,
  type TrajetChoisi,
} from "../../../src/domain/trail/index.js";

const ID_A = "A";
const ID_B = "B";
const ID_C = "C";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";
const ID_S6 = "S6";

const COTATION_FACILE = "facile";
const COTATION_MOYEN = "moyen";
const COTATION_DIFFICILE = "difficile";

const LONGUEUR_M = 3000;

const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 200 });
const PT_B: Point3d = Object.freeze({ lon: 55.33, lat: -21.1, alt: 500 });
const PT_C: Point3d = Object.freeze({ lon: 55.36, lat: -21.1, alt: 400 });

/**
 * Sentiers — Données CASE (dénivelés sens aller, 3 km chacun).
 * | S1 | A→B | +300 / −100 | facile    |
 * | S2 | B→C | +200 / −50  | moyen     |
 * | S3 | B→C | +500 / −150 | moyen     |
 * | S4 | B→C | +200 / −100 | difficile |
 * | S5 | B→C | +600 / −150 | difficile |
 * | S6 | B→C | +400 / −50  | moyen     |
 */
function sentier(params: {
  id: string;
  de: string;
  vers: string;
  dPlus: number;
  dMoins: number;
  cotation: string;
  geometrie: readonly Point3d[];
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: params.de,
    jonctionArriveeId: params.vers,
    longueurM: LONGUEUR_M,
    denivelePositifM: params.dPlus,
    deniveleNegatifM: params.dMoins,
    cotation: params.cotation,
    geometrie: Object.freeze([...params.geometrie]),
    jonctionsDeclarees: Object.freeze([params.de, params.vers]),
  });
}

const SENTIER_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_B,
  dPlus: 300,
  dMoins: 100,
  cotation: COTATION_FACILE,
  geometrie: [PT_A, PT_B],
});
const SENTIER_S2 = sentier({
  id: ID_S2,
  de: ID_B,
  vers: ID_C,
  dPlus: 200,
  dMoins: 50,
  cotation: COTATION_MOYEN,
  geometrie: [PT_B, PT_C],
});
const SENTIER_S3 = sentier({
  id: ID_S3,
  de: ID_B,
  vers: ID_C,
  dPlus: 500,
  dMoins: 150,
  cotation: COTATION_MOYEN,
  geometrie: [
    PT_B,
    Object.freeze({ lon: 55.34, lat: -21.105, alt: 450 }),
    PT_C,
  ],
});
const SENTIER_S4 = sentier({
  id: ID_S4,
  de: ID_B,
  vers: ID_C,
  dPlus: 200,
  dMoins: 100,
  cotation: COTATION_DIFFICILE,
  geometrie: [
    PT_B,
    Object.freeze({ lon: 55.34, lat: -21.095, alt: 450 }),
    PT_C,
  ],
});
const SENTIER_S5 = sentier({
  id: ID_S5,
  de: ID_B,
  vers: ID_C,
  dPlus: 600,
  dMoins: 150,
  cotation: COTATION_DIFFICILE,
  geometrie: [
    PT_B,
    Object.freeze({ lon: 55.345, lat: -21.11, alt: 480 }),
    PT_C,
  ],
});
const SENTIER_S6 = sentier({
  id: ID_S6,
  de: ID_B,
  vers: ID_C,
  dPlus: 400,
  dMoins: 50,
  cotation: COTATION_MOYEN,
  geometrie: [
    PT_B,
    Object.freeze({ lon: 55.345, lat: -21.09, alt: 420 }),
    PT_C,
  ],
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
]);

/** Essais Gherkin — avertissements dénivelé / difficulté. */
const ESSAIS = Object.freeze([
  Object.freeze({
    n: 1,
    allerRetour: false,
    deniveleAccepteM: 700,
    difficulteMaximale: COTATION_MOYEN as string | null,
    nouveau: ID_S3,
    deniveleAttenduM: 800,
    avertDenivele: true,
    avertDifficulte: false,
  }),
  Object.freeze({
    n: 2,
    allerRetour: false,
    deniveleAccepteM: 700,
    difficulteMaximale: COTATION_MOYEN as string | null,
    nouveau: ID_S4,
    deniveleAttenduM: 500,
    avertDenivele: false,
    avertDifficulte: true,
  }),
  Object.freeze({
    n: 3,
    allerRetour: false,
    deniveleAccepteM: 700,
    difficulteMaximale: COTATION_MOYEN as string | null,
    nouveau: ID_S5,
    deniveleAttenduM: 900,
    avertDenivele: true,
    avertDifficulte: true,
  }),
  Object.freeze({
    n: 4,
    allerRetour: false,
    deniveleAccepteM: 700,
    difficulteMaximale: COTATION_MOYEN as string | null,
    nouveau: ID_S6,
    deniveleAttenduM: 700,
    avertDenivele: false,
    avertDifficulte: false,
  }),
  Object.freeze({
    n: 5,
    allerRetour: false,
    deniveleAccepteM: 700,
    difficulteMaximale: null as string | null,
    nouveau: ID_S4,
    deniveleAttenduM: 500,
    avertDenivele: false,
    avertDifficulte: false,
  }),
  Object.freeze({
    n: 6,
    allerRetour: true,
    deniveleAccepteM: 900,
    difficulteMaximale: COTATION_MOYEN as string | null,
    nouveau: ID_S3,
    deniveleAttenduM: 1050, // aller 800 + retour 250
    avertDenivele: true,
    avertDifficulte: false,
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

function idSentier(passage: PassageTrajet): string {
  const o = passage as unknown as Record<string, unknown>;
  return String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiersAller(trajet: TrajetChoisi): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  return passages
    .filter((p) => {
      const sens =
        (p as unknown as Record<string, unknown>).sens ??
        (p as unknown as Record<string, unknown>).sensPassage;
      if (sens == null) return true;
      return !String(sens).toLowerCase().includes("retour");
    })
    .map(idSentier);
}

function denivelePositifM(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.denivelePositifM === "number") return o.denivelePositifM;
  if (typeof o.denivelePositif === "number") return o.denivelePositif;
  return null;
}

function trajetDuResultat(resultat: unknown): TrajetChoisi | null {
  if (resultat == null || typeof resultat !== "object") return null;
  const o = resultat as Record<string, unknown>;
  const t =
    (o.trajetChoisi as TrajetChoisi | undefined) ??
    (o.trajet as TrajetChoisi | undefined) ??
    (o.itineraire as TrajetChoisi | undefined);
  if (t != null && typeof t === "object") return t;
  if ("passages" in o || "troncons" in o) return o as unknown as TrajetChoisi;
  return null;
}

function estAccepte(resultat: unknown): boolean {
  if (resultat == null || typeof resultat !== "object") return false;
  const o = resultat as Record<string, unknown>;
  if (o.accepte === false || o.refuse === true || o.ok === false) return false;
  if (o.erreur != null && o.trajet == null && o.trajetChoisi == null) {
    return false;
  }
  return trajetDuResultat(resultat) != null || o.accepte === true;
}

function avertissements(resultat: unknown): {
  denivele: boolean;
  difficulte: boolean;
} {
  const o = resultat as Record<string, unknown>;
  const listeBrute =
    o.avertissements ??
    o.warnings ??
    o.alertes ??
    (trajetDuResultat(resultat) as Record<string, unknown> | null)
      ?.avertissements ??
    [];
  const textes: string[] = [];
  if (Array.isArray(listeBrute)) {
    for (const a of listeBrute) {
      if (typeof a === "string") textes.push(a.toLowerCase());
      else if (a != null && typeof a === "object") {
        const x = a as Record<string, unknown>;
        textes.push(
          String(x.type ?? x.code ?? x.motif ?? x.message ?? x.kind ?? "")
            .toLowerCase(),
        );
        textes.push(String(x.cible ?? x.champ ?? "").toLowerCase());
      }
    }
  }
  // Booléens éventuels sur le résultat
  if (o.avertissementDenivele === true) textes.push("denivele");
  if (o.avertissementDifficulte === true) textes.push("difficulte");
  if (o.depassementDenivele === true) textes.push("denivele");
  if (o.depassementDifficulte === true) textes.push("difficulte");

  const joint = textes.join(" ");
  const denivele =
    /denivel|dénivel|elevation|altitude/.test(joint) ||
    textes.some((t) => t === "denivele" || t === "dénivelé");
  const difficulte =
    /difficult|cotation|niveau/.test(joint) ||
    textes.some((t) => t === "difficulte" || t === "difficulté");

  return { denivele, difficulte };
}

function construireTrajetDepart(
  graphe: GrapheSentiers,
  allerRetour: boolean,
): TrajetChoisi {
  const trajet = construireTrajetChoisi(
    gelerProfond({
      graphe,
      departId: ID_A,
      arriveeId: ID_C,
      typeSortie: allerRetour
        ? TYPE_SORTIE_ALLER_RETOUR
        : TYPE_SORTIE_ALLER_SIMPLE,
      allerRetour,
      // Limites larges pour obtenir S1+S2 (plus court / dans les filtres)
      deniveleAccepteM: allerRetour ? 900 : 700,
      difficulteMaximale: COTATION_MOYEN,
    }),
  );
  expect(trajet, "trajet de départ").toBeTruthy();
  expect(idsSentiersAller(trajet!)).toEqual([ID_S1, ID_S2]);
  const dPlus = denivelePositifM(trajet!);
  if (dPlus != null) {
    expect(dPlus).toBe(allerRetour ? 650 : 500);
  }
  return trajet!;
}

describe("CASE-TRAIL-56 — dépassement signalé sans bloquer", () => {
  it("test_CASE_TRAIL_56_depassement_signale_sans_bloquer", () => {
    const graphe = construireGraphe(
      gelerProfond({
        sentiers: [
          SENTIER_S1,
          SENTIER_S2,
          SENTIER_S3,
          SENTIER_S4,
          SENTIER_S5,
          SENTIER_S6,
        ],
        jonctions: JONCTIONS,
      }),
    );
    expect(graphe, "graphe construit").toBeTruthy();

    // Précondition essai 6 : aller seul sous la limite (800 ≤ 900)
    expect(300 + 500).toBeLessThanOrEqual(900);
    expect(300 + 500 + 100 + 150).toBeGreaterThan(900);

    for (const essai of ESSAIS) {
      const trajetDepart = gelerProfond(
        structuredClone(construireTrajetDepart(graphe, essai.allerRetour)),
      ) as TrajetChoisi;

      const resultat = ajusterTrajetChoisi(
        gelerProfond({
          graphe,
          trajet: trajetDepart,
          sentierRemplaceId: ID_S2,
          sentierRemplacantId: essai.nouveau,
          typeSortie: essai.allerRetour
            ? TYPE_SORTIE_ALLER_RETOUR
            : TYPE_SORTIE_ALLER_SIMPLE,
          allerRetour: essai.allerRetour,
          deniveleAccepteM: essai.deniveleAccepteM,
          difficulteMaximale: essai.difficulteMaximale,
        }),
      );

      expect(
        estAccepte(resultat),
        `essai ${essai.n} : ajustement accepté (non bloquant)`,
      ).toBe(true);

      const trajet = trajetDuResultat(resultat)!;
      expect(
        idsSentiersAller(trajet),
        `essai ${essai.n} : S2 remplacé par ${essai.nouveau}`,
      ).toEqual([ID_S1, essai.nouveau]);

      const dPlus = denivelePositifM(trajet);
      expect(dPlus, `essai ${essai.n} : dénivelé exposé`).not.toBeNull();
      expect(dPlus, `essai ${essai.n} : dénivelé de toute la sortie`).toBe(
        essai.deniveleAttenduM,
      );

      const av = avertissements(resultat);
      expect(
        av.denivele,
        `essai ${essai.n} : avertissement dénivelé = ${essai.avertDenivele}`,
      ).toBe(essai.avertDenivele);
      expect(
        av.difficulte,
        `essai ${essai.n} : avertissement difficulté = ${essai.avertDifficulte}`,
      ).toBe(essai.avertDifficulte);

      // Essai 4 : égalité à la limite → pas d'avertissement dénivelé
      if (essai.n === 4) {
        expect(dPlus).toBe(essai.deniveleAccepteM);
        expect(av.denivele).toBe(false);
      }

      // Essai 5 : pas de filtre difficulté → pas d'avertissement difficulté
      if (essai.n === 5) {
        expect(essai.difficulteMaximale).toBeNull();
        expect(av.difficulte).toBe(false);
      }

      // Essai 6 : aller seul 800 ≤ 900, total 1050 > 900
      if (essai.n === 6) {
        expect(800).toBeLessThanOrEqual(essai.deniveleAccepteM);
        expect(dPlus!).toBeGreaterThan(essai.deniveleAccepteM);
        expect(av.denivele).toBe(true);
      }
    }
  });
});
