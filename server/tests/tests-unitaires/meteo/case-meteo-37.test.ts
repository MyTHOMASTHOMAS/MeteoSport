/**
 * CASE-METEO-37 — Lune et soleil calculés localement, sans appel externe
 * (SPEC-METEO-01 AC-6 / portée, REQ-024, REQ-107, REQ-113 ; décision
 * équipe 26/11/2026 ; ADR-005, ADR-008, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau unitaire Vitest (ADR-011 pts 1, 7) : moteur pur `solunar.engine`
 * via `domain/meteo/index.ts` (`Object.freeze`, TZ processus UTC puis
 * `Europe/Paris`, zéro réseau). Valeurs attendues écrites à la main
 * (Meeus) — jamais produites par `suncalc`.
 *
 * Frontière : catalogue méthode → METEO-06 ; classement pêche → PECHE-02 ;
 * arrivée après coucher → CALC-04.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `calculerPhaseLune`, `calculerPositionLune`, `calculerLeverCoucherSoleil`
 *   ← `server/src/domain/meteo/index.js` (SRV-DOM-016 → SRV-DOM-015
 *   `solunar.engine.ts`, `signature-server-domain.md`)
 * - Écart sommaire : SRV-DOM-015 ne cite pas encore la position de la lune
 *   (vérifiée ici) — symbole `calculerPositionLune` attendu au même point
 *   d'entrée.
 */
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";

import {
  calculerLeverCoucherSoleil,
  calculerPhaseLune,
  calculerPositionLune,
} from "../../../src/domain/meteo/index.js";

/** Point Saint-Denis — Données CASE. */
const LATITUDE = -20.88;
const LONGITUDE = 55.45;

/** Tolérances — Données CASE. */
const TOL_ANGLE_PHASE_DEG = 5;
const TOL_PARTIE_ECLAIREE = 0.03;
const TOL_HAUTEUR_DIRECTION_DEG = 3;
const TOL_SOLEIL_MS = 3 * 60 * 1000;

type EvolutionLune = "croissante" | "decroissante";

type PhaseAttendue = {
  readonly instantIso: string;
  readonly anglePhaseDeg: number;
  readonly partieEclairee: number;
  readonly evolution: EvolutionLune;
};

type PositionAttendue = {
  readonly instantIso: string;
  readonly hauteurDeg: number;
  readonly directionDeg: number;
};

type SoleilAttendu = {
  readonly dateJourReunion: string;
  readonly leverIso: string;
  readonly coucherIso: string;
};

/** Phase à 12h00 Réunion — Gherkin. */
const PHASES: readonly PhaseAttendue[] = Object.freeze([
  Object.freeze({
    instantIso: "2027-01-08T12:00:00.000+04:00",
    anglePhaseDeg: 5,
    partieEclairee: 0.0,
    evolution: "croissante" as const,
  }),
  Object.freeze({
    instantIso: "2027-01-15T12:00:00.000+04:00",
    anglePhaseDeg: 84,
    partieEclairee: 0.45,
    evolution: "croissante" as const,
  }),
  Object.freeze({
    instantIso: "2027-01-22T12:00:00.000+04:00",
    anglePhaseDeg: 178,
    partieEclairee: 1.0,
    evolution: "croissante" as const,
  }),
  Object.freeze({
    instantIso: "2027-01-29T12:00:00.000+04:00",
    anglePhaseDeg: 269,
    partieEclairee: 0.51,
    evolution: "decroissante" as const,
  }),
]);

/** Position lune le 15/01/2027 — Gherkin. */
const POSITIONS: readonly PositionAttendue[] = Object.freeze([
  Object.freeze({
    instantIso: "2027-01-15T15:00:00.000+04:00",
    hauteurDeg: 37,
    directionDeg: 55,
  }),
  Object.freeze({
    instantIso: "2027-01-15T21:00:00.000+04:00",
    hauteurDeg: 33,
    directionDeg: 304,
  }),
]);

/** Lever / coucher — Gherkin (± 3 min). */
const SOLEILS: readonly SoleilAttendu[] = Object.freeze([
  Object.freeze({
    dateJourReunion: "2027-01-15",
    leverIso: "2027-01-15T05:49:00.000+04:00",
    coucherIso: "2027-01-15T19:05:00.000+04:00",
  }),
  Object.freeze({
    dateJourReunion: "2027-06-21",
    leverIso: "2027-06-21T06:54:00.000+04:00",
    coucherIso: "2027-06-21T17:46:00.000+04:00",
  }),
]);

