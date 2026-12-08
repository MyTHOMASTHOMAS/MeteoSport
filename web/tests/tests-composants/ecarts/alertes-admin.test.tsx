/**
 * Administration des alertes : filtres de la liste et modèles de saisie
 * (`ECR-ADM-04`, `SPEC-ADMIN-03` AC-4, `SPEC-ADMIN-04` AC-3).
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AdminAlertsPage } from "../../../src/pages/admin-alerts-page.js";

const SENTIER = "aaaaaaaa-0001-4000-8000-000000000001";
const SPOT = "bbbbbbbb-0001-4000-8000-000000000001";
const INVITATION = "Vérifiez la réglementation locale sur place.";

const alerte = (
  id: number,
  contenu: string,
  activite: string,
  fin: { retireLe?: string; expireLe?: string } = {},
) => ({
  id: `dddddddd-000${id}-4000-8000-000000000001`,
  debut: "2026-01-01T00:00:00.000Z",
  expireLe: fin.expireLe ?? null,
  retireLe: fin.retireLe ?? null,
  contenu,
  activiteIds: [activite],
});

const envois: unknown[] = [];

beforeEach(() => {
  envois.length = 0;
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    if (typeof init?.body === "string") {
      envois.push(JSON.parse(init.body));
    }
    const corps = url.includes("/api/admin/activites")
      ? {
          sentiers: [
            {
              id: SENTIER,
              nom: "Deux Bras",
              cotation: "Moyen",
              panelPilote: false,
              etatRecu: null,
              forcage: null,
            },
          ],
          spots: [{ id: SPOT, nom: "Cap la Houssaye", commune: "Saint-Paul" }],
        }
      : {
          alertes: [
            alerte(1, "Radier instable", SENTIER),
            alerte(2, "Houle forte", SPOT),
            alerte(3, "Ancienne retirée", SPOT, {
              retireLe: "2026-02-01T00:00:00.000Z",
            }),
            alerte(4, "Ancienne échue", SENTIER, {
              expireLe: "2026-02-01T00:00:00.000Z",
            }),
          ],
        };
    return Promise.resolve(
      new Response(JSON.stringify(corps), {
        status: init?.method && init.method !== "GET" ? 503 : 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
  });
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function monter(): void {
  render(
    <MemoryRouter>
      <AdminAlertsPage />
    </MemoryRouter>,
  );
}

describe("alertes d'administration", () => {
  it("filtre la liste par état et par type d'activité", async () => {
    monter();
    const liste = await screen.findByTestId("admin-alert-list");

    expect(liste).toHaveTextContent("Radier instable");
    expect(liste).not.toHaveTextContent("Ancienne");

    await userEvent.click(screen.getByRole("radio", { name: "Spots" }));
    expect(screen.getByTestId("admin-alert-list")).toHaveTextContent(
      "Houle forte",
    );
    expect(screen.getByTestId("admin-alert-list")).not.toHaveTextContent(
      "Radier instable",
    );

    await userEvent.click(screen.getByRole("radio", { name: "Toutes" }));
    await userEvent.click(
      screen.getByRole("radio", { name: "Expirées ou retirées" }),
    );
    const finies = screen.getByTestId("admin-alert-list");
    expect(finies).toHaveTextContent("Ancienne retirée");
    expect(finies).toHaveTextContent("Ancienne échue");
    expect(finies).toHaveTextContent("Échue");
    expect(finies).not.toHaveTextContent("Houle forte");
  });

  it("impose l'invitation réglementaire avec le modèle requin", async () => {
    monter();
    await userEvent.click(
      await screen.findByRole("radio", { name: "Risque requin" }),
    );

    const message = screen.getByLabelText<HTMLInputElement>(
      "Message de l'alerte",
    );
    expect(message.value).toBe("Risque requin");
    expect(screen.getByText(new RegExp(INVITATION))).toBeInTheDocument();

    await userEvent.type(
      screen.getByLabelText("Rattacher un sentier ou un spot"),
      "houssaye",
    );
    await userEvent.click(
      screen.getByRole("checkbox", { name: /Cap la Houssaye/ }),
    );
    await userEvent.click(screen.getByRole("radio", { name: "Sans limite" }));
    await userEvent.click(
      screen.getByRole("button", { name: "Créer l'alerte" }),
    );

    expect(envois[0]).toMatchObject({
      contenu: `Risque requin. ${INVITATION}`,
    });
  });
});
