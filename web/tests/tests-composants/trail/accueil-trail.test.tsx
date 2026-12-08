/**
 * Accueil Trail et aide à la saisie des points (`ECR-TRAIL-01`,
 * `ECR-TRAIL-02`, audit D5).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailHomePage } from "../../../src/pages/trail-home-page.js";
import { TrailSearchPage } from "../../../src/pages/trail-search-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const REPERES = {
  pointsAcces: ["Cilaos", "Piton Des Neiges"],
  parcoursPilotes: [
    {
      id: "7f1f3a52-1111-4a2b-9c3d-000000000001",
      nom: "Piton des Neiges",
      cotation: "Difficile",
      depart: "Cilaos",
      arrivee: "Piton Des Neiges",
    },
  ],
};

let reponse: unknown = REPERES;

function monter(chemin: string): void {
  render(
    <MemoryRouter initialEntries={[chemin]}>
      <Routes>
        <Route path="/trail" element={<TrailHomePage />} />
        <Route path="/trail/recherche" element={<TrailSearchPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  reponse = REPERES;
  trailSearchStore.reinitialiser();
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve(
      String(url).includes("/api/trail/reperes")
        ? new Response(JSON.stringify(reponse), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          })
        : new Response("{}", { status: 503 }),
    ),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("accueil Trail", () => {
  it("offre les deux modes, les parcours pilotes et le rappel du .gpx, sans sélecteur de date", async () => {
    monter("/trail");

    expect(
      screen
        .getByRole("link", { name: /Départ → arrivée/ })
        .getAttribute("href"),
    ).toBe("/trail/recherche");
    expect(
      screen
        .getByRole("link", { name: /Par distance ou niveau/ })
        .getAttribute("href"),
    ).toBe("/trail/recherche?mode=suggestion");
    expect(
      await screen.findByRole("button", { name: /Piton des Neiges/ }),
    ).toBeDefined();
    expect(screen.getByText(/cotation officielle : Difficile/i)).toBeDefined();
    expect(screen.getByText(/exportez votre tracé \.gpx/)).toBeDefined();
    expect(screen.getByText(/Aujourd'hui \d\d\/\d\d/)).toBeDefined();
    expect(document.querySelector('input[type="date"]')).toBeNull();
  });

  it("ouvre la recherche pré-remplie depuis un parcours pilote", async () => {
    monter("/trail");

    await userEvent.click(
      await screen.findByRole("button", { name: /Piton des Neiges/ }),
    );

    expect(screen.getByLabelText<HTMLInputElement>("Départ").value).toBe(
      "Cilaos",
    );
    expect(screen.getByLabelText<HTMLInputElement>("Arrivée").value).toBe(
      "Piton Des Neiges",
    );
  });

  it("annonce un référentiel vide", async () => {
    reponse = { pointsAcces: [], parcoursPilotes: [] };
    monter("/trail");

    expect(await screen.findByText("Aucun parcours chargé")).toBeDefined();
  });
});

describe("saisie des points", () => {
  it("suggère les points connus au départ et à l'arrivée", async () => {
    monter("/trail/recherche");
    const depart = screen.getByLabelText("Départ");

    await waitFor(() => {
      const liste = depart.getAttribute("list");
      const options = document.getElementById(liste ?? "")?.querySelectorAll("option") ?? [];
      expect([...options].map((o) => o.getAttribute("value"))).toEqual(
        REPERES.pointsAcces,
      );
    });
    expect(screen.getByLabelText("Arrivée").getAttribute("list")).toBe(
      depart.getAttribute("list"),
    );
  });

  it("ouvre le mode distance ou niveau demandé par l'accueil", () => {
    monter("/trail/recherche?mode=suggestion");

    expect(
      screen
        .getByRole("tab", { name: "Suggestion de trace" })
        .getAttribute("aria-selected"),
    ).toBe("true");
  });
});
