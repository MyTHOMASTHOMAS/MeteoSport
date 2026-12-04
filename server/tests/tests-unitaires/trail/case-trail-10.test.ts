/**
 * CASE-TRAIL-10 — Ajustement hors référentiel ou discontinu refusé
 * (SPEC-TRAIL-02 AC-5, cas limites 1 et 5 ; REQ-003, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire (ADR-011) : moteurs purs, sans base, réseau ni horloge ;
 * entrées figées (`Object.freeze`). Trajet de départ rétabli avant chaque essai.
 *
 * Frontière : recalculs après ajustement valide → TRAIL-09 ; dépassement →
 * TRAIL-56 ; écran après refus → TRAIL-63 ; AR deux passages → TRAIL-09.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via `index.ts`) :
 * - `construireGraphe`, `construireTrajetChoisi`, `ajusterTrajetChoisi` ←
 *   `server/src/domain/trail/index.js` (SRV-DOM-049 → SRV-DOM-040
 *   graph-builder, SRV-DOM-042 constrained-path, SRV-DOM-045
 *   route-adjustment ; `signature-server-domain.md`)
 * - Types graphe ← SRV-DOM-039 trail-graph.types (via index)
 * - `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import { TYPE_SORTIE_ALLER_SIMPLE } from "@meteosport/shared/constants/trail.constants.js";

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
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Jonctions / extrémités — Données CASE. */
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S3 = "S3";
const ID_S4 = "S4";
const ID_S5 = "S5";
const ID_S6 = "S6";
/** Identifiant absent du référentiel. */
const ID_S99 = "S99";

const DENIVELE_ACCEPTE_M = 500;

/**
 * Coordonnées fictives.
 * E à ~20 m de B (proximité sans jonction — essai 4).
 */
const PT_A: Point3d = Object.freeze({ lon: 55.3, lat: -21.1, alt: 100 });
const PT_B: Point3d = Object.freeze({ lon: 55.33, lat: -21.1, alt: 100 });
const PT_C: Point3d = Object.freeze({ lon: 55.35, lat: -21.1, alt: 100 });
const PT_D: Point3d = Object.freeze({ lon: 55.33, lat: -21.12, alt: 100 });
/** ~20 m au nord de B (1° lat ≈ 111 km). */
const PT_E: Point3d = Object.freeze({
  lon: PT_B.lon,
  lat: PT_B.lat + 20 / 111_000,
  alt: PT_B.alt,
});

function sentier(params: {
  id: string;
  de: string;
  vers: string;
  longueurM: number;
  geometrie: readonly Point3d[];
  jonctionsDeclarees: readonly string[];
}): SentierReferentiel {
  return Object.freeze({
    id: params.id,
    nom: params.id,
    jonctionDepartId: params.de,
    jonctionArriveeId: params.vers,
    longueurM: params.longueurM,
    denivelePositifM: 0,
    deniveleNegatifM: 0,
    cotation: "facile",
    geometrie: Object.freeze([...params.geometrie]),
    jonctionsDeclarees: Object.freeze([...params.jonctionsDeclarees]),
  });
}

/** Référentiel : S1..S6 (pas S99). */
const SENTIER_S1 = sentier({
  id: ID_S1,
  de: ID_A,
  vers: ID_B,
  longueurM: 3000,
  geometrie: [PT_A, PT_B],
  jonctionsDeclarees: [ID_A, ID_B],
});
const SENTIER_S2 = sentier({
  id: ID_S2,
  de: ID_B,
  vers: ID_C,
  longueurM: 2000,
  geometrie: [PT_B, PT_C],
  jonctionsDeclarees: [ID_B, ID_C],
});
const SENTIER_S3 = sentier({
  id: ID_S3,
  de: ID_B,
  vers: ID_C,
  longueurM: 4000,
  geometrie: [
    PT_B,
    Object.freeze({ lon: 55.34, lat: -21.105, alt: 100 }),
    PT_C,
  ],
  jonctionsDeclarees: [ID_B, ID_C],
});
const SENTIER_S4 = sentier({
  id: ID_S4,
  de: ID_B,
  vers: ID_D,
  longueurM: 2000,
  geometrie: [PT_B, PT_D],
  jonctionsDeclarees: [ID_B, ID_D],
});
const SENTIER_S5 = sentier({
  id: ID_S5,
  de: ID_D,
  vers: ID_B,
  longueurM: 3000,
  geometrie: [PT_D, PT_B],
  jonctionsDeclarees: [ID_D, ID_B],
});
/** E seulement sur S6, sans jonction déclarée avec B. */
const SENTIER_S6 = sentier({
  id: ID_S6,
  de: ID_E,
  vers: ID_C,
  longueurM: 2000,
  geometrie: [PT_E, PT_C],
  jonctionsDeclarees: [ID_E, ID_C],
});

