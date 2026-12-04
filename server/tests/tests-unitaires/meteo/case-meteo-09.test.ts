/**
 * CASE-METEO-09 — Zones qui se chevauchent détectées et nommées
 * (SPEC-METEO-02 AC-3 détection, cas limite 3, REQ-108, R-03 ;
 * ADR-002, ADR-003, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 4, 7) : moteur pur
 * `zone-overlap.engine` via `domain/meteo/index.ts` (`Object.freeze`,
 * TZ=UTC, zéro I/O). Surface intérieure commune > 0 **et** plages
 * d'altitude `[min, max[` qui se recouvrent.
 *
 * Frontière : refus démarrage → ARCH-17 ; point frontière → METEO-07 / 38 ;
 * forme fichier invalide hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG via index.ts) :
 * - `detecterChevauchementZones`, `listerChevauchementsZones`,
 *   `ZoneMeteo`, `PaireZonesChevauchement`
 *   ← `server/src/domain/meteo/index.js` (SRV-DOM-016 → SRV-DOM-009
 *   `zone-overlap.engine.ts` + SRV-DOM-008 `zone-segment.types.ts`,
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
  detecterChevauchementZones,
  listerChevauchementsZones,
  type PaireZonesChevauchement,
  type ZoneMeteo,
} from "../../../src/domain/meteo/index.js";

/** Fuseau processus attendu (ADR-011 pt 7 / Vitest). */
const FUSEAU_PROCESSUS = "UTC";

const ID_X = "X";

type CoordonneesPolygone = readonly (readonly [number, number])[];

type EmprisePolygone = {
  readonly type: "Polygon";
  readonly coordinates: readonly [CoordonneesPolygone];
};

type SituationY = {
  readonly n: number;
  readonly type:
    | typeof TYPE_ZONE_SECTEUR_ALTITUDE
    | typeof TYPE_ZONE_COMMUNE
    | typeof TYPE_ZONE_STATION;
  readonly emprise: EmprisePolygone;
  readonly altitudeMin: number | null;
  readonly altitudeMax: number | null;
  readonly chevauche: boolean;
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

function empriseRectangulaire(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): EmprisePolygone {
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

/** Forme en L — Données CASE situation 13 (ordre des sommets). */
function empriseEnL(): EmprisePolygone {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [55.38, -21.12],
        [55.52, -21.12],
        [55.52, -21.1],
        [55.4, -21.1],
        [55.4, -21.0],
        [55.38, -21.0],
        [55.38, -21.12],
      ],
    ] as const,
  });
}

function zoneMeteo(options: {
  identifiant: string;
  type: SituationY["type"];
  emprise: EmprisePolygone;
  altitudeMin: number | null;
  altitudeMax: number | null;
}): ZoneMeteo {
  return gelerProfond({
    identifiant: options.identifiant,
    nom: options.identifiant,
    type: options.type,
    emprise: options.emprise,
    altitudeMin: options.altitudeMin,
    altitudeMax: options.altitudeMax,
  }) as unknown as ZoneMeteo;
}

/** Zone X — Gherkin (secteur 55,40–55,50 / −21,10–−21,00 ; [500, 1500[). */
function zoneX(): ZoneMeteo {
  return zoneMeteo({
    identifiant: ID_X,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
    altitudeMin: 500,
    altitudeMax: 1500,
  });
}

/**
 * Treize situations Y — Gherkin.
 * Situations 1–6 : chevauchement ; 7–13 : aucun.
 * Frontières / angles : mêmes coordonnées exactes (revue).
 */
const SITUATIONS_Y: readonly SituationY[] = Object.freeze([
  Object.freeze({
    n: 1,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.45, -21.1, 55.55, -21.0),
    altitudeMin: 1000,
    altitudeMax: 2000,
    chevauche: true,
  }),
  Object.freeze({
    n: 2,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.45, -21.1, 55.55, -21.0),
    altitudeMin: 1499,
    altitudeMax: 1600,
    chevauche: true,
  }),
  Object.freeze({
    n: 3,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
    altitudeMin: 500,
    altitudeMax: 1500,
    chevauche: true,
  }),
  Object.freeze({
    n: 4,
    type: TYPE_ZONE_COMMUNE,
    emprise: empriseRectangulaire(55.42, -21.08, 55.48, -21.02),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: true,
  }),
  Object.freeze({
    n: 5,
    type: TYPE_ZONE_COMMUNE,
    emprise: empriseRectangulaire(55.3, -21.2, 55.6, -20.9),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: true,
  }),
  Object.freeze({
    n: 6,
    type: TYPE_ZONE_STATION,
    emprise: empriseRectangulaire(55.45, -21.05, 55.55, -20.95),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: true,
  }),
  Object.freeze({
    n: 7,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.45, -21.1, 55.55, -21.0),
    altitudeMin: 1500,
    altitudeMax: null,
    chevauche: false,
  }),
  Object.freeze({
    n: 8,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.45, -21.1, 55.55, -21.0),
    altitudeMin: null,
    altitudeMax: 500,
    chevauche: false,
  }),
  Object.freeze({
    n: 9,
    type: TYPE_ZONE_SECTEUR_ALTITUDE,
    emprise: empriseRectangulaire(55.4, -21.1, 55.5, -21.0),
    altitudeMin: 2000,
    altitudeMax: null,
    chevauche: false,
  }),
  Object.freeze({
    n: 10,
    type: TYPE_ZONE_COMMUNE,
    // Frontière commune exacte à lon = 55,50° (surface nulle).
    emprise: empriseRectangulaire(55.5, -21.1, 55.6, -21.0),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: false,
  }),
  Object.freeze({
    n: 11,
    type: TYPE_ZONE_COMMUNE,
    // Angle commun exact (55,50° ; −21,00°).
    emprise: empriseRectangulaire(55.5, -21.0, 55.6, -20.9),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: false,
  }),
  Object.freeze({
    n: 12,
    type: TYPE_ZONE_COMMUNE,
    emprise: empriseRectangulaire(55.6, -21.1, 55.7, -21.0),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: false,
  }),
  Object.freeze({
    n: 13,
    type: TYPE_ZONE_COMMUNE,
    emprise: empriseEnL(),
    altitudeMin: null,
    altitudeMax: null,
    chevauche: false,
  }),
]);

