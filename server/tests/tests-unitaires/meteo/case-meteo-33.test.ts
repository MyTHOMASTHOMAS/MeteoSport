/**
 * CASE-METEO-33 — Liste des spots et critères qui désignent une zone disparue
 * (SPEC-METEO-02 AC-5 signalement, cas limite 4 ; décision équipe 25/11/2026 ;
 * ADR-003, ADR-007, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : moteur pur
 * `zone-reference.engine` via `domain/referential/index.ts`
 * (`Object.freeze`, TZ=UTC, zéro I/O). Comparaison par identifiants,
 * jamais par noms. Contrôle non bloquant (liste, éventuellement vide).
 *
 * Frontière : démarrage/journal → ARCH-18 ; clarté spot → REF-09 / PECHE-02 ;
 * critère non évaluable → REF-29 ; refus import → REF-21 ; pluies → METEO-42 ;
 * mise en forme rapport hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `listerReferencesZonesAbsentes`
 *   ← `server/src/domain/referential/index.js` (SRV-DOM-019 → SRV-DOM-018
 *   `zone-reference.engine.ts`, `signature-server-domain.md`)
 */
import { describe, expect, it } from "vitest";

import { listerReferencesZonesAbsentes } from "../../../src/domain/referential/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

const ID_P1 = "P1";
const ID_P2 = "P2";
const ID_P3 = "P3";
const ID_P4 = "P4";
const ID_C1 = "C1";
const ID_C2 = "C2";
const ID_C3 = "C3";
const ID_S1 = "S1";
const ID_S2 = "S2";

const ZONE_A = "z-a";
const ZONE_B = "z-b";
const ZONE_C = "z-c";

type ZoneDecoupage = {
  readonly identifiant: string;
  readonly nom: string;
};

type SpotRef = {
  readonly id: string;
  readonly secteurPluieId: string | null;
};

type CritereRef = {
  readonly id: string;
  readonly sentierId: string;
  readonly zoneId: string | null;
};

type SignalementAttendu = {
  readonly type: "spot" | "critere";
  readonly id: string;
  readonly sentierId?: string;
  readonly zoneManquante: string;
};

type Situation = {
  readonly n: number;
  readonly zones: readonly ZoneDecoupage[];
  readonly signalements: readonly SignalementAttendu[];
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

/** Références — Gherkin (inchangées aux cinq situations). */
const SPOTS: readonly SpotRef[] = Object.freeze([
  Object.freeze({ id: ID_P1, secteurPluieId: ZONE_A }),
  Object.freeze({ id: ID_P2, secteurPluieId: ZONE_B }),
  Object.freeze({ id: ID_P3, secteurPluieId: null }),
  Object.freeze({ id: ID_P4, secteurPluieId: ZONE_A }),
]);

const CRITERES: readonly CritereRef[] = Object.freeze([
  Object.freeze({ id: ID_C1, sentierId: ID_S1, zoneId: ZONE_A }),
  Object.freeze({ id: ID_C2, sentierId: ID_S1, zoneId: null }),
  Object.freeze({ id: ID_C3, sentierId: ID_S2, zoneId: ZONE_B }),
]);

/**
 * Cinq découpages — Gherkin.
 * 1 aucun changement ; 2 z-a retirée ; 3 z-a→z-c même nom ;
 * 4 seul le nom de z-a change ; 5 z-a→z-c et z-b retirée.
 */
const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    zones: Object.freeze([
      Object.freeze({ identifiant: ZONE_A, nom: "Cirque" }),
      Object.freeze({ identifiant: ZONE_B, nom: "Côte" }),
    ]),
    signalements: Object.freeze([] as SignalementAttendu[]),
  }),
  Object.freeze({
    n: 2,
    zones: Object.freeze([
      Object.freeze({ identifiant: ZONE_B, nom: "Côte" }),
    ]),
    signalements: Object.freeze([
      Object.freeze({
        type: "spot" as const,
        id: ID_P1,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "spot" as const,
        id: ID_P4,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "critere" as const,
        id: ID_C1,
        sentierId: ID_S1,
        zoneManquante: ZONE_A,
      }),
    ]),
  }),
  Object.freeze({
    n: 3,
    zones: Object.freeze([
      Object.freeze({ identifiant: ZONE_C, nom: "Cirque" }),
      Object.freeze({ identifiant: ZONE_B, nom: "Côte" }),
    ]),
    signalements: Object.freeze([
      Object.freeze({
        type: "spot" as const,
        id: ID_P1,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "spot" as const,
        id: ID_P4,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "critere" as const,
        id: ID_C1,
        sentierId: ID_S1,
        zoneManquante: ZONE_A,
      }),
    ]),
  }),
  Object.freeze({
    n: 4,
    zones: Object.freeze([
      Object.freeze({ identifiant: ZONE_A, nom: "Grand cirque" }),
      Object.freeze({ identifiant: ZONE_B, nom: "Côte" }),
    ]),
    signalements: Object.freeze([] as SignalementAttendu[]),
  }),
  Object.freeze({
    n: 5,
    zones: Object.freeze([
      Object.freeze({ identifiant: ZONE_C, nom: "Cirque" }),
    ]),
    signalements: Object.freeze([
      Object.freeze({
        type: "spot" as const,
        id: ID_P1,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "spot" as const,
        id: ID_P2,
        zoneManquante: ZONE_B,
      }),
      Object.freeze({
        type: "spot" as const,
        id: ID_P4,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "critere" as const,
        id: ID_C1,
        sentierId: ID_S1,
        zoneManquante: ZONE_A,
      }),
      Object.freeze({
        type: "critere" as const,
        id: ID_C3,
        sentierId: ID_S2,
        zoneManquante: ZONE_B,
      }),
    ]),
  }),
]);