const JONCTIONS = Object.freeze([
  Object.freeze({ id: ID_A, ...PT_A }),
  Object.freeze({ id: ID_B, ...PT_B }),
  Object.freeze({ id: ID_C, ...PT_C }),
  Object.freeze({ id: ID_D, ...PT_D }),
  Object.freeze({ id: ID_E, ...PT_E }),
]);

const ESSAIS_REFUS = Object.freeze([
  Object.freeze({
    n: 1,
    remplace: ID_S2,
    remplacant: ID_S99,
    motif: "hors_referentiel" as const,
  }),
  Object.freeze({
    n: 2,
    remplace: ID_S2,
    remplacant: ID_S4,
    motif: "trajet_discontinu" as const,
  }),
  Object.freeze({
    n: 3,
    remplace: ID_S1,
    remplacant: ID_S5,
    motif: "trajet_discontinu" as const,
  }),
  Object.freeze({
    n: 4,
    remplace: ID_S2,
    remplacant: ID_S6,
    motif: "trajet_discontinu" as const,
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
  return enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
}

function idsSentiers(trajet: TrajetChoisi): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    []) as PassageTrajet[];
  return passages.map(idSentier);
}

function longueurKm(trajet: TrajetChoisi): number | null {
  const o = trajet as unknown as Record<string, unknown>;
  if (typeof o.longueurM === "number") return o.longueurM / 1000;
  if (typeof o.longueurKm === "number") return o.longueurKm;
  if (typeof o.distanceM === "number") return o.distanceM / 1000;
  return null;
}

function snapshotCanonique(trajet: TrajetChoisi): string {
  return JSON.stringify(trajet);
}

function motifRefus(
  resultat: unknown,
): "hors_referentiel" | "trajet_discontinu" | null {
  if (resultat == null || typeof resultat !== "object") return null;
  const o = resultat as Record<string, unknown>;
  const candidats = [
    o.motif,
    o.code,
    o.raison,
    o.type,
    o.contrainte,
    o.message,
    (o.erreur as Record<string, unknown> | undefined)?.motif,
    (o.erreur as Record<string, unknown> | undefined)?.code,
  ];
  const texte = candidats
    .filter((c) => c != null)
    .map((c) => enTexte(c).toLowerCase())
    .join(" ");
  if (
    texte.includes("hors") ||
    texte.includes("referentiel") ||
    texte.includes("référentiel") ||
    texte.includes("absent")
  ) {
    return "hors_referentiel";
  }
  if (
    texte.includes("discontinu") ||
    texte.includes("continuite") ||
    texte.includes("continuité") ||
    texte.includes("jonction") ||
    texte.includes("reli")
  ) {
    return "trajet_discontinu";
  }
  return null;
}

function estRefuse(resultat: unknown): boolean {
  if (resultat == null) return true;
  if (typeof resultat !== "object") return false;
  const o = resultat as Record<string, unknown>;
  if (o.accepte === false || o.refuse === true || o.ok === false) return true;
  if (o.erreur != null || o.motif != null || o.code != null) {
    if (o.trajet == null && o.trajetChoisi == null && o.itineraire == null) {
      return true;
    }
  }
  return false;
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

describe("CASE-TRAIL-10 — ajustement invalide refusé", () => {
  it("test_CASE_TRAIL_10_ajustement_invalide_refuse", () => {
    const sentiersReferentiel = [
      SENTIER_S1,
      SENTIER_S2,
      SENTIER_S3,
      SENTIER_S4,
      SENTIER_S5,
      SENTIER_S6,
    ];
    // Seul S99 est absent du référentiel
    expect(sentiersReferentiel.map((s) => s.id)).not.toContain(ID_S99);
    for (const id of [ID_S4, ID_S5, ID_S6]) {
      expect(sentiersReferentiel.map((s) => s.id)).toContain(id);
    }

    const graphe: GrapheSentiers = construireGraphe(
      gelerProfond({
        sentiers: sentiersReferentiel,
        jonctions: JONCTIONS,
      }),
    );
    expect(graphe, "graphe construit").toBeTruthy();

    // E proche de B mais sans jonction commune (précondition essai 4)
    expect(SENTIER_S6.jonctionsDeclarees).not.toContain(ID_B);
    expect(SENTIER_S1.jonctionsDeclarees).not.toContain(ID_E);

    const trajetDepart = construireTrajetChoisi(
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
    expect(trajetDepart, "trajet A→C via S1,S2").toBeTruthy();
    expect(idsSentiers(trajetDepart!)).toEqual([ID_S1, ID_S2]);
    expect(longueurKm(trajetDepart!)).toBe(5);

    const trajetDepartGele = gelerProfond<TrajetChoisi>(
      structuredClone(trajetDepart!),
    );
    const snapshotDepart = snapshotCanonique(trajetDepartGele);

    // ——— 4 ajustements refusés ; trajet rétabli avant chaque essai ———
    for (const essai of ESSAIS_REFUS) {
      const trajetEssai = gelerProfond<TrajetChoisi>(
        structuredClone(trajetDepartGele),
      );
      expect(snapshotCanonique(trajetEssai)).toBe(snapshotDepart);

      const resultat = ajusterTrajetChoisi(
        gelerProfond({
          graphe,
          trajet: trajetEssai,
          sentierRemplaceId: essai.remplace,
          sentierRemplacantId: essai.remplacant,
          deniveleAccepteM: DENIVELE_ACCEPTE_M,
          difficulteMaximale: null,
        }),
      );

      expect(estRefuse(resultat), `essai ${essai.n} : refusé`).toBe(true);
      expect(
        motifRefus(resultat),
        `essai ${essai.n} : motif ${essai.motif}`,
      ).toBe(essai.motif);

      // Trajet inchangé en entier (pas seulement la longueur)
      expect(
        snapshotCanonique(trajetEssai),
        `essai ${essai.n} : trajet de départ non muté`,
      ).toBe(snapshotDepart);

      const apres = trajetDuResultat(resultat);
      if (apres != null) {
        expect(
          snapshotCanonique(apres),
          `essai ${essai.n} : résultat = trajet de départ`,
        ).toBe(snapshotDepart);
      }
      expect(longueurKm(trajetEssai)).toBe(5);
      expect(idsSentiers(trajetEssai)).toEqual([ID_S1, ID_S2]);
    }

    // ——— Ajustement valide S2 → S3 : le moteur ne refuse pas tout ———
    const trajetPourValide = gelerProfond<TrajetChoisi>(
      structuredClone(trajetDepartGele),
    );
    const valide = ajusterTrajetChoisi(
      gelerProfond({
        graphe,
        trajet: trajetPourValide,
        sentierRemplaceId: ID_S2,
        sentierRemplacantId: ID_S3,
        deniveleAccepteM: DENIVELE_ACCEPTE_M,
        difficulteMaximale: null,
      }),
    );

    expect(estRefuse(valide), "ajustement S3 accepté").toBe(false);
    const trajetApres =
      trajetDuResultat(valide) ?? (valide as unknown as TrajetChoisi);
    expect(idsSentiers(trajetApres)).toEqual([ID_S1, ID_S3]);
    expect(longueurKm(trajetApres)).toBe(7);
    expect(snapshotCanonique(trajetApres)).not.toBe(snapshotDepart);
  });
});
