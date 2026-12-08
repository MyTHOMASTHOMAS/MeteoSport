/**
 * Charte : icônes des onglets et logo de l'en-tête. Les icônes sont
 * décoratives, les noms accessibles ne changent pas.
 */
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";

import { MainNavigation } from "../../../src/components/features/app-shell/main-navigation.js";
import { MainLayout } from "../../../src/layouts/main-layout.js";
import { PublicLayout } from "../../../src/layouts/public-layout.js";

afterEach(cleanup);

describe("charte", () => {
  it("illustre chaque onglet sans changer son nom accessible", () => {
    render(
      <MemoryRouter>
        <MainNavigation />
      </MemoryRouter>,
    );

    for (const nom of ["Aujourd'hui", "Trail", "Pêche", "Compte et profil"]) {
      const onglet = screen.getByRole("link", { name: nom });
      expect(onglet.querySelector("svg[aria-hidden='true']")).not.toBeNull();
    }
  });

  it("affiche le logo à côté du nom de l'application", () => {
    render(
      <MemoryRouter>
        <PublicLayout />
      </MemoryRouter>,
    );

    const marque = screen.getByRole("link", { name: "MeteoSport" });
    expect(marque.querySelector("svg[aria-hidden='true']")).not.toBeNull();
  });

  it("garde la barre d'onglets sous le pied de page", () => {
    render(
      <MemoryRouter>
        <MainLayout>contenu</MainLayout>
      </MemoryRouter>,
    );

    const barre = screen.getByRole("navigation", {
      name: "Navigation principale",
    });
    const pied = screen.getByRole("contentinfo");
    expect(
      pied.compareDocumentPosition(barre) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });
});
