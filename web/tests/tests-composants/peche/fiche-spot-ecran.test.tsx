/**
 * Fiche d'un spot de pêche (`ECR-PECHE-03`) : alertes en tête, position sur une
 * mini-carte, distance et conditions du créneau venu de la recommandation.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { schemaRecommandationPeche } from "@meteosport/shared/schemas/fishing.schema.js";
import { afterEach, describe, expect, it, vi } from "vitest";

import { SpotPage } from "../../../src/pages/spot-page.js";
import { fishingSearchStore } from "../../../src/stores/fishing-search.store.js";
import { creerPageSpot } from "../../helpers/meteo.fixture.js";

const ID = "spot-temoin";
const page = creerPageSpot({
  id: ID,
  nom: "Cap la Houssaye",
  alertes: ["Réserve naturelle marine"],
}) as Record<string, unknown>;

function venirDeLaRecommandation(): void {
  fishingSearchStore.definirDemande({
    depart: { latitude: -21.01, longitude: 55.27, libelle: "Saint-Paul" },
    dureeMinutes: 60,
    heureDebut: null,
  });
  fishingSearchStore.definirRecommandation(
    schemaRecommandationPeche.parse({
      jour: "2027-01-15",
      creneau: {
        debutIso: "2027-01-15T10:15:00+04:00",
        finIso: "2027-01-15T11:15:00+04:00",
      },
      spots: [
        {
          id: ID,
          nom: "Cap la Houssaye",
          position: { lat: -21.0, lon: 55.27 },
          commune: null,
          alertes: [],
          invitationReglementationLocale: null,
          distanceKm: 12.34,
          rang: 1,
          score: null,
          verdict: "favorable",
          criteres: [
            {
              critere: "vent",
              statut: "evalue",
              favorable: true,
              valeur: "8 km/h",
              estimation: false,
              explication: "Vent faible sur le créneau.",
              dateDonnee: {
                date: "2027-01-15T06:00:00+04:00",
                nature: "producteur",
              },
            },
          ],
          alertePrioritaire: null,
        },
      ],
      criteresRetires: [],
      vigilances: (page.previsions as { vigilances: unknown }).vigilances,
      indisponibilites: [],
      message: null,
    }),
  );
}

async function afficher(): Promise<void> {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response(JSON.stringify(page), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    ),
  );
  render(<SpotPage spotId={ID} />);
  await screen.findByRole("heading", { name: "Cap la Houssaye" });
}

const precede = (a: Node, b: Node): boolean =>
  Boolean(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  fishingSearchStore.reinitialiser();
});

describe("fiche d'un spot", () => {
  it("met les alertes en tête, datées en clair", async () => {
    await afficher();

    const alerte = screen.getByText("Réserve naturelle marine");
    expect(
      precede(alerte, screen.getByText("Réglementation du littoral")),
    ).toBe(true);
    expect(
      screen.getByText(/Début : 15\/01 06h00 · Sans limite/),
    ).toBeInTheDocument();
  });

  it("montre la position sur une carte, sans coordonnées brutes", async () => {
    await afficher();

    expect(screen.getByTitle("Cap la Houssaye")).toBeInTheDocument();
    expect(screen.queryByText(/55\.27/)).toBeNull();
    expect(screen.queryByText("Conditions pour votre créneau")).toBeNull();
  });

  it("reprend la distance et les conditions du créneau recommandé", async () => {
    venirDeLaRecommandation();
    await afficher();

    expect(screen.getByText("12,3 km de Saint-Paul")).toBeInTheDocument();
    expect(
      screen.getByText("Conditions pour votre créneau"),
    ).toBeInTheDocument();
    expect(screen.getByText("10h15–11h15")).toBeInTheDocument();
    expect(screen.getByText("8 km/h")).toBeInTheDocument();
  });
});
