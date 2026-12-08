/**
 * Administration par des noms et des dates lisibles (`ECR-ADM-02`,
 * `ECR-ADM-03`, `ECR-ADM-04`, audit D7).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminAlertsPage } from "../../../src/pages/admin-alerts-page.js";
import { AdminTrailStatusPage } from "../../../src/pages/admin-trail-status-page.js";

const S1 = "aaaaaaaa-0001-4000-8000-000000000001";
const S2 = "aaaaaaaa-0002-4000-8000-000000000002";
const SPOT = "bbbbbbbb-0001-4000-8000-000000000001";
const FORCAGE = {
  id: "cccccccc-0001-4000-8000-000000000001",
  sentierId: S2,
  etat: "ferme",
  poseLe: "2026-12-01T04:14:00.000Z",
  expireLe: "2026-12-03T14:00:00.000Z",
  retireLe: null,
  motif: "Éboulement signalé km 4",
  auteurId: null,
};
const ACTIVITES = {
  sentiers: [
    {
      id: S1,
      nom: "Cilaos - Piton Des Neiges",
      cotation: "Difficile",
      panelPilote: true,
      etatRecu: {
        etat: "ouvert",
        source: "onf-sentiers",
        majLe: "2026-12-01T02:00:00.000Z",
      },
      forcage: null,
    },
    {
      id: S2,
      nom: "Deux Bras - Cayenne",
      cotation: "Moyen",
      panelPilote: false,
      etatRecu: null,
      forcage: FORCAGE,
    },
  ],
  spots: [{ id: SPOT, nom: "Cap la Houssaye", commune: "Saint-Paul" }],
};

const alerte = (
  id: number,
  contenu: string,
  retireLe: string | null,
  expireLe: string | null = null,
) => ({
  id: `dddddddd-000${id}-4000-8000-000000000001`,
  debut: "2026-01-01T00:00:00.000Z",
  expireLe,
  retireLe,
  contenu,
  activiteIds: [S2],
});
const ALERTES = [
  alerte(1, "Radier instable", null),
  alerte(2, "Alerte retirée", "2026-02-01T00:00:00.000Z"),
  alerte(3, "Alerte échue", null, "2026-02-01T00:00:00.000Z"),
];

const envois: { url: string; methode: string; corps: unknown }[] = [];

beforeEach(() => {
  envois.length = 0;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    const methode = init?.method ?? "GET";
    if (typeof init?.body === "string") {
      envois.push({ url, methode, corps: JSON.parse(init.body) });
    }
    const corps =
      methode !== "GET"
        ? null
        : url.includes("/forcage")
          ? { forcages: [FORCAGE] }
          : url.includes("/api/admin/activites")
            ? ACTIVITES
            : { alertes: ALERTES };
    return Promise.resolve(
      new Response(JSON.stringify(corps ?? {}), {
        status: corps ? 200 : 503,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function monter(page: React.JSX.Element): void {
  render(<MemoryRouter>{page}</MemoryRouter>);
}

describe("état des sentiers", () => {
  it("liste les sentiers avec leur état, recherche et filtre les forcés", async () => {
    monter(<AdminTrailStatusPage />);

    const forces = await screen.findByRole("button", { name: /Deux Bras/ });
    expect(forces.textContent).toContain("Fermé");
    expect(forces.textContent).toContain("Forcé jusqu'au 03/12 18h00");
    expect(forces.textContent).toContain("Administrateur");
    expect(screen.queryByLabelText(/UUID/)).toBeNull();

    await userEvent.type(
      screen.getByLabelText("Rechercher un sentier"),
      "piton",
    );
    expect(screen.queryByRole("button", { name: /Deux Bras/ })).toBeNull();
    await userEvent.clear(screen.getByLabelText("Rechercher un sentier"));

    await userEvent.click(screen.getByRole("radio", { name: "Forcés" }));
    expect(screen.queryByRole("button", { name: /Cilaos/ })).toBeNull();
  });

  it("ouvre la fiche : rien de présélectionné, rappel des règles de sécurité, envoi d'une date lisible", async () => {
    monter(<AdminTrailStatusPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /Cilaos/ }),
    );

    for (const nom of ["Ouvert", "Fermé", "Jusqu'au", "Sans limite"]) {
      expect(
        screen.getByRole<HTMLInputElement>("radio", { name: nom }).checked,
      ).toBe(false);
    }
    expect(
      screen.getByText(/ne lève pas une désactivation par une règle/),
    ).toBeDefined();

    await userEvent.click(
      screen.getByRole("button", { name: "Forcer l'état" }),
    );
    expect(envois).toHaveLength(0);
    expect(screen.getByText("Choisissez le nouvel état.")).toBeDefined();
    expect(screen.getByText("Choisissez une durée.")).toBeDefined();

    await userEvent.click(screen.getByRole("radio", { name: "Fermé" }));
    await userEvent.click(screen.getByRole("radio", { name: "Jusqu'au" }));
    await userEvent.type(
      screen.getByLabelText("Fin du forçage"),
      "2027-01-05T18:00",
    );
    await userEvent.type(screen.getByLabelText("Motif obligatoire"), "Radier");
    await userEvent.click(
      screen.getByRole("button", { name: "Forcer l'état" }),
    );

    expect(envois[0]?.url).toContain(S1);
    expect(envois[0]?.corps).toEqual({
      etat: "ferme",
      expireLe: "2027-01-05T18:00:00+04:00",
      motif: "Radier",
    });
  });

  it("montre l'historique des forçages sans adresse électronique", async () => {
    monter(<AdminTrailStatusPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /Deux Bras/ }),
    );

    const historique = await screen.findByRole("list", {
      name: "Historique des forçages",
    });
    expect(historique.textContent).toContain("01/12 08h14 · Administrateur");
    expect(historique.textContent).toContain("Éboulement signalé km 4");
    expect(
      screen.getByRole("button", { name: "Lever le forçage" }),
    ).toBeDefined();
  });
});

describe("fiche sentier : alertes", () => {
  it("montre les seules alertes en cours rattachées au sentier", async () => {
    monter(<AdminTrailStatusPage />);
    await userEvent.click(
      await screen.findByRole("button", { name: /Deux Bras/ }),
    );

    const liste = await screen.findByRole("list", { name: "Alertes en cours" });
    expect(liste.textContent).toContain("Radier instable");
    expect(liste.textContent).not.toContain("retirée");
    expect(liste.textContent).not.toContain("échue");
  });
});

describe("alertes", () => {
  it("rattache une activité par son nom et n'impose aucune durée par défaut", async () => {
    monter(<AdminAlertsPage />);

    await userEvent.type(
      await screen.findByLabelText("Rattacher un sentier ou un spot"),
      "houssaye",
    );
    const choix = screen.getByRole("group", { name: "Activités trouvées" });
    await userEvent.click(
      within(choix).getByRole("checkbox", { name: /Cap la Houssaye/ }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Créer l'alerte" }),
    );
    expect(envois).toHaveLength(0);
    expect(screen.getByText("Choisissez une durée.")).toBeDefined();

    await userEvent.click(screen.getByRole("radio", { name: "Sans limite" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Créer l'alerte" }),
    );

    expect(envois[0]?.corps).toEqual({
      activiteIds: [SPOT],
      expireLe: null,
      contenu: "",
    });
  });
});
