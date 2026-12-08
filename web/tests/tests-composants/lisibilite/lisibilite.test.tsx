/**
 * Non-régression : valeurs affichées lisibles (défauts D4 et D9 de
 * `docs/audit-conformite-ecrans.md`).
 */
import { cleanup, render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { formaterJourFr } from "@meteosport/shared/utils/display-rounding.utils.js";
import { ForecastDays } from "../../../src/components/features/meteo/forecast-days.js";
import { SuppliesPanel } from "../../../src/components/features/calc/supplies-panel.js";
import { FishingSpotCard } from "../../../src/components/features/peche/fishing-spot-card.js";

afterEach(cleanup);

describe("valeurs affichées", () => {
  it("écrit la date au format français", () => {
    expect(formaterJourFr("2026-12-08")).toBe("08/12/2026");
  });

  it("donne l'unité de l'ensoleillement", () => {
    const { container } = render(
      <ForecastDays
        zones={
          [
            {
              zoneId: "z1",
              jours: [
                {
                  date: "2026-12-08",
                  heures: [
                    {
                      heure: 10,
                      temperatureC: 20,
                      pluieMm: 0,
                      ventMoyenKmh: 5,
                      rafalesKmh: 9,
                      ensoleillement: 974.33,
                    },
                  ],
                  synthese: {},
                },
              ],
            },
          ] as never
        }
      />,
    );

    expect(container.textContent).toContain("Soleil : 974 s");
  });

  it("nomme les données de profil remplacées par défaut", () => {
    const { container } = render(
      <SuppliesPanel
        quantites={{
          eauLitres: 1,
          energieKcal: 100,
          correctionChaleurAppliquee: true,
          zonesSansTemperature: [],
        }}
        valeursParDefaut={[
          { champ: "age", valeur: 40 },
          { champ: "vma", valeur: 10 },
        ]}
      />,
    );

    expect(container.textContent).toContain("pour l'âge, la VMA.");
  });

  it("n'affiche pas de score et n'écrit « (estimation) » qu'une fois", () => {
    const { container } = render(
      <MemoryRouter>
        <FishingSpotCard
          spot={
            {
              id: "s1",
              nom: "Spot",
              rang: 1,
              score: 34.65,
              distanceKm: 2,
              commune: null,
              verdict: "favorable",
              alertes: [],
              alertePrioritaire: null,
              invitationReglementationLocale: null,
              criteres: [
                {
                  critere: "maree",
                  statut: "evalue",
                  favorable: true,
                  valeur: "montante (estimation)",
                  estimation: true,
                  explication: "Marée favorable.",
                  dateDonnee: null,
                },
              ],
            } as never
          }
        />
      </MemoryRouter>,
    );

    // `ECR-PECHE-02` : le rang et les critères expliquent, aucun score chiffré.
    expect(container.textContent).not.toMatch(/score|\/100/i);
    expect(container.textContent).toContain("Meilleures conditions");
    expect(container.textContent?.match(/\(estimation\)/g)).toHaveLength(1);
  });
});