type ResultatPhase = {
  readonly anglePhaseDeg: number;
  readonly partieEclairee: number;
  readonly evolution: EvolutionLune | string;
};

type ResultatPosition = {
  readonly hauteurDeg: number;
  readonly directionDeg: number;
};

type ResultatSoleil = {
  readonly lever: Date | string;
  readonly coucher: Date | string;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function point(): Readonly<{ latitude: number; longitude: number }> {
  return gelerProfond({ latitude: LATITUDE, longitude: LONGITUDE });
}

function ecartAngleDeg(a: number, b: number): number {
  const d = Math.abs(a - b) % 360;
  return d > 180 ? 360 - d : d;
}

function enDate(valeur: Date | string): Date {
  return valeur instanceof Date ? valeur : new Date(valeur);
}

function normaliserEvolution(brute: string): EvolutionLune {
  const t = brute
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (t.includes("decroiss") || t.includes("descending") || t.includes("wane")) {
    return "decroissante";
  }
  return "croissante";
}

function calculerTout(): {
  phases: ResultatPhase[];
  positions: ResultatPosition[];
  soleils: ResultatSoleil[];
} {
  const p = point();
  const phases = PHASES.map((ref) => {
    const r = calculerPhaseLune(
      new Date(ref.instantIso),
      p,
    ) as ResultatPhase;
    return {
      anglePhaseDeg: Number(r.anglePhaseDeg),
      partieEclairee: Number(r.partieEclairee),
      evolution: normaliserEvolution(String(r.evolution)),
    };
  });
  const positions = POSITIONS.map((ref) => {
    const r = calculerPositionLune(
      new Date(ref.instantIso),
      p,
    ) as ResultatPosition;
    return {
      hauteurDeg: Number(r.hauteurDeg),
      directionDeg: Number(r.directionDeg),
    };
  });
  const soleils = SOLEILS.map((ref) => {
    const r = calculerLeverCoucherSoleil(
      ref.dateJourReunion,
      p,
    ) as ResultatSoleil;
    return { lever: r.lever, coucher: r.coucher };
  });
  return { phases, positions, soleils };
}

function assertIdentiques(
  a: ReturnType<typeof calculerTout>,
  b: ReturnType<typeof calculerTout>,
  libelle: string,
): void {
  expect(a.phases, `${libelle} phases`).toEqual(b.phases);
  expect(a.positions, `${libelle} positions`).toEqual(b.positions);
  for (let i = 0; i < a.soleils.length; i += 1) {
    expect(enDate(a.soleils[i]!.lever).getTime()).toBe(
      enDate(b.soleils[i]!.lever).getTime(),
    );
    expect(enDate(a.soleils[i]!.coucher).getTime()).toBe(
      enDate(b.soleils[i]!.coucher).getTime(),
    );
  }
}

describe("CASE-METEO-37 — lune et soleil calculés localement", () => {
  let fetchSpy: MockInstance<typeof fetch>;
  let tzInitial: string | undefined;

  beforeEach(() => {
    tzInitial = process.env.TZ;
    process.env.TZ = "UTC";
    fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(() => {
      throw new Error("aucun appel réseau autorisé (CASE-METEO-37)");
    });
  });

  afterEach(() => {
    fetchSpy.mockRestore();
    if (tzInitial === undefined) {
      delete process.env.TZ;
    } else {
      process.env.TZ = tzInitial;
    }
  });

  it("test_CASE_METEO_37_lune_et_soleil_calcules_localement", () => {
    expect(process.env.TZ).toBe("UTC");

    // --- Phase de la lune ---
    for (const ref of PHASES) {
      const resultat = calculerPhaseLune(
        new Date(ref.instantIso),
        point(),
      ) as ResultatPhase;

      expect(
        ecartAngleDeg(resultat.anglePhaseDeg, ref.anglePhaseDeg),
      ).toBeLessThanOrEqual(TOL_ANGLE_PHASE_DEG);

      expect(resultat.partieEclairee).toBeGreaterThanOrEqual(0);
      expect(resultat.partieEclairee).toBeLessThanOrEqual(1);
      expect(
        Math.abs(resultat.partieEclairee - ref.partieEclairee),
      ).toBeLessThanOrEqual(TOL_PARTIE_ECLAIREE);

      expect(normaliserEvolution(String(resultat.evolution))).toBe(
        ref.evolution,
      );
    }

    // --- Position de la lune (direction depuis le nord) ---
    for (const ref of POSITIONS) {
      const resultat = calculerPositionLune(
        new Date(ref.instantIso),
        point(),
      ) as ResultatPosition;

      expect(
        Math.abs(resultat.hauteurDeg - ref.hauteurDeg),
      ).toBeLessThanOrEqual(TOL_HAUTEUR_DIRECTION_DEG);
      expect(
        ecartAngleDeg(resultat.directionDeg, ref.directionDeg),
      ).toBeLessThanOrEqual(TOL_HAUTEUR_DIRECTION_DEG);
    }

    // --- Lever / coucher du soleil (jour de La Réunion) ---
    for (const ref of SOLEILS) {
      const resultat = calculerLeverCoucherSoleil(
        ref.dateJourReunion,
        point(),
      ) as ResultatSoleil;

      expect(
        Math.abs(
          enDate(resultat.lever).getTime() - new Date(ref.leverIso).getTime(),
        ),
      ).toBeLessThanOrEqual(TOL_SOLEIL_MS);
      expect(
        Math.abs(
          enDate(resultat.coucher).getTime() -
            new Date(ref.coucherIso).getTime(),
        ),
      ).toBeLessThanOrEqual(TOL_SOLEIL_MS);
    }

    // --- Même résultat (aucun cache) ---
    const premier = calculerTout();
    const second = calculerTout();
    assertIdentiques(premier, second, "recalcul UTC");

    // --- Processus Europe/Paris : résultats strictement identiques ---
    const racineServeur = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../../..",
    );
    const script = `
      import { calculerPhaseLune, calculerPositionLune, calculerLeverCoucherSoleil }
        from './src/domain/meteo/index.js';
      const p = Object.freeze({ latitude: ${LATITUDE}, longitude: ${LONGITUDE} });
      const phases = ${JSON.stringify(PHASES.map((x) => x.instantIso))}.map((iso) => {
        const r = calculerPhaseLune(new Date(iso), p);
        return {
          anglePhaseDeg: Number(r.anglePhaseDeg),
          partieEclairee: Number(r.partieEclairee),
          evolution: String(r.evolution),
        };
      });
      const positions = ${JSON.stringify(POSITIONS.map((x) => x.instantIso))}.map((iso) => {
        const r = calculerPositionLune(new Date(iso), p);
        return {
          hauteurDeg: Number(r.hauteurDeg),
          directionDeg: Number(r.directionDeg),
        };
      });
      const soleils = ${JSON.stringify(
        SOLEILS.map((x) => x.dateJourReunion),
      )}.map((jour) => {
        const r = calculerLeverCoucherSoleil(jour, p);
        return {
          lever: new Date(r.lever).toISOString(),
          coucher: new Date(r.coucher).toISOString(),
        };
      });
      process.stdout.write(JSON.stringify({ phases, positions, soleils }));
    `;

    const enfant = spawnSync(
      process.execPath,
      // Chargeur TypeScript (devDependency serveur) : les sources `.ts` sont
      // importées via leurs spécificateurs `.js`, comme dans le processus UTC.
      ["--import", "tsx", "--input-type=module", "-e", script],
      {
        cwd: racineServeur,
        env: { ...process.env, TZ: "Europe/Paris" },
        encoding: "utf8",
      },
    );

    expect(
      enfant.status,
      `processus Paris : ${enfant.stderr || enfant.error?.message || ""}`,
    ).toBe(0);
    const depuisParis = JSON.parse(enfant.stdout) as {
      phases: ResultatPhase[];
      positions: ResultatPosition[];
      soleils: { lever: string; coucher: string }[];
    };

    for (let i = 0; i < premier.phases.length; i += 1) {
      expect(depuisParis.phases[i]!.anglePhaseDeg).toBe(
        premier.phases[i]!.anglePhaseDeg,
      );
      expect(depuisParis.phases[i]!.partieEclairee).toBe(
        premier.phases[i]!.partieEclairee,
      );
      expect(normaliserEvolution(String(depuisParis.phases[i]!.evolution))).toBe(
        premier.phases[i]!.evolution,
      );
    }
    expect(depuisParis.positions).toEqual(premier.positions);
    for (let i = 0; i < premier.soleils.length; i += 1) {
      expect(new Date(depuisParis.soleils[i]!.lever).getTime()).toBe(
        enDate(premier.soleils[i]!.lever).getTime(),
      );
      expect(new Date(depuisParis.soleils[i]!.coucher).getTime()).toBe(
        enDate(premier.soleils[i]!.coucher).getTime(),
      );
    }

    // Aucun appel réseau.
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
