/**
 * Écrans de confirmation et d'annulation de l'export GPX (`ECR-TRAIL-05` A et C,
 * `SPEC-GPX-01` AC-3 et AC-6, `SPEC-GPX-02` AC-8).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { GpxExportPanel } from "../../../src/components/features/gpx/gpx-export-panel.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const VALIDE = {
  issue: "valide",
  traceValide: {
    type: "trajet_choisi",
    typeSortie: "aller_retour",
    nomParcours: "La Possession → Mafate",
    sentierIds: ["S2"],
    valideLe: "2027-01-15T03:20:00.000Z",
  },
  avertissements: [],
};
const CONFIRMATION = {
  issue: "confirmation_requise",
  rappel: {
    verdict: "a_risque",
    sentiersDesactives: [{ id: "S2", nom: "Sentier S2", etat: "desactive" }],
    sentiersEtatInconnu: [],
    alertes: [],
    alertePrioritaire: null,
    message: "Ce tracé demande votre confirmation.",
  },
};
const REFUS = {
  issue: "refuse",
  message: "Un sentier du tracé est devenu fermé ; la validation est annulée.",
  trajetConseilleRecalcule: null,
};

const demandes: string[] = [];

function repondre(validation: unknown, telechargements: unknown[] = []): void {
  vi.stubGlobal("fetch", (cible: unknown) => {
    const url = String(cible);
    demandes.push(url);
    const estTelechargement = url.includes("/telechargement");
    const corps = estTelechargement ? telechargements.shift() : validation;
    if (corps === undefined) {
      return Promise.resolve(
        new Response("<gpx/>", {
          status: 200,
          headers: { "content-type": "application/gpx+xml" },
        }),
      );
    }
    return Promise.resolve(
      new Response(JSON.stringify(corps), {
        status: estTelechargement ? 409 : 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });
}

beforeEach(() => {
  demandes.length = 0;
  trailSearchStore.reinitialiser?.();
  URL.createObjectURL = () => "blob:trace";
  URL.revokeObjectURL = () => undefined;
});

afterEach(() => {
  cleanup();
  trailSearchStore.reinitialiser?.();
  vi.unstubAllGlobals();
});

async function demanderValidation(): Promise<void> {
  render(<GpxExportPanel typeTrajet="trajet_choisi" />);
  await userEvent.click(
    screen.getByRole("button", { name: "Valider le tracé" }),
  );
}

async function telecharger(): Promise<void> {
  const ecran = await screen.findByRole("dialog", { name: "Tracé validé" });
  await userEvent.click(
    within(ecran).getByRole("button", { name: "Télécharger le fichier .gpx" }),
  );
}

describe("décisions de l'export GPX", () => {
  it("demande la confirmation sur un écran dédié", async () => {
    repondre(CONFIRMATION);
    await demanderValidation();
    const ecran = await screen.findByRole("dialog", {
      name: "Valider ce tracé ?",
    });

    expect(ecran).toHaveTextContent("Verdict : À risque");
    expect(ecran).toHaveTextContent("Sentier S2");
    expect(ecran).toHaveTextContent("Vous partez sous votre responsabilité.");

    await userEvent.click(
      within(ecran).getByRole("button", { name: "Annuler" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.getByRole("button", { name: "Valider le tracé" }),
    ).toBeInTheDocument();
  });

  it("annonce l'annulation sur un écran dédié, sans fichier", async () => {
    repondre(REFUS);
    await demanderValidation();
    const ecran = await screen.findByRole("dialog", {
      name: "La validation a été annulée",
    });

    expect(ecran).toHaveTextContent(REFUS.message);
    expect(ecran).toHaveTextContent("Aucun fichier n'a été produit.");

    await userEvent.click(
      within(ecran).getByRole("button", { name: "Revoir l'itinéraire" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("affiche l'annulation survenue au téléchargement", async () => {
    repondre(VALIDE, [REFUS]);
    await demanderValidation();
    await telecharger();

    expect(
      await screen.findByRole("dialog", {
        name: "La validation a été annulée",
      }),
    ).toHaveTextContent("Aucun fichier n'a été produit.");
    expect(
      screen.queryByRole("button", { name: "Télécharger le fichier .gpx" }),
    ).toBeNull();
  });

  it("télécharge après une confirmation demandée au téléchargement", async () => {
    repondre(VALIDE, [CONFIRMATION]);
    await demanderValidation();
    await telecharger();
    const ecran = await screen.findByRole("dialog", {
      name: "Valider ce tracé ?",
    });

    await userEvent.click(
      within(ecran).getByRole("button", { name: "Confirmer et valider" }),
    );

    await screen.findByRole("dialog", { name: "Tracé validé" });
    expect(demandes.at(-1)).toContain("/telechargement?confirmation=true");
  });
});
