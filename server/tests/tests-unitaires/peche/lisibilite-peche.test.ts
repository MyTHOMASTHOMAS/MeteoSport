/**
 * Non-régression : justifications d'un spot lisibles par l'utilisateur
 * (défauts D2, D3 et D9 de `docs/audit-conformite-ecrans.md`).
 */
import { describe, expect, it } from "vitest";

import { evaluerActivitePeche } from "../../../src/domain/comp/comparator-peche.helper.js";
import { evaluerCriteresSpot } from "../../../src/domain/peche/spot-scoring-criteria.helper.js";
import { BAREME_PECHE_DEFAUT } from "../../../src/domain/peche/spot-scoring.types.js";
import { nommerZone } from "../../../src/services/meteo/weather-read-format.service.js";

function criteres(donnees: Record<string, unknown>, retires: string[] = []) {
  return evaluerCriteresSpot(
    { id: "s1", nom: "Spot", secteurPluie: "Z-1", donnees },
    BAREME_PECHE_DEFAUT,
    new Set(retires) as never,
    "2026-12-08T08:00:00+04:00",
  ).criteres;
}

describe("justifications d'un spot", () => {
  it("n'expose ni référence de spécification ni identifiant de critère (D3)", () => {
    const textes = criteres({}, ["houle"]).map((c) => c.explication);

    expect(textes.join(" ")).not.toMatch(/SPEC-|clarte|maree/);
    expect(textes).toContain(
      "Clarté de l'eau : critère provisoirement écarté, donnée indisponible ou périmée.",
    );
    expect(textes).toContain(
      "Houle : critère retiré du calcul faute de source gratuite.",
    );
  });

  it("arrondit les mesures à une décimale (D9)", () => {
    const [vent] = criteres({ ventKmH: 10.75 });

    expect(vent?.valeur).toBe("10,8 km/h");
    expect(vent?.explication).toContain("10,8 km/h");
  });
});

describe("seuils cités dans une justification (D9)", () => {
  it("écrit les seuils avec une virgule décimale", () => {
    const textes = criteres({ houleM: 3.2, pluieMmH: 0.1 }).map(
      (c) => c.explication,
    );

    expect(textes.join(" ")).toContain("3,2 m > 1,5 m");
  });
});

describe("nom d'une zone météo (D2)", () => {
  const zones = [{ identifiant: "Z-OUEST-BAS", nom: "Côte ouest" }] as never;

  it("remplace le code par le nom, et garde le code d'une zone inconnue", () => {
    expect(nommerZone("Z-OUEST-BAS", zones)).toBe("Côte ouest");
    expect(nommerZone("Z-AUTRE", zones)).toBe("Z-AUTRE");
  });
});

describe("justification pêche du comparateur (D3)", () => {
  it("nomme les critères écartés au lieu de leur identifiant", () => {
    const { justification } = evaluerActivitePeche({
      spots: [
        {
          id: "s1",
          nom: "Spot",
          score: 40,
          distanceKm: 1,
          criteresNonEvaluables: ["clarte"],
        },
      ] as never,
      criteresRetiresGlobaux: ["maree"],
      seuilFavorablePeche: 50,
      vigilanceActive: false,
    });

    expect(justification).toContain(
      "Critère(s) retiré(s) faute de source gratuite : Marée.",
    );
    expect(justification).toContain(
      "Critère(s) non évaluable(s) : Clarté de l'eau.",
    );
  });
});
