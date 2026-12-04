/**
 * CASE-METEO-39 — Tronçon coupé à chaque changement de zone
 * (SPEC-METEO-02 cas limite 5, REQ-108, R-03 ; ADR-002, ADR-007, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : moteur pur
 * `zone-cutting.engine` via `domain/meteo/index.ts` (`Object.freeze`,
 * TZ=UTC, zéro I/O). Coupures aux frontières 2D et limites d'altitude
 * (interpolation entre sommets).
 *
 * Frontière : point isolé → METEO-07 ; météo partie → METEO-16 ;
 * hors zone → METEO-10 ; créneau horaire → METEO-34 ; heures → CALC-04.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `decouperAreteParZones`, `ZoneMeteo`, `TronconParZone`, `Point3D`
 *   ← `server/src/domain/meteo/index.js` (SRV-DOM-016 → SRV-DOM-010
 *   `zone-cutting.engine.ts` + SRV-DOM-008 `zone-segment.types.ts`,
 *   `signature-server-domain.md`)
 * - `TYPE_ZONE_*` ← SHD-CST-005 (`signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  TYPE_ZONE_SECTEUR_ALTITUDE,
  TYPE_ZONE_STATION,
} from "@meteosport/shared/constants/weather.constants.js";

import {
  decouperAreteParZones,
  type Point3D,
  type TronconParZone,
  type ZoneMeteo,
} from "../../../src/domain/meteo/index.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const LAT = -21.05;
const ALT_LIMITE_M = 1500;

const TOL_POS = 0.00001;
const TOL_PART_PCT = 0.1;
const TOL_DENIVELE_M = 1;

const ID_A_HAUT = "a-haut";
const ID_B_EST = "b-est";
const ID_C_BAS = "c-bas";

type CoordonneesPolygone = readonly (readonly [number, number])[];

type PartieAttendue = {
  readonly zoneId: string | null;
  readonly lonDebut: number;
  readonly lonFin: number;
  readonly partPct: number;
  readonly monteeM: number;
  readonly descenteM: number;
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

function empriseRect(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): {
  readonly type: "Polygon";
  readonly coordinates: readonly [CoordonneesPolygone];
} {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ] as const,
  });
}

function zonesOrdre(): readonly ZoneMeteo[] {
  return gelerProfond([
    {
      identifiant: ID_A_HAUT,
      nom: ID_A_HAUT,
      type: TYPE_ZONE_SECTEUR_ALTITUDE,
      emprise: empriseRect(55.38, -21.1, 55.5, -21.0),
      altitudeMin: ALT_LIMITE_M,
      altitudeMax: null,
    },
    {
      identifiant: ID_B_EST,
      nom: ID_B_EST,
      type: TYPE_ZONE_STATION,
      emprise: empriseRect(55.5, -21.1, 55.58, -21.0),
      altitudeMin: null,
      altitudeMax: null,
    },
    {
      identifiant: ID_C_BAS,
      nom: ID_C_BAS,
      type: TYPE_ZONE_SECTEUR_ALTITUDE,
      emprise: empriseRect(55.38, -21.1, 55.5, -21.0),
      altitudeMin: null,
      altitudeMax: ALT_LIMITE_M,
    },
  ]) as unknown as readonly ZoneMeteo[];
}

function point3d(lon: number, lat: number, alt: number): Point3D {
  return gelerProfond({
    longitude: lon,
    latitude: lat,
    altitude: alt,
  });
}

/** Tronçon T1 — Gherkin A→D à latitude constante. */
function pointsT1Aller(): readonly Point3D[] {
  return Object.freeze([
    point3d(55.4, LAT, 1400),
    point3d(55.44, LAT, 1600),
    point3d(55.48, LAT, 1400),
    point3d(55.6, LAT, 1400),
  ]);
}

function pointsT1Retour(): readonly Point3D[] {
  return Object.freeze([...pointsT1Aller()].reverse());
}

/** Parties attendues A→D — Gherkin / Résultat attendu. */
const PARTIES_ALLER: readonly PartieAttendue[] = Object.freeze([
  Object.freeze({
    zoneId: ID_C_BAS,
    lonDebut: 55.4,
    lonFin: 55.42,
    partPct: 10,
    monteeM: 100,
    descenteM: 0,
  }),
  Object.freeze({
    zoneId: ID_A_HAUT,
    lonDebut: 55.42,
    lonFin: 55.46,
    partPct: 20,
    monteeM: 100,
    descenteM: 100,
  }),
  Object.freeze({
    zoneId: ID_C_BAS,
    lonDebut: 55.46,
    lonFin: 55.5,
    partPct: 20,
    monteeM: 0,
    descenteM: 100,
  }),
  Object.freeze({
    zoneId: ID_B_EST,
    lonDebut: 55.5,
    lonFin: 55.58,
    partPct: 40,
    monteeM: 0,
    descenteM: 0,
  }),
  Object.freeze({
    zoneId: null,
    lonDebut: 55.58,
    lonFin: 55.6,
    partPct: 10,
    monteeM: 0,
    descenteM: 0,
  }),
]);

