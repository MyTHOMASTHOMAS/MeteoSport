/**
 * Non-régression : textes et valeurs d'un résultat d'itinéraire lisibles par
 * l'utilisateur (défauts D1, D2, D4 et D9 de
 * `docs/audit-conformite-ecrans.md`).
 */
import { describe, expect, it } from "vitest";

import { calculerQuantites } from "../../../src/domain/calc/index.js";
import {
  construireFaits,
  rediger,
} from "../../../src/domain/explanation/index.js";
import { mapperResultatsCalcul } from "../../../src/services/trail/trail-itinerary-results.service.js";

describe("explication du verdict (D1)", () => {
  it("n'écrit ni « au » ni « à » quand le passage et l'heure manquent", () => {
    const { texte } = rediger({
      verdict: "à risque",
      criteres: [{ nom: "pluie récente", zone: "Zone A" }],
    });

    expect(texte).toContain("pluie récente en Zone A.");
  });

  it("affiche l'heure de La Réunion et accorde le sens du passage", () => {
    const { texte } = rediger({
      verdict: "à risque",
      criteres: [
        {
          nom: "vent",
          zone: "Zone A",
          passage: "aller",
          heure: "2026-12-08T09:30:00.000Z",
        },
      ],
    });

    expect(texte).toContain("vent en Zone A à l'aller à 13:30");
  });

  it("nomme les données manquantes une seule fois, sans les reprendre en cause", () => {
    const nonEvaluable = {
      libelle: "pluie récente",
      donnee: "pluieRecente",
      issue: "non_evaluable",
      zone: "Z-1",
    };
    const faits = construireFaits({
      verdict: {
        verdict: "a_risque",
        criteres: [
          {
            libelle: "température élevée",
            donnee: "temperature",
            valeurObservee: 30.6,
            zone: "Z-1",
          },
          nonEvaluable,
        ],
        criteresNonEvaluables: [nonEvaluable, { ...nonEvaluable, zone: "Z-2" }],
      },
    } as never);

    expect(faits.donneesManquantes).toEqual(["cumul de pluie récente"]);
    expect(faits.criteres?.map((c) => c.nom)).toEqual(["température élevée"]);
    expect(faits.criteres?.[0]?.valeur).toBe("30,6 °C");
  });
});

const PROFIL = {
  poids: 70,
  defautsAppliques: ["poids"],
  avertissements: ["poids absent : valeur par défaut appliquée"],
};

function quantitesSansTemperature() {
  return calculerQuantites({
    profil: PROFIL,
    trajet: {
      troncons: [
        { dureeHeures: 1, altitudes: [100, 200], nomZone: "Côte ouest" },
      ],
    },
    parametres: {},
    tablesRegles: {},
  } as never);
}

describe("quantités (D4)", () => {
  it("liste à part les zones sans température et les valeurs par défaut", () => {
    const quantites = quantitesSansTemperature();

    expect(quantites.zonesSansTemperature).toEqual(["Côte ouest"]);
    expect(quantites.valeursParDefaut).toEqual([
      { champ: "poids", valeur: 70 },
    ]);
  });
});

describe("résultats envoyés à l'écran (D2, D4, D9)", () => {
  const resultats = mapperResultatsCalcul(
    {
      resultats: {
        niveau: { identifiantPalier: "p1", niveau: "débutant" },
        tempsParcours: null,
        heuresPassage: null,
        quantites: quantitesSansTemperature(),
        equipement: {
          equipements: [
            {
              nom: "coupe-vent",
              motifs: [{ condition: "vent", zone: "Z-OUEST-BAS" }],
            },
          ],
        },
        pointsEau: null,
        explication: { texte: "Verdict.", estGenereParIA: false },
        verdict: {
          verdict: "a_risque",
          criteres: [
            {
              libelle: "température élevée",
              donnee: "temperature",
              valeurObservee: 30.6,
              zone: "Z-OUEST-BAS",
              nomZone: "Z-OUEST-BAS",
            },
          ],
          alertes: [],
        },
      },
    } as never,
    {
      heureDepartIso: "2026-12-08T08:00:00+04:00",
      pointsEauStockes: [],
      estMixteHorsPanel: false,
      nomsZone: new Map([["Z-OUEST-BAS", "Côte ouest"]]),
    },
  );

  it("nomme les zones au lieu de leur code", () => {
    expect(resultats.equipement.elements[0]?.motifs[0]?.nomZone).toBe(
      "Côte ouest",
    );
    expect(resultats.verdict.criteres[0]?.nomZone).toBe("Côte ouest");
  });

  it("donne l'unité de la valeur observée", () => {
    expect(resultats.verdict.criteres[0]?.valeur).toBe("30,6 °C");
  });

  it("sépare zones sans température et valeurs par défaut", () => {
    expect(resultats.quantites.zonesSansTemperature).toEqual(["Côte ouest"]);
    expect(resultats.valeursParDefaut).toEqual([
      { champ: "poids", valeur: 70 },
    ]);
  });
});
