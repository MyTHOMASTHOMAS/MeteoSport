/**
 * CASE-METEO-07 — Au plus une zone pour chaque point d'un tracé
 * (SPEC-METEO-02 AC-1, cas limite 1, REQ-108, R-03 ; règles d'équipe
 * limites altitude / frontière ; ADR-002, ADR-007, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : moteur pur
 * `zone-cutting.engine` via `domain/meteo/index.ts` (`Object.freeze`,
 * TZ=UTC, zéro I/O). Zones rectangulaires fictives non chevauchantes.
 *
 * Frontière : météo hors zone → METEO-10 ; spot → METEO-38 ;
 * coupure tronçon → METEO-39 ; chevauchement → METEO-09 / ARCH-17 ;
 * découpage modifié → METEO-08.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `trouverZoneDuPoint`, `ZoneMeteo`, `PointAvecAltitude`
 *   ← `server/src/domain/meteo/index.js` (SRV-DOM-016 → SRV-DOM-010
 *   `zone-cutting.engine.ts` + SRV-DOM-008 `zone-segment.types.ts`,
 *   `signature-server-domain.md`)
 * - `TYPE_ZONE_*` ← `@meteosport/shared/constants/weather.constants.js`
 *   (SHD-CST-005, `signature-shared.md`)
 */
import { describe, expect, it } from "vitest";

import {
  TYPE_ZONE_COMMUNE,
  TYPE_ZONE_SECTEUR_ALTITUDE,
  TYPE_ZONE_STATION,
} from "@meteosport/shared/constants/weather.constants.js";

import {
  trouverZoneDuPoint,
  type PointAvecAltitude,
  type ZoneMeteo,
} from "../../../src/domain/meteo/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

/** Limite d'altitude partagée a-haut / c-bas — Données CASE. */
const ALTITUDE_LIMITE_M = 1500;

/** Identifiants des zones — Gherkin. */
const ID_A_HAUT = "a-haut";
const ID_B_EST = "b-est";
const ID_C_BAS = "c-bas";
const ID_D_NORD = "d-nord";

type CoordonneesPolygone = readonly (readonly [number, number])[];

