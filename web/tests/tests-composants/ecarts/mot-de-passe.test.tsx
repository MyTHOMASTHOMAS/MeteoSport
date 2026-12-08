/**
 * Mot de passe oublié (`ECR-CPT-03`, `SPEC-AUTH-03` AC-2 à AC-4).
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PasswordResetPage } from "../../../src/pages/password-reset-page.js";
import { PasswordResetRequestPage } from "../../../src/pages/password-reset-request-page.js";

const REPONSE =
  "Si un compte correspond à cette adresse, un lien vient d'être envoyé. Il est valable 30 minutes.";
const REFUS_LIEN =
  "Lien de réinitialisation invalide ou expiré : refaites une demande.";

function repondre(statut: number, message: string): void {
  vi.stubGlobal("fetch", () =>
    Promise.resolve(
      new Response(JSON.stringify({ message }), {
        status: statut,
        headers: { "content-type": "application/json" },
      }),
    ),
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function enregistrer(): Promise<void> {
  render(
    <MemoryRouter initialEntries={["/reinitialisation?jeton=abc"]}>
      <PasswordResetPage />
    </MemoryRouter>,
  );
  await userEvent.type(
    screen.getByLabelText("Nouveau mot de passe"),
    "Sentier-2026",
  );
  await userEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));
}

describe("mot de passe oublié", () => {
  it("remplace le formulaire par la réponse après l'envoi", async () => {
    repondre(200, REPONSE);
    render(
      <MemoryRouter>
        <PasswordResetRequestPage />
      </MemoryRouter>,
    );
    await userEvent.type(
      screen.getByRole("textbox", { name: /Identifiant/ }),
      "julien@exemple.re",
    );
    await userEvent.click(screen.getByRole("button", { name: /Envoyer/ }));

    expect(await screen.findByText(REPONSE)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /Envoyer/ })).toBeNull();
    expect(
      screen.getByRole("link", { name: "Retour à la connexion" }),
    ).toBeInTheDocument();
  });

  it("affiche l'écran « lien invalide » quand le serveur refuse le lien", async () => {
    repondre(400, REFUS_LIEN);
    await enregistrer();

    expect(
      await screen.findByText(/Ce lien n'est plus valable/),
    ).toBeInTheDocument();
    expect(screen.queryByLabelText("Nouveau mot de passe")).toBeNull();
    expect(
      screen.getByRole("link", { name: "Faire une nouvelle demande" }),
    ).toBeInTheDocument();
  });

  it("garde le formulaire quand seul le mot de passe est refusé", async () => {
    repondre(400, "Mot de passe trop court.");
    await enregistrer();

    expect(
      await screen.findByText("Mot de passe trop court."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Nouveau mot de passe")).toBeInTheDocument();
    expect(screen.getByText("8 caractères minimum")).toBeInTheDocument();
  });
});
