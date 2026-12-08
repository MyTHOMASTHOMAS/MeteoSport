/**
 * Carte plein écran de l'itinéraire (`ECR-TRAIL-04`).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AVERTISSEMENT_POINTS_EAU } from "@meteosport/shared/schemas/assessment.schema.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";
import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";

const choisi = creerTrajet({
  sentiers: [{ id: "S2", nom: "Sentier du radier", etat: "desactive" }],
  pointsEau: {
    sourceDisponible: true,
    points: [
      {
        id: "dddddddd-0001-4000-8000-000000000001",
        nom: "Source du gîte",
        position: { lon: 55.405, lat: -21.005, altitude: 900 },
        sentierIds: ["S2"],
        sourceMajLe: "2027-01-10",
        estIndicatif: true,
      },
    ],
    dateSource: { date: "2027-01-10T04:00:00.000Z", nature: "producteur" },
    avertissement: AVERTISSEMENT_POINTS_EAU,
    message: null,
  },
});
const conseille = creerTrajet({
  type: "trajet_conseille",
  sentiers: [{ id: "S4", nom: "Roche Écrite", etat: "ouvert" }],
});

function afficher(avecConseille: boolean): void {
  render(
    <TrailResultPage
      resultat={creerReponseItineraire({
        trajetChoisi: choisi,
        trajetConseille: avecConseille ? conseille : null,
      })}
    />,
  );
}

const carte = (): HTMLElement =>
  screen.getByRole("dialog", { name: "Carte de l'itinéraire" });

async function ouvrir(): Promise<void> {
  await userEvent.click(screen.getByRole("button", { name: "Plein écran" }));
}

beforeEach(() => {
  trailSearchStore.reinitialiser?.();
  vi.stubGlobal("fetch", () =>
    Promise.resolve(new Response("{}", { status: 503 })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("carte plein écran", () => {
  it("montre départ, arrivée, état du sentier, points d'eau et leur avertissement", async () => {
    afficher(false);
    await ouvrir();

    const vue = within(carte());
    expect(vue.getByTitle("Départ")).toBeInTheDocument();
    expect(vue.getByTitle("Arrivée")).toBeInTheDocument();
    expect(
      vue.getByTitle("Sentier du radier : désactivé"),
    ).toBeInTheDocument();
    expect(vue.getByTitle("Point d'eau : Source du gîte")).toBeInTheDocument();
    expect(vue.getByText("Légende")).toBeInTheDocument();
    expect(vue.getByText(AVERTISSEMENT_POINTS_EAU)).toBeVisible();
    expect(vue.getByText(/Source du 10\/01\/2027/)).toBeVisible();
    expect(vue.queryByRole("checkbox")).toBeNull();
    expect(vue.getByRole("button", { name: "Recentrer" })).toBeInTheDocument();
  });

  it("affiche ou masque le trajet conseillé", async () => {
    afficher(true);
    await ouvrir();
    const bascule = within(carte()).getByRole<HTMLInputElement>("checkbox", {
      name: "Afficher le trajet conseillé",
    });

    expect(bascule.checked).toBe(true);
    await userEvent.click(bascule);
    expect(bascule.checked).toBe(false);
  });

  it("se ferme par « Fermer » et par Échap", async () => {
    afficher(false);
    await ouvrir();
    await userEvent.click(
      within(carte()).getByRole("button", { name: "Fermer" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();

    await ouvrir();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