function lireParties(brut: unknown): readonly TronconParZone[] {
  if (Array.isArray(brut)) {
    return brut as readonly TronconParZone[];
  }
  if (brut !== null && typeof brut === "object") {
    const o = brut as {
      parties?: unknown;
      troncons?: unknown;
      segments?: unknown;
    };
    const liste = o.parties ?? o.troncons ?? o.segments;
    if (Array.isArray(liste)) {
      return liste as readonly TronconParZone[];
    }
  }
  throw new Error("résultat de découpage inattendu");
}

function zoneIdPartie(p: TronconParZone): string | null {
  const o = p as unknown as Record<string, unknown>;
  if (o.zoneId === null || o.zoneId === undefined) {
    if (o.zone === null || o.zone === undefined) return null;
  }
  if (typeof o.zoneId === "string") return o.zoneId;
  if (typeof o.zone === "string") return o.zone;
  if (o.zone !== null && typeof o.zone === "object") {
    const z = o.zone as { identifiant?: unknown };
    if (typeof z.identifiant === "string") return z.identifiant;
  }
  if (o.aucuneZone === true || o.sansZone === true) return null;
  return o.zoneId === null ? null : enTexte(o.zoneId ?? "");
}

function lonDebut(p: TronconParZone): number {
  const o = p as unknown as Record<string, unknown>;
  const debut =
    o.longitudeDebut ??
    o.lonDebut ??
    (o.debut as { longitude?: number } | undefined)?.longitude ??
    (o.points as { longitude?: number }[] | undefined)?.[0]?.longitude;
  return Number(debut);
}

function lonFin(p: TronconParZone): number {
  const o = p as unknown as Record<string, unknown>;
  const fin =
    o.longitudeFin ??
    o.lonFin ??
    (o.fin as { longitude?: number } | undefined)?.longitude ??
    (Array.isArray(o.points)
      ? (o.points as { longitude?: number }[])[
          (o.points as unknown[]).length - 1
        ]?.longitude
      : undefined);
  return Number(fin);
}

function partPct(p: TronconParZone): number {
  const o = p as unknown as Record<string, unknown>;
  const v =
    o.partLongueurPct ??
    o.partPct ??
    o.fractionLongueur ??
    (typeof o.partLongueur === "number" ? o.partLongueur * 100 : undefined);
  return Number(v);
}

function monteeM(p: TronconParZone): number {
  const o = p as unknown as Record<string, unknown>;
  return Number(o.monteeM ?? o.denivelePositifM ?? o.montéeM ?? 0);
}

function descenteM(p: TronconParZone): number {
  const o = p as unknown as Record<string, unknown>;
  return Number(o.descenteM ?? o.deniveleNegatifM ?? 0);
}

function expectProche(
  obtenu: number,
  attendu: number,
  tol: number,
  label: string,
): void {
  expect(Math.abs(obtenu - attendu), label).toBeLessThanOrEqual(tol);
}

function assertParties(
  parties: readonly TronconParZone[],
  attendues: readonly PartieAttendue[],
  etiquette: string,
): void {
  expect(parties.length, `${etiquette} nb parties`).toBe(attendues.length);

  let sommeParts = 0;
  let sommeMontee = 0;
  let sommeDescente = 0;

  for (let i = 0; i < attendues.length; i += 1) {
    const p = parties[i]!;
    const a = attendues[i]!;
    expect(zoneIdPartie(p), `${etiquette} partie ${i + 1} zone`).toBe(a.zoneId);
    expectProche(
      lonDebut(p),
      a.lonDebut,
      TOL_POS,
      `${etiquette} partie ${i + 1} lon début`,
    );
    expectProche(
      lonFin(p),
      a.lonFin,
      TOL_POS,
      `${etiquette} partie ${i + 1} lon fin`,
    );
    expectProche(
      partPct(p),
      a.partPct,
      TOL_PART_PCT,
      `${etiquette} partie ${i + 1} part %`,
    );
    expectProche(
      monteeM(p),
      a.monteeM,
      TOL_DENIVELE_M,
      `${etiquette} partie ${i + 1} montée`,
    );
    expectProche(
      descenteM(p),
      a.descenteM,
      TOL_DENIVELE_M,
      `${etiquette} partie ${i + 1} descente`,
    );

    // Longueur non nulle.
    expect(
      Math.abs(lonFin(p) - lonDebut(p)),
      `${etiquette} longueur > 0`,
    ).toBeGreaterThan(TOL_POS);

    sommeParts += partPct(p);
    sommeMontee += monteeM(p);
    sommeDescente += descenteM(p);
  }

  // Continuité : fin = début suivante.
  for (let i = 0; i < parties.length - 1; i += 1) {
    expectProche(
      lonFin(parties[i]!),
      lonDebut(parties[i + 1]!),
      TOL_POS,
      `${etiquette} continuité ${i + 1}→${i + 2}`,
    );
  }

  expectProche(sommeParts, 100, TOL_PART_PCT * 5, `${etiquette} somme parts`);
  expectProche(
    sommeMontee,
    200,
    TOL_DENIVELE_M * 2,
    `${etiquette} montée totale`,
  );
  expectProche(
    sommeDescente,
    200,
    TOL_DENIVELE_M * 2,
    `${etiquette} descente totale`,
  );
}

