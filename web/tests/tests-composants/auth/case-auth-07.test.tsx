/**
 * CASE-AUTH-07 — Avertissement et clause de non-responsabilité dans les CGU
 * (SPEC-AUTH-01 AC-7, REQ-020, R-14).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Les CGU sont ouvertes depuis l'inscription ; le test ne lit pas
 * directement `legal.constants.ts` (WEB-CST-004).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";

/** Textes recherchés (Données CASE / AC-7). */
const TEXTE_AIDE_INDICATIVE = "aide à la décision indicative";
const TEXTE_BULLETINS_OFFICIELS = "ne remplace pas les bulletins officiels";
const TERME_RESPONSAB = "responsab";
const TERME_ACCIDENT = "accident";

/**
 * Repère le conteneur des CGU ouvertes (dialog / panneau legal-documents),
 * distinct de l'encadré de l'étape d'inscription.
 */
function conteneurCguOuvertes(): HTMLElement {
  const dialog =
    screen.queryByRole("dialog", {
      name: /conditions|cgu|utilisation/i,
    }) ??
    screen.queryByRole("document", {
      name: /conditions|cgu|utilisation/i,
    });
  if (dialog) {
    return dialog;
  }

  const region =
    screen.queryByRole("region", {
      name: /conditions|cgu|utilisation/i,
    }) ??
    screen.queryByLabelText(/conditions d'utilisation|cgu/i) ??
    screen.queryByTestId("legal-documents-cgu");
  if (region) {
    return region;
  }

  throw new Error(
    "Conteneur des CGU ouvertes introuvable (WEB-FT-040 legal-documents)",
  );
}

/**
 * Découpe le texte en clauses approximatives (paragraphes / phrases).
 */
function clausesDuTexte(texte: string): string[] {
  return texte
    .split(/\n+|(?<=\.)\s+/)
    .map((partie) => partie.trim())
    .filter((partie) => partie.length > 0);
}

describe("CASE-AUTH-07 — CGU avertissement et non-responsabilité", () => {
  afterEach(() => {
    cleanup();
  });

  it("test_CASE_AUTH_07_cgu_avertissement_et_non_responsabilite", async () => {
    const user = userEvent.setup();

    // Étant donné — visiteur à l'étape des CGU de l'inscription (WEB-FT-002)
    render(<RegistrationForm etapeInitiale="cgu" />);

    // Quand — ouverture des conditions d'utilisation depuis cette étape
    // (via legal-documents, sans lire WEB-CST-004 directement)
    const boutonOuvrir =
      screen.queryByRole("button", {
        name: /conditions d'utilisation|lire les cgu|consulter les cgu|ouvrir les cgu/i,
      }) ??
      screen.queryByRole("link", {
        name: /conditions d'utilisation|cgu/i,
      });
    expect(boutonOuvrir).toBeTruthy();
    await user.click(boutonOuvrir!);

    const cgu = conteneurCguOuvertes();

    // Chercher dans les CGU ouvertes, pas dans l'encadré de l'étape
    const etapeInscription =
      screen.queryByTestId("registration-step-cgu") ??
      screen.queryByRole("group", { name: /cgu|conditions/i });
    if (etapeInscription && etapeInscription !== cgu) {
      expect(etapeInscription.contains(cgu)).toBe(false);
    }

    // Alors — les deux éléments de l'avertissement (vérifiés séparément)
    expect(
      within(cgu).getByText(new RegExp(TEXTE_AIDE_INDICATIVE, "i")),
    ).toBeTruthy();
    expect(
      within(cgu).getByText(new RegExp(TEXTE_BULLETINS_OFFICIELS, "i")),
    ).toBeTruthy();

    // Et — une même clause contient « responsab » et « accident » (sans casse)
    const clauses = clausesDuTexte(cgu.textContent ?? "");
    const clauseNonResponsabilite = clauses.find((clause) => {
      const normalise = clause.toLocaleLowerCase("fr-FR");
      return (
        normalise.includes(TERME_RESPONSAB) &&
        normalise.includes(TERME_ACCIDENT)
      );
    });
    expect(
      clauseNonResponsabilite,
      "au moins une clause doit contenir « responsab » et « accident »",
    ).toBeTruthy();
  });
});
