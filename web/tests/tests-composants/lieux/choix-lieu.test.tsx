/**
 * Choix du point de départ par un lieu en pêche et sur « Aujourd'hui »
 * (`ECR-PECHE-01`, `ECR-TRANS-01`, audit D6) : commune ou position actuelle.
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  COMMUNES_REUNION,
  EMPRISE_REUNION,
} from "@meteosport/shared/constants/territory.constants.js";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { FishingSearchForm } from "../../../src/components/features/peche/fishing-search-form.js";
import { HomePage } from "../../../src/pages/home-page.js";
import { fishingSearchStore } from "../../../src/stores/fishing-search.store.js";

const corpsEnvoyes: { url: string; corps: Record<string, unknown> }[] = [];

/** Simule la géolocalisation du navigateur. */
function simulerPosition(latitude: number, longitude: number): void {
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (succes: (p: unknown) => void) =>
        succes({ coords: { latitude, longitude } }),
    },
  });
}

function accueil(): void {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

const depart = (): HTMLElement => screen.getByLabelText("Point de départ");
const duree = (): HTMLElement =>
  screen.getByLabelText("Temps disponible sur place");

beforeEach(() => {
  corpsEnvoyes.length = 0;
  fishingSearchStore.reinitialiser();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (typeof init?.body === "string") {
      corpsEnvoyes.push({
        url,
        corps: JSON.parse(init.body) as Record<string, unknown>,
      });
    }
    return Promise.resolve(new Response("{}", { status: 503 }));
  });
});

afterEach(() => {
  cleanup();
  fishingSearchStore.reinitialiser();
  vi.unstubAllGlobals();
});

describe("communes proposées", () => {
  it("compte les 24 communes, toutes dans l'île et sans doublon", () => {
    expect(new Set(COMMUNES_REUNION.map((c) => c.nom)).size).toBe(24);
    for (const c of COMMUNES_REUNION) {
      expect(c.latitude).toBeGreaterThanOrEqual(EMPRISE_REUNION.sud);
      expect(c.latitude).toBeLessThanOrEqual(EMPRISE_REUNION.nord);
      expect(c.longitude).toBeGreaterThanOrEqual(EMPRISE_REUNION.ouest);
      expect(c.longitude).toBeLessThanOrEqual(EMPRISE_REUNION.est);
    }
  });
});

describe("« Aujourd'hui » (ECR-TRANS-01)", () => {
  it("demande une commune et une durée, sans coordonnées à saisir", async () => {
    const user = userEvent.setup();
    accueil();
    expect(screen.queryByLabelText(/latitude|longitude/i)).toBeNull();

    await user.selectOptions(depart(), "Le Port");
    await user.selectOptions(duree(), "3 h");
    await user.click(
      screen.getByRole("button", { name: "Comparer les activités" }),
    );

    await waitFor(() => expect(corpsEnvoyes).toHaveLength(1));
    expect(corpsEnvoyes[0]?.corps).toMatchObject({
      depart: { latitude: -20.9373, longitude: 55.2919, libelle: "Le Port" },
      dureeMinutes: 180,
    });
  });

  it("accepte la position actuelle", async () => {
    const user = userEvent.setup();
    simulerPosition(-21.05, 55.25);
    accueil();

    await user.click(
      screen.getByRole("button", { name: "Utiliser ma position" }),
    );
    expect(
      within(depart()).getByRole("option", { name: "Ma position" }),
    ).toHaveProperty("selected", true);
    await user.click(
      screen.getByRole("button", { name: "Comparer les activités" }),
    );

    await waitFor(() => expect(corpsEnvoyes).toHaveLength(1));
    expect(corpsEnvoyes[0]?.corps).toMatchObject({
      depart: { latitude: -21.05, longitude: 55.25 },
    });
  });

  it("refuse une position hors de La Réunion", async () => {
    const user = userEvent.setup();
    simulerPosition(48.85, 2.35);
    accueil();

    await user.click(
      screen.getByRole("button", { name: "Utiliser ma position" }),
    );

    expect(screen.getByRole("alert")).toHaveTextContent("hors de La Réunion");
    expect(
      within(depart()).queryByRole("option", { name: "Ma position" }),
    ).toBeNull();
  });

  it("reporte le départ et la durée sur la recherche pêche", async () => {
    const user = userEvent.setup();
    accueil();
    await user.selectOptions(depart(), "Le Port");
    await user.selectOptions(duree(), "4 h");
    await user.click(
      screen.getByRole("button", { name: "Comparer les activités" }),
    );
    cleanup();

    render(<FishingSearchForm />);

    expect(depart()).toHaveDisplayValue("Le Port");
    expect(duree()).toHaveDisplayValue("4 h");
  });
});

describe("Pêche (ECR-PECHE-01)", () => {
  it("envoie la commune choisie", async () => {
    const user = userEvent.setup();
    render(<FishingSearchForm />);

    await user.selectOptions(depart(), "Saint-Pierre");
    await user.click(
      screen.getByRole("button", { name: "Recommander des spots" }),
    );

    await waitFor(() => expect(corpsEnvoyes).toHaveLength(1));
    expect(corpsEnvoyes[0]?.corps).toMatchObject({
      depart: { libelle: "Saint-Pierre", latitude: -21.3393 },
      dureeMinutes: 180,
    });
  });
});