describe("CASE-METEO-39 — tronçon coupé à chaque zone", () => {
  it("test_CASE_METEO_39_troncon_coupe_a_chaque_zone", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const zones = zonesOrdre();
    const traceAller = pointsT1Aller();
    const snapshotTrace = JSON.stringify(traceAller);

    // --- T1 A→D ---
    const brutAller = decouperAreteParZones(
      gelerProfond({ points: traceAller, zones }),
    );
    const partiesAller = lireParties(brutAller);
    assertParties(partiesAller, PARTIES_ALLER, "A→D");

    // Coupures altitude interpolées (pas sur sommets existants).
    const lonsSommets = new Set(traceAller.map((p) => p.longitude));
    expect(lonsSommets.has(55.42)).toBe(false);
    expect(lonsSommets.has(55.46)).toBe(false);
    expectProche(
      lonFin(partiesAller[0]!),
      55.42,
      TOL_POS,
      "1re coupure 55,42°",
    );
    expectProche(lonFin(partiesAller[1]!), 55.46, TOL_POS, "2e coupure 55,46°");

    expect(JSON.stringify(traceAller)).toBe(snapshotTrace);

    // --- T1 D→A : mêmes parties inversées, montée/descente échangées ---
    const attenduesRetour: PartieAttendue[] = [...PARTIES_ALLER]
      .reverse()
      .map((p) =>
        Object.freeze({
          zoneId: p.zoneId,
          lonDebut: p.lonFin,
          lonFin: p.lonDebut,
          partPct: p.partPct,
          monteeM: p.descenteM,
          descenteM: p.monteeM,
        }),
      );
    // Parts attendues D→A : 10, 40, 20, 20, 10 (Résultat attendu).
    expect(attenduesRetour.map((p) => p.partPct)).toEqual([10, 40, 20, 20, 10]);

    const brutRetour = decouperAreteParZones(
      gelerProfond({ points: pointsT1Retour(), zones }),
    );
    assertParties(lireParties(brutRetour), attenduesRetour, "D→A");

    // --- T2, T3, T4 : une seule partie chacun ---
    const t2 = Object.freeze([
      point3d(55.4, LAT, 1400),
      point3d(55.42, LAT, 1400),
      point3d(55.44, LAT, 1400),
    ]);
    const partiesT2 = lireParties(
      decouperAreteParZones(gelerProfond({ points: t2, zones })),
    );
    expect(partiesT2).toHaveLength(1);
    expect(zoneIdPartie(partiesT2[0]!)).toBe(ID_C_BAS);

    const t3 = Object.freeze([
      point3d(55.4, LAT, ALT_LIMITE_M),
      point3d(55.44, LAT, ALT_LIMITE_M),
    ]);
    const partiesT3 = lireParties(
      decouperAreteParZones(gelerProfond({ points: t3, zones })),
    );
    expect(partiesT3).toHaveLength(1);
    expect(zoneIdPartie(partiesT3[0]!)).toBe(ID_A_HAUT);

    const t4 = Object.freeze([
      point3d(55.5, -21.08, 1400),
      point3d(55.5, -21.02, 1400),
    ]);
    const partiesT4 = lireParties(
      decouperAreteParZones(gelerProfond({ points: t4, zones })),
    );
    expect(partiesT4).toHaveLength(1);
    expect(zoneIdPartie(partiesT4[0]!)).toBe(ID_B_EST);

    // --- Ordre inverse des zones : parties identiques ---
    const zonesInverse = gelerProfond(
      [...zones].reverse(),
    ) as readonly ZoneMeteo[];
    const brutInverse = decouperAreteParZones(
      gelerProfond({ points: pointsT1Aller(), zones: zonesInverse }),
    );
    assertParties(lireParties(brutInverse), PARTIES_ALLER, "zones inversées");
  });
});
