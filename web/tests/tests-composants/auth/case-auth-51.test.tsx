/**
 * CASE-AUTH-51 — CGU en vigueur consultables depuis le compte
 * (SPEC-AUTH-01 AC-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Page compte `ProfilePage` (WEB-PG-014) → ouverture via `legal-documents`
 * (WEB-FT-040) ; version lue depuis `shared/` (SHD-CST-003), sans recopier
 * la valeur dans le test.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { VERSION_CGU_EN_VIGUEUR } from "@meteosport/shared/constants/role.constants.js";

import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

/** Données CASE-AUTH-51. */
const IDENTIFIANT = "julien@exemple.re";

/**
 * Conteneur des CGU ouvertes (WEB-FT-040), distinct de la politique.
 */
function conteneurCguOuvertes(): HTMLElement {
  const dialog =
    screen.queryByRole("dialog", {
      name: /conditions d'utilisation|\bcgu\b/i,
    }) ??
    screen.queryByRole("document", {
      name: /conditions d'utilisation|\bcgu\b/i,
    });
  if (dialog) {
    return dialog;
  }

  const region =
    screen.queryByRole("region", {
      name: /conditions d'utilisation|\bcgu\b/i,
    }) ??
    screen.queryByLabelText(/conditions d'utilisation|\bcgu\b/i) ??
    screen.queryByTestId("legal-documents-cgu");
  if (region) {
    return region;
  }

  throw new Error(
    "Conteneur des CGU ouvertes introuvable (WEB-FT-040 legal-documents)",
  );
}

describe("CASE-AUTH-51 — CGU en vigueur depuis le compte", () => {
  beforeEach(() => {
    // Étant donné — utilisateur connecté (WEB-STO-002)
    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });
  });

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
  });

  it("test_CASE_AUTH_51_cgu_en_vigueur_depuis_le_compte", async () => {
    const user = userEvent.setup();

    // Et — page du compte ouverte (WEB-PG-014)
    render(<ProfilePage />);

    // Accès CGU proposé sur la page du compte (au moins 1)
    const boutonOuvrir =
      screen.queryByRole("button", {
        name: /conditions d'utilisation|lire les cgu|consulter les cgu|ouvrir les cgu|\bcgu\b/i,
      }) ??
      screen.queryByRole("link", {
        name: /conditions d'utilisation|\bcgu\b/i,
      });
    expect(
      boutonOuvrir,
      "un accès aux CGU doit être proposé sur la page du compte",
    ).toBeTruthy();

    // Quand — ouverture des conditions d'utilisation depuis cette page
    await user.click(boutonOuvrir!);

    // Alors — le texte des CGU en vigueur s'affiche (pas la politique)
    const cgu = conteneurCguOuvertes();
    expect((cgu.textContent ?? "").trim().length).toBeGreaterThan(0);

    const titreOuEntete =
      within(cgu).queryByRole("heading", {
        name: /conditions d'utilisation|\bcgu\b/i,
      }) ??
      within(cgu).queryByText(/conditions d'utilisation|\bcgu\b/i);
    expect(titreOuEntete, "document affiché = CGU").toBeTruthy();

    expect(
      within(cgu).queryByRole("heading", {
        name: /politique de confidentialité/i,
      }),
    ).toBeNull();

    // Et — version affichée = version en vigueur de `shared/` (non recopiée)
    const versionShared = VERSION_CGU_EN_VIGUEUR;
    expect(
      typeof versionShared === "string" || typeof versionShared === "number",
      "VERSION_CGU_EN_VIGUEUR doit être définie dans shared (SHD-CST-003)",
    ).toBe(true);

    const motifVersion = new RegExp(
      String(versionShared).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
    );
    expect(
      within(cgu).getByText(motifVersion),
      "la version affichée doit être celle de shared/",
    ).toBeTruthy();
  });
});