type SignalementLu = {
  readonly type: string;
  readonly id: string;
  readonly sentierId?: string;
  readonly zoneManquante: string;
};

function lireSignalements(brut: unknown): readonly SignalementLu[] {
  const liste = Array.isArray(brut)
    ? brut
    : brut !== null &&
        typeof brut === "object" &&
        Array.isArray((brut as { signalements?: unknown }).signalements)
      ? ((brut as { signalements: unknown[] }).signalements)
      : brut !== null &&
          typeof brut === "object" &&
          Array.isArray((brut as { references?: unknown }).references)
        ? ((brut as { references: unknown[] }).references)
        : [];

  return Object.freeze(
    liste.map((item) => {
      const o = (item ?? {}) as Record<string, unknown>;
      const typeBrut = enTexte(
        o.type ?? o.kind ?? o.elementType ?? "",
      ).toLowerCase();
      const type =
        typeBrut.includes("spot") || o.spotId !== undefined
          ? "spot"
          : typeBrut.includes("critere") ||
              typeBrut.includes("criterion") ||
              o.critereId !== undefined
            ? "critere"
            : typeBrut || "inconnu";
      const id = enTexte(
        o.id ??
          o.elementId ??
          o.spotId ??
          o.critereId ??
          "",
      );
      const sentierId =
        typeof o.sentierId === "string"
          ? o.sentierId
          : typeof o.trailId === "string"
            ? o.trailId
            : undefined;
      const zoneManquante = enTexte(
        o.zoneManquante ??
          o.zoneAbsente ??
          o.zoneId ??
          o.zoneManquanteId ??
          "",
      );
      return Object.freeze({ type, id, sentierId, zoneManquante });
    }),
  );
}

function cleSignalement(s: {
  type: string;
  id: string;
  sentierId?: string;
  zoneManquante: string;
}): string {
  return `${s.type}|${s.id}|${s.sentierId ?? ""}|${s.zoneManquante}`;
}

function trierCles(cles: readonly string[]): string[] {
  return [...cles].sort((a, b) => a.localeCompare(b));
}