type PointAttendu = {
  readonly point: number;
  readonly longitude: number;
  readonly latitude: number;
  readonly altitude: number;
  /** Identifiant de zone, ou `null` pour « aucune ». */
  readonly zoneId: string | null;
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

/** Rectangle GeoJSON [lon, lat], bords compris — Gherkin. */
function empriseRectangulaire(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): { readonly type: "Polygon"; readonly coordinates: readonly [CoordonneesPolygone] } {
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

/**
 * Quatre zones fictives non chevauchantes — Gherkin / Données.
 * Altitudes : limite basse incluse, haute exclue (a-haut ≥ 1500 ; c-bas < 1500).
 */
function zonesDansLOrdre(): readonly ZoneMeteo[] {
  return gelerProfond([
    {
      identifiant: ID_A_HAUT,
      nom: ID_A_HAUT,
      type: TYPE_ZONE_SECTEUR_ALTITUDE,
      emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
      altitudeMin: ALTITUDE_LIMITE_M,
      altitudeMax: null,
    },
    {
      identifiant: ID_B_EST,
      nom: ID_B_EST,
      type: TYPE_ZONE_STATION,
      emprise: empriseRectangulaire(55.5, -21.1, 55.6, -21.0),
      altitudeMin: null,
      altitudeMax: null,
    },
    {
      identifiant: ID_C_BAS,
      nom: ID_C_BAS,
      type: TYPE_ZONE_SECTEUR_ALTITUDE,
      emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
      altitudeMin: null,
      altitudeMax: ALTITUDE_LIMITE_M,
    },
    {
      identifiant: ID_D_NORD,
      nom: ID_D_NORD,
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.4, -21.0, 55.6, -20.9),
      altitudeMin: null,
      altitudeMax: null,
    },
  ]) as readonly ZoneMeteo[];
}

/** Même découpage, ordre inverse — Gherkin « zones fournies dans l'ordre inverse ». */
function zonesDansLOrdreInverse(): readonly ZoneMeteo[] {
  return gelerProfond([...zonesDansLOrdre()].reverse()) as readonly ZoneMeteo[];
}

/**
 * Treize points du tracé — Gherkin / Résultat attendu.
 * Points 7–9 : frontière b-est / a-haut|c-bas (lon = 55,50°).
 * Points 10–11 : angle commun aux quatre zones (55,50° ; −21,00°).
 * Point 12 : bord extérieur de c-bas (lon = 55,40°).
 * Point 13 : hors découpage (lon = 55,65° > 55,60°).
 */
const POINTS_ATTENDUS: readonly PointAttendu[] = Object.freeze([
  Object.freeze({
    point: 1,
    longitude: 55.45,
    latitude: -21.05,
    altitude: 1000,
    zoneId: ID_C_BAS,
  }),
  Object.freeze({
    point: 2,
    longitude: 55.45,
    latitude: -21.05,
    altitude: 1499,
    zoneId: ID_C_BAS,
  }),
  Object.freeze({
    point: 3,
    longitude: 55.45,
    latitude: -21.05,
    altitude: ALTITUDE_LIMITE_M,
    zoneId: ID_A_HAUT,
  }),
  Object.freeze({
    point: 4,
    longitude: 55.45,
    latitude: -21.05,
    altitude: 1800,
    zoneId: ID_A_HAUT,
  }),
  Object.freeze({
    point: 5,
    longitude: 55.55,
    latitude: -21.05,
    altitude: 1000,
    zoneId: ID_B_EST,
  }),
  Object.freeze({
    point: 6,
    longitude: 55.45,
    latitude: -20.95,
    altitude: 500,
    zoneId: ID_D_NORD,
  }),
  Object.freeze({
    point: 7,
    longitude: 55.5,
    latitude: -21.05,
    altitude: 1000,
    zoneId: ID_B_EST,
  }),
  Object.freeze({
    point: 8,
    longitude: 55.5,
    latitude: -21.05,
    altitude: 1499,
    zoneId: ID_B_EST,
  }),
  Object.freeze({
    point: 9,
    longitude: 55.5,
    latitude: -21.05,
    altitude: ALTITUDE_LIMITE_M,
    zoneId: ID_A_HAUT,
  }),
  Object.freeze({
    point: 10,
    longitude: 55.5,
    latitude: -21.0,
    altitude: 1000,
    zoneId: ID_B_EST,
  }),
  Object.freeze({
    point: 11,
    longitude: 55.5,
    latitude: -21.0,
    altitude: 1800,
    zoneId: ID_A_HAUT,
  }),
  Object.freeze({
    point: 12,
    longitude: 55.4,
    latitude: -21.05,
    altitude: 1000,
    zoneId: ID_C_BAS,
  }),
  Object.freeze({
    point: 13,
    longitude: 55.65,
    latitude: -21.05,
    altitude: 1000,
    zoneId: null,
  }),
]);

function pointTrace(attendu: PointAttendu): PointAvecAltitude {
  return gelerProfond({
    longitude: attendu.longitude,
    latitude: attendu.latitude,
    altitude: attendu.altitude,
  }) as PointAvecAltitude;
}

/**
 * Identifiant unique ou `null` (« aucune ») — jamais une liste de zones.
 * Le moteur renvoie l'identifiant (string) ou `null`.
 */
function identifiantZoneOuAucune(
  resultat: ReturnType<typeof trouverZoneDuPoint>,
): string | null {
  expect(Array.isArray(resultat)).toBe(false);
  if (resultat === null || resultat === undefined) {
    return null;
  }
  if (typeof resultat === "string") {
    return resultat;
  }
  if (typeof resultat === "object" && "identifiant" in resultat) {
    const id = (resultat as { identifiant: unknown }).identifiant;
    expect(typeof id).toBe("string");
    return id as string;
  }
  throw new Error(
    `Résultat zone inattendu (attendu identifiant ou null, reçu ${typeof resultat})`,
  );
}

function rattacherTousLesPoints(
  zones: readonly ZoneMeteo[],
): readonly (string | null)[] {
  return POINTS_ATTENDUS.map((attendu) =>
    identifiantZoneOuAucune(trouverZoneDuPoint(pointTrace(attendu), zones)),
  );
}

describe("CASE-METEO-07 — au plus une zone par point de tracé", () => {
  it("test_CASE_METEO_07_au_plus_une_zone_par_point", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const zones = zonesDansLOrdre();
    expect(zones).toHaveLength(4);

    const resultats = rattacherTousLesPoints(zones);

    expect(resultats).toHaveLength(13);
    for (let i = 0; i < POINTS_ATTENDUS.length; i += 1) {
      const attendu = POINTS_ATTENDUS[i]!;
      expect(
        resultats[i],
        `point ${attendu.point} (${attendu.longitude}°, ${attendu.latitude}°, ${attendu.altitude} m)`,
      ).toBe(attendu.zoneId);
    }

    // Points 1–12 : une zone ; point 13 : aucune.
    for (let i = 0; i < 12; i += 1) {
      expect(resultats[i]).not.toBeNull();
    }
    expect(resultats[12]).toBeNull();

    // Recalcul indépendant avec zones dans l'ordre inverse (Gherkin).
    const zonesInverse = zonesDansLOrdreInverse();
    expect(zonesInverse.map((z) => z.identifiant)).toEqual([
      ID_D_NORD,
      ID_C_BAS,
      ID_B_EST,
      ID_A_HAUT,
    ]);
    const resultatsInverse = rattacherTousLesPoints(zonesInverse);
    expect(resultatsInverse).toEqual(
      POINTS_ATTENDUS.map((p) => p.zoneId),
    );
    expect(resultatsInverse).toEqual(resultats);
  });
});
