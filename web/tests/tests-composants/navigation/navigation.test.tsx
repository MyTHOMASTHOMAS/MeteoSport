/**
 * Navigation principale : « Aujourd'hui » est le comparateur et la barre a
 * quatre onglets (`ECR-TRANS-01`, `ECR-CPT-05`, sommaire des maquettes).
 */
import { cleanup, render, screen } from "@testing-library/react";
import { isValidElement } from "react";
import { MemoryRouter, type RouteObject } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { construireRoutesApplication } from "../../../src/app/router.js";
import { MainNavigation } from "../../../src/components/features/app-shell/main-navigation.js";
import { ComparatorResult } from "../../../src/components/features/comp/comparator-result.js";
import { ComparatorPage } from "../../../src/pages/comparator-page.js";
import { HomePage } from "../../../src/pages/home-page.js";

afterEach(cleanup);

function elementDeRoute(
  routes: readonly RouteObject[],
  chemin: string,
): React.ReactNode {
  for (const route of routes) {
    if (route.path === chemin) return route.element;
    const trouve = elementDeRoute(route.children ?? [], chemin);
    if (trouve !== undefined) return trouve;
  }
  return undefined;
}

function evaluation(activite: "trail" | "peche") {
  return {
    activite,
    evaluable: true,
    score: 60,
    verdict: "favorable",
    incomplet: false,
    meilleurCandidat: null,
    justification: [],
    criteresRetires: [],
  };
}

function monterResultat(
  activiteRecommandee: "trail" | "peche" | null,
): void {
  render(
    <MemoryRouter>
      <ComparatorResult
        resultat={
          {
            trail: evaluation("trail"),
            peche: evaluation("peche"),
            activiteRecommandee,
            aucuneSortieRecommandee: activiteRecommandee === null,
            departageParFavoris: false,
            message: null,
            alertePrioritaire: null,
            indisponibilites: [],
          } as never
        }
      />
    </MemoryRouter>,
  );
}

describe("navigation principale", () => {
  it("propose quatre onglets", () => {
    render(
      <MemoryRouter>
        <MainNavigation />
      </MemoryRouter>,
    );

    const liens = screen.getAllByRole("link");
    expect(liens.map((l) => l.textContent)).toEqual([
      "Aujourd'hui",
      "Trail",
      "Pêche",
      "Compte",
    ]);
    expect(liens[3]?.getAttribute("href")).toBe("/profil");
    expect(liens[3]?.getAttribute("aria-label")).toBe("Compte et profil");
  });

  it("affiche le comparateur à l'accueil et y renvoie l'ancien chemin", () => {
    const routes = construireRoutesApplication();
    const accueil = elementDeRoute(routes, "/");
    const ancien = elementDeRoute(routes, "/comparateur");

    expect(isValidElement(accueil) && accueil.type).toBe(HomePage);
    expect(isValidElement(ancien) && ancien.type).toBe(ComparatorPage);
  });
});

describe("écran « Aujourd'hui »", () => {
  it("est le comparateur", () => {
    render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );

    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Que voulez-vous faire aujourd'hui ?",
      }),
    ).toBeDefined();
    expect(
      screen.getByRole("button", { name: "Comparer les activités" }),
    ).toBeDefined();
  });
});

describe("sorties du comparateur (ECR-TRANS-01)", () => {
  it("mène d'abord à l'activité recommandée", () => {
    monterResultat("peche");

    expect(
      screen.getByRole("link", { name: "Voir les spots" }).getAttribute("href"),
    ).toBe("/peche");
    expect(
      screen
        .getByRole("link", { name: "Préparer une sortie trail quand même" })
        .getAttribute("href"),
    ).toBe("/trail/recherche");
  });

  it("ne pousse à aucune sortie quand aucune n'est recommandée", () => {
    monterResultat(null);

    expect(screen.queryAllByRole("link")).toHaveLength(0);
  });
});