/**
 * Normalise une paire en duo trié d'identifiants (ordre lexicographique),
 * pour comparer sans dépendre du sens X↔Y ni de l'ordre interne.
 */
function duoTrie(
  paire: PaireZonesChevauchement | null | undefined,
): readonly [string, string] | null {
  if (paire === null || paire === undefined) {
    return null;
  }
  const a =
    "zoneIdA" in paire
      ? String((paire as { zoneIdA: unknown }).zoneIdA)
      : "zones" in paire && Array.isArray((paire as { zones: unknown }).zones)
        ? String((paire as { zones: unknown[] }).zones[0])
        : "identifiantA" in paire
          ? String((paire as { identifiantA: unknown }).identifiantA)
          : null;
  const b =
    "zoneIdB" in paire
      ? String((paire as { zoneIdB: unknown }).zoneIdB)
      : "zones" in paire && Array.isArray((paire as { zones: unknown }).zones)
        ? String((paire as { zones: unknown[] }).zones[1])
        : "identifiantB" in paire
          ? String((paire as { identifiantB: unknown }).identifiantB)
          : null;
  if (a === null || b === null) {
    throw new Error("paire de chevauchement sans identifiants nommés");
  }
  return a <= b ? ([a, b] as const) : ([b, a] as const);
}

function duosTries(
  paires: readonly PaireZonesChevauchement[],
): readonly (readonly [string, string])[] {
  const duos = paires.map((p) => duoTrie(p)!);
  const cles = new Set(duos.map((d) => `${d[0]}|${d[1]}`));
  expect(cles.size, "pas de doublon de paires").toBe(duos.length);
  return [...duos].sort((u, v) => {
    const c = u[0].localeCompare(v[0]);
    return c !== 0 ? c : u[1].localeCompare(v[1]);
  });
}

/** Découpage A–E — Données CASE (latitudes −21,10° à −21,00°, toutes altitudes). */
function decoupageABCDE(): readonly ZoneMeteo[] {
  const latMin = -21.1;
  const latMax = -21.0;
  return gelerProfond([
    zoneMeteo({
      identifiant: "A",
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.2, latMin, 55.24, latMax),
      altitudeMin: null,
      altitudeMax: null,
    }),
    zoneMeteo({
      identifiant: "B",
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.23, latMin, 55.27, latMax),
      altitudeMin: null,
      altitudeMax: null,
    }),
    zoneMeteo({
      identifiant: "C",
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.3, latMin, 55.34, latMax),
      altitudeMin: null,
      altitudeMax: null,
    }),
    zoneMeteo({
      identifiant: "D",
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.33, latMin, 55.37, latMax),
      altitudeMin: null,
      altitudeMax: null,
    }),
    zoneMeteo({
      identifiant: "E",
      type: TYPE_ZONE_COMMUNE,
      emprise: empriseRectangulaire(55.27, latMin, 55.3, latMax),
      altitudeMin: null,
      altitudeMax: null,
    }),
  ]);
}

describe("CASE-METEO-09 — zones qui se chevauchent", () => {
  it("test_CASE_METEO_09_zones_qui_se_chevauchent", () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const x = zoneX();

    // --- Treize comparaisons X ↔ Y, dans les deux sens ---
    for (const situation of SITUATIONS_Y) {
      const y = zoneMeteo({
        identifiant: `Y-${situation.n}`,
        type: situation.type,
        emprise: situation.emprise,
        altitudeMin: situation.altitudeMin,
        altitudeMax: situation.altitudeMax,
      });

      const xy = detecterChevauchementZones(x, y);
      const yx = detecterChevauchementZones(y, x);

      if (situation.chevauche) {
        const duoXy = duoTrie(xy);
        const duoYx = duoTrie(yx);
        expect(duoXy, `situation ${situation.n} X→Y`).not.toBeNull();
        expect(duoYx, `situation ${situation.n} Y→X`).not.toBeNull();
        expect(duoXy).toEqual([ID_X, `Y-${situation.n}`].sort());
        expect(duoYx).toEqual(duoXy);
      } else {
        expect(duoTrie(xy), `situation ${situation.n} X→Y`).toBeNull();
        expect(duoTrie(yx), `situation ${situation.n} Y→X`).toBeNull();
      }
    }

    const avecChevauchement = SITUATIONS_Y.filter((s) => s.chevauche);
    expect(avecChevauchement).toHaveLength(6);

    // --- Découpage A–E : exactement les paires A–B et C–D ---
    const zones = decoupageABCDE();
    const paires = listerChevauchementsZones(zones);
    expect(duosTries(paires)).toEqual([
      ["A", "B"],
      ["C", "D"],
    ]);

    // Ordre inverse des zones : mêmes paires, une seule fois chacune.
    const zonesInverse = gelerProfond(
      [...zones].reverse(),
    ) as readonly ZoneMeteo[];
    const pairesInverse = listerChevauchementsZones(zonesInverse);
    expect(duosTries(pairesInverse)).toEqual([
      ["A", "B"],
      ["C", "D"],
    ]);
    expect(pairesInverse).toHaveLength(2);
  });
});
