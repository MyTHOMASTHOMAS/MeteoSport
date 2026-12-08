/**
 * Conformité de l'écran « Détail d'un itinéraire » (`ECR-TRAIL-03`, audit
 * lot 4) : ordre des blocs, onglets, validation et retour aux critères.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailSearchForm } from "../../../src/components/features/trail/trail-search-form.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";
import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";

const CRITERES = Object.freeze({
  depart: { nom: "La Possession" },
  arrivee: { nom: "Mafate" },
  typeSortie: "aller_retour",
  deniveleAccepte: 800,
  difficulteMaximale: null,
});

const choisi = creerTrajet({
  sentiers: [{ id: "S2", nom: "Sentier du radier" }],
  heureDepart: "2027-01-15T03:12:00.000Z",
  typeSortie: "aller_retour",
});
const conseille = creerTrajet({
  type: "trajet_conseille",
  sentiers: [{ id: "S4", nom: "Roche Écrite" }],
});

const appels: { url: string; corps: string }[] = [];

function afficher(avecConseille: boolean): void {
  const corps = creerReponseItineraire({
    trajetChoisi: choisi,
    trajetConseille: avecConseille ? conseille : null,
  });
  render(<TrailResultPage resultat={corps} />);
}

/** Vrai si `a` précède `b` dans la page. */
function precede(a: Element, b: Element): boolean {
  return Boolean(
    a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING,
  );
}

beforeEach(() => {
  appels.length = 0;
  trailSearchStore.reinitialiser?.();
  vi.stubGlobal("fetch", (url: string, init?: RequestInit) => {
    appels.push({
      url,
      corps: typeof init?.body === "string" ? init.body : "",
    });
    return Promise.resolve(new Response("{}", { status: 503 }));
  });
});

afterEach(() => {
  cleanup();
  trailSearchStore.reinitialiser?.();
  vi.unstubAllGlobals();
});

describe("Détail d'un itinéraire (ECR-TRAIL-03)", () => {
  it("titre la page avec le départ et l'arrivée et permet de modifier", () => {
    trailSearchStore.definirCriteres(CRITERES);

    afficher(false);

    expect(
      screen.getByRole("heading", { level: 1 }),
    ).toHaveTextContent("La Possession → Mafate");
    expect(screen.getByText("départ 07h12 · aller-retour")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Modifier" })).toBeInTheDocument();
  });

  it("place le verdict avant le résumé et la validation en dernier", () => {
    afficher(false);

    const verdict = screen.getByTestId("verdict-card");
    const resume = screen.getByTestId("difficulte-parcours");
    const validation = screen.getByTestId("gpx-export-panel");
    expect(precede(verdict, resume)).toBe(true);
    expect(precede(screen.getByText("Pourquoi ?"), resume)).toBe(true);
    expect(precede(resume, validation)).toBe(true);
    expect(
      precede(screen.getByTestId("trajet-choisi"), validation),
    ).toBe(true);
  });

  it("range les passages sous le nom de leur sentier", () => {
    afficher(false);

    const sentier = screen.getByTestId("etat-sentier-S2");
    expect(sentier).toHaveTextContent("Sentier du radier");
    expect(sentier).toHaveTextContent("aller à 07h12 · 1 km");
  });

  it("n'affiche pas d'onglets sans trajet conseillé", () => {
    afficher(false);

    expect(screen.queryByRole("tablist")).toBeNull();
  });

  it("présente le trajet conseillé dans un second onglet et le valide", async () => {
    const user = userEvent.setup();
    afficher(true);
    expect(
      screen.getByRole("tab", { name: "Trajet choisi" }),
    ).toHaveAttribute("aria-selected", "true");

    await user.click(screen.getByRole("tab", { name: "Trajet conseillé" }));

    const detail = screen.getByTestId("detail-trajet-conseille");
    expect(within(detail).getByTestId("verdict-card")).toBeInTheDocument();
    expect(screen.queryByTestId("trajet-choisi")).toBeNull();
    await user.click(
      screen.getByRole("button", { name: "Valider le tracé" }),
    );
    expect(appels.at(-1)?.corps).toContain('"type":"trajet_conseille"');
  });

  it("ouvre l'onglet conseillé depuis son résumé et en revient", async () => {
    const user = userEvent.setup();
    afficher(true);

    await user.click(
      screen.getByRole("button", {
        name: "Voir le détail du trajet conseillé",
      }),
    );
    await user.click(
      screen.getByRole("button", { name: "Retour au trajet choisi" }),
    );

    expect(screen.getByTestId("trajet-choisi")).toBeInTheDocument();
  });

  it("retrouve les critères saisis au retour sur la recherche", () => {
    trailSearchStore.definirCriteres(CRITERES);

    render(<TrailSearchForm />);

    expect(screen.getByDisplayValue("La Possession")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Mafate")).toBeInTheDocument();
    expect(screen.getByDisplayValue("800")).toBeInTheDocument();
  });
});
