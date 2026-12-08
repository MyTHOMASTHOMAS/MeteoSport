/**
 * Écran « Tracé validé » de l'export GPX (`ECR-TRAIL-05`).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GpxExportPanel } from "../../../src/components/features/gpx/gpx-export-panel.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

beforeEach(() => {
  trailSearchStore.reinitialiser?.();
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response(
        JSON.stringify({
          issue: "valide",
          traceValide: {
            type: "trajet_choisi",
            typeSortie: "aller_retour",
            nomParcours: "La Possession → Mafate",
            sentierIds: ["S2"],
            valideLe: "2027-01-15T03:20:00.000Z",
          },
          avertissements: [],
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    ),
  );
});

afterEach(() => {
  cleanup();
  trailSearchStore.reinitialiser?.();
  vi.unstubAllGlobals();
});

async function valider(): Promise<HTMLElement> {
  render(<GpxExportPanel typeTrajet="trajet_choisi" />);
  await userEvent.click(
    screen.getByRole("button", { name: "Valider le tracé" }),
  );
  return screen.findByRole("dialog", { name: "Tracé validé" });
}

describe("tracé validé", () => {
  it("récapitule le tracé, le contenu du fichier et le rappel sans réseau", async () => {
    const ecran = await valider();

    expect(ecran).toHaveTextContent("Trajet choisi");
    expect(ecran).toHaveTextContent("La Possession → Mafate · aller-retour");
    expect(ecran).toHaveTextContent("Préparé le 15/01 à 07h20");
    expect(ecran).toHaveTextContent("le tracé aller puis retour");
    expect(ecran).toHaveTextContent("ni vos données personnelles");
    expect(ecran).toHaveTextContent("votre montre suit ce fichier");
    expect(
      within(ecran).getByText("Comment importer sur ma montre ?"),
    ).toBeInTheDocument();
    // Un seul bouton de téléchargement à l'écran.
    expect(
      screen.getAllByRole("button", { name: "Télécharger le fichier .gpx" }),
    ).toHaveLength(1);
  });

  it("ouvre l'aide d'import sur sa propre page, puis revient", async () => {
    const ecran = await valider();

    await userEvent.click(
      within(ecran).getByRole("button", {
        name: "Comment importer sur ma montre ?",
      }),
    );
    await userEvent.click(
      within(
        screen.getByRole("dialog", { name: "Importer sur ma montre" }),
      ).getByRole("button", { name: "Retour au tracé validé" }),
    );

    expect(
      screen.getByRole("dialog", { name: "Tracé validé" }),
    ).toBeInTheDocument();
  });

  it("revient à l'itinéraire en gardant la validation", async () => {
    const ecran = await valider();

    await userEvent.click(
      within(ecran).getByRole("button", { name: "Retour à l'itinéraire" }),
    );

    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Télécharger le fichier .gpx" }),
    ).toBeInTheDocument();
    await userEvent.click(
      screen.getByRole("button", { name: "Voir le contenu du fichier" }),
    );
    expect(
      screen.getByRole("dialog", { name: "Tracé validé" }),
    ).toBeInTheDocument();
  });
});