function controlerSituation(
  situation: Situation,
  spots: readonly SpotRef[],
  criteres: readonly CritereRef[],
): readonly SignalementLu[] {
  const zonesActives = situation.zones.map((z) => z.identifiant);
  const entrees = gelerProfond({
    spots: spots.map((s) =>
      Object.freeze({
        id: s.id,
        secteurPluieId: s.secteurPluieId,
      }),
    ),
    criteres: criteres.map((c) =>
      Object.freeze({
        id: c.id,
        sentierId: c.sentierId,
        zoneId: c.zoneId,
      }),
    ),
    zonesActives: Object.freeze([...zonesActives]),
    zones: situation.zones,
  });

  // Snapshot pour vérifier qu'aucune référence n'est modifiée (Gherkin).
  const snapshotSpots = JSON.stringify(spots);
  const snapshotCriteres = JSON.stringify(criteres);
  const snapshotEntrees = JSON.stringify(entrees);

  let resultat: unknown;
  expect(() => {
    resultat = listerReferencesZonesAbsentes(entrees);
  }).not.toThrow();

  expect(JSON.stringify(spots)).toBe(snapshotSpots);
  expect(JSON.stringify(criteres)).toBe(snapshotCriteres);
  expect(JSON.stringify(entrees)).toBe(snapshotEntrees);

  return lireSignalements(resultat);
}

describe("CASE-METEO-33 — références à une zone disparue", () => {
  it("test_CASE_METEO_33_references_a_une_zone_disparue", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    for (const situation of SITUATIONS) {
      const obtenus = controlerSituation(situation, SPOTS, CRITERES);
      const clesObtenues = trierCles(obtenus.map(cleSignalement));
      const clesAttendues = trierCles(
        situation.signalements.map((s) =>
          cleSignalement({
            type: s.type,
            id: s.id,
            sentierId: s.sentierId,
            zoneManquante: s.zoneManquante,
          }),
        ),
      );

      expect(
        clesObtenues,
        `situation ${situation.n} éléments signalés`,
      ).toEqual(clesAttendues);
      expect(obtenus, `situation ${situation.n} sans doublon`).toHaveLength(
        situation.signalements.length,
      );

      // Chaque ligne : type, identifiant, zone manquante ; critère → sentier.
      for (const attendu of situation.signalements) {
        const ligne = obtenus.find(
          (o) =>
            o.type === attendu.type &&
            o.id === attendu.id &&
            o.zoneManquante === attendu.zoneManquante,
        );
        expect(ligne, `situation ${situation.n} ${attendu.id}`).toBeDefined();
        expect(ligne!.type).toBe(attendu.type);
        expect(ligne!.id).toBe(attendu.id);
        expect(ligne!.zoneManquante).toBe(attendu.zoneManquante);
        if (attendu.type === "critere") {
          expect(ligne!.sentierId).toBe(attendu.sentierId);
        }
      }

      // P3 et C2 jamais signalés.
      expect(obtenus.some((o) => o.id === ID_P3)).toBe(false);
      expect(obtenus.some((o) => o.id === ID_C2)).toBe(false);
    }

    // Ordre inverse des références et des zones — mêmes éléments, une fois.
    for (const situation of SITUATIONS) {
      const spotsInverse = gelerProfond([...SPOTS].reverse()) as readonly SpotRef[];
      const criteresInverse = gelerProfond(
        [...CRITERES].reverse(),
      ) as readonly CritereRef[];
      const situationInverse: Situation = Object.freeze({
        n: situation.n,
        zones: Object.freeze([...situation.zones].reverse()),
        signalements: situation.signalements,
      });

      const obtenus = controlerSituation(
        situationInverse,
        spotsInverse,
        criteresInverse,
      );
      const clesObtenues = trierCles(obtenus.map(cleSignalement));
      const clesAttendues = trierCles(
        situation.signalements.map((s) =>
          cleSignalement({
            type: s.type,
            id: s.id,
            sentierId: s.sentierId,
            zoneManquante: s.zoneManquante,
          }),
        ),
      );
      expect(
        clesObtenues,
        `situation ${situation.n} ordre inverse`,
      ).toEqual(clesAttendues);
      expect(obtenus).toHaveLength(situation.signalements.length);
    }
  });
});
