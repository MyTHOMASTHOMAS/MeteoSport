/**
 * CASE-AUTH-49 — CGU consultables à l'inscription sans perte de saisie
 * (SPEC-AUTH-01 AC-9, REQ-020).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Ouverture via `legal-documents` (WEB-FT-040) depuis `RegistrationForm`
 * (WEB-FT-002) ; bouton « Revenir à l'inscription » ; sans session.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";

/** Données CASE-AUTH-49. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";

/**
 * Conteneur des CGU ouvertes (WEB-FT-040), distinct de l'étape d'inscription.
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
 * Champ identifiant / e-mail du formulaire d'inscription.
 */
function champIdentifiant(): HTMLElement {
  const champ =
    screen.queryByLabelText(/identifiant|e-?mail|adresse/i) ??
    screen.queryByRole("textbox", { name: /identifiant|e-?mail|adresse/i });
  expect(champ, "champ identifiant attendu").toBeTruthy();
  return champ!;
}

/**
 * Champ mot de passe.
 */
function champMotDePasse(): HTMLElement {
  const champ =
    screen.queryByLabelText(/^mot de passe$/i) ??
    screen.queryByPlaceholderText(/mot de passe/i);
  expect(champ, "champ mot de passe attendu").toBeTruthy();
  return champ!;
}

/**
 * Case attestation « 15 ans ou plus ».
 */
function caseAttestation(): HTMLElement {
  const caseCoche =
    screen.queryByRole("checkbox", {
      name: /15\s*ans|atteste/i,
    }) ?? screen.queryByLabelText(/15\s*ans|atteste/i);
  expect(caseCoche, "case attestation attendue").toBeTruthy();
  return caseCoche!;
}

/**
 * Case d'acceptation des CGU (distincte de la lecture).
 */
function caseAcceptationCgu(): HTMLElement {
  const caseCoche =
    screen.queryByRole("checkbox", {
      name: /accepte.*(cgu|conditions)|conditions d'utilisation/i,
    }) ??
    screen.queryByLabelText(/accepte.*(cgu|conditions)|j'accepte/i);
  expect(caseCoche, "case acceptation CGU attendue").toBeTruthy();
  return caseCoche!;
}

describe("CASE-AUTH-49 — lecture CGU sans perte de saisie", () => {
  afterEach(() => {
    cleanup();
  });

  it("test_CASE_AUTH_49_lecture_cgu_sans_perte_de_saisie", async () => {
    const user = userEvent.setup();

    // Étant donné — visiteur sans session à l'inscription
    // (étape 1 : identifiants, puis étape CGU = 2 / 4, ECR-CPT-01)
    render(<RegistrationForm />);

    // Remplir identifiant et mot de passe (revue : avant d'ouvrir les CGU)
    await user.type(champIdentifiant(), IDENTIFIANT);
    await user.type(champMotDePasse(), MOT_DE_PASSE);

    // Passer à l'étape des CGU si un bouton « suivant » est proposé
    const boutonSuivant = screen.queryByRole("button", {
      name: /suivant|continuer|étape suivante/i,
    });
    if (boutonSuivant) {
      await user.click(boutonSuivant);
    }

    // Et — attestation cochée, acceptation CGU non cochée
    const attestation = caseAttestation();
    if (!(attestation as HTMLInputElement).checked) {
      await user.click(attestation);
    }
    expect(attestation).toBeChecked();

    const acceptation = caseAcceptationCgu();
    expect(acceptation).not.toBeChecked();

    // Quand — ouverture des conditions d'utilisation (WEB-FT-040)
    const boutonOuvrir =
      screen.queryByRole("button", {
        name: /conditions d'utilisation|lire les cgu|consulter les cgu|ouvrir les cgu/i,
      }) ??
      screen.queryByRole("link", {
        name: /conditions d'utilisation|cgu/i,
      });
    expect(boutonOuvrir).toBeTruthy();
    await user.click(boutonOuvrir!);

    // Alors — le texte des CGU s'affiche sans demander de connexion
    const cgu = conteneurCguOuvertes();
    expect((cgu.textContent ?? "").trim().length).toBeGreaterThan(0);
    expect(
      screen.queryByRole("form", { name: /connexion/i }) ??
        screen.queryByLabelText(/mot de passe.*connexion|se connecter/i) ??
        screen.queryByRole("button", { name: /^se connecter$/i }),
    ).toBeNull();

    // Quand — retour via le bouton proposé (sans recréer le formulaire)
    const boutonRetour =
      screen.queryByRole("button", {
        name: /revenir à l'inscription|retour.*inscription/i,
      }) ??
      within(cgu).queryByRole("button", {
        name: /revenir|retour/i,
      });
    expect(
      boutonRetour,
      "bouton « Revenir à l'inscription » (WEB-FT-040)",
    ).toBeTruthy();
    await user.click(boutonRetour!);

    // Alors — étape des CGU retrouvée
    const etapeCgu =
      screen.queryByTestId("registration-step-cgu") ??
      screen.queryByRole("group", { name: /cgu|conditions/i }) ??
      screen.getByText(/conditions d'utilisation|cgu/i);
    expect(etapeCgu).toBeTruthy();

    // Et — attestation toujours cochée ; acceptation toujours non cochée
    expect(caseAttestation()).toBeChecked();
    expect(caseAcceptationCgu()).not.toBeChecked();

    // Et — identifiant et mot de passe conservés (revue : revenir à la 1ʳᵉ étape)
    // Ne pas confondre avec « Revenir à l'inscription » (WEB-FT-040).
    const boutonPrecedent =
      screen.queryByRole("button", {
        name: /précédent|étape précédente|étape 1|identifiants/i,
      }) ??
      screen.queryByRole("link", {
        name: /précédent|étape précédente|étape 1|identifiants/i,
      }) ??
      screen.queryByRole("button", { name: /^←/ });
    expect(
      boutonPrecedent,
      "contrôle de retour à la 1ʳᵉ étape (identifiants) attendu",
    ).toBeTruthy();
    await user.click(boutonPrecedent!);

    expect(champIdentifiant()).toHaveValue(IDENTIFIANT);
    expect(champMotDePasse()).toHaveValue(MOT_DE_PASSE);
  });
});
