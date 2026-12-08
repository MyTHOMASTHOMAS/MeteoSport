/**
 * Conformité des écrans Compte et Inscription (`ECR-CPT-05`, `ECR-CPT-01`,
 * audit lot 4).
 */
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
  type RoleCompte,
} from "@meteosport/shared/constants/role.constants.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import {
  creerConsentement,
  creerProfil,
} from "../../helpers/compte.fixture.js";

const appels: string[] = [];

function json(corps: unknown): Response {
  return new Response(JSON.stringify(corps), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

function ouvrirProfil(role: RoleCompte = ROLE_UTILISATEUR): void {
  sessionStore.definirSession({
    connecte: true,
    identifiant: "julien@exemple.re",
    roles: [role],
  });
  render(<ProfilePage />);
}

function nombreAppels(methode: string, chemin: string): number {
  return appels.filter((a) => a.startsWith(`${methode} `) && a.includes(chemin))
    .length;
}

beforeEach(() => {
  appels.length = 0;
  vi.stubGlobal("fetch", (entree: string, init?: RequestInit) => {
    const methode = (init?.method ?? "GET").toUpperCase();
    appels.push(`${methode} ${entree}`);
    if (entree.includes("/api/moi/consentement")) {
      return Promise.resolve(
        json(creerConsentement(methode === "DELETE" ? "retire" : "accorde")),
      );
    }
    return Promise.resolve(json(creerProfil({ consentementActif: true })));
  });
});

afterEach(() => {
  cleanup();
  sessionStore.reinitialiser?.();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("Compte (ECR-CPT-05)", () => {
  it("garde les plages acceptées reçues du serveur", async () => {
    vi.stubGlobal("fetch", (entree: string) =>
      Promise.resolve(
        json(
          entree.includes("/api/moi/consentement")
            ? creerConsentement("accorde")
            : {
                ...creerProfil({ consentementActif: true }),
                plages: {
                  age: { basse: 15, haute: 100 },
                  poids: { basse: 30, haute: 250 },
                  taille: { basse: 120, haute: 230 },
                  vma: { basse: 6, haute: 25 },
                },
              },
        ),
      ),
    );
    ouvrirProfil();

    await waitFor(() =>
      expect(screen.getByLabelText("Âge (ans)")).toHaveAccessibleDescription(
        "De 15 à 100 ans",
      ),
    );
  });

  it("demande confirmation avant de retirer le consentement", async () => {
    const user = userEvent.setup();
    ouvrirProfil();
    const retirer = await screen.findByRole("button", {
      name: "Retirer mon consentement",
    });

    await user.click(retirer);
    const dialogue = screen.getByRole("dialog", {
      name: "Retirer votre consentement ?",
    });
    expect(dialogue).toHaveTextContent("seront effacés");
    await user.click(
      within(dialogue).getByRole("button", { name: "Annuler" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(nombreAppels("DELETE", "/api/moi/consentement")).toBe(0);

    await user.click(retirer);
    await user.click(screen.getByRole("button", { name: "Retirer" }));
    await waitFor(() =>
      expect(nombreAppels("DELETE", "/api/moi/consentement")).toBe(1),
    );
  });

  it("date le consentement accordé", async () => {
    ouvrirProfil();

    expect(
      await screen.findByText(/accordé le 10\/01\/2027/),
    ).toBeInTheDocument();
  });

  it("propose de télécharger ses données avant la suppression", async () => {
    const user = userEvent.setup();
    // jsdom n'implémente pas les URL d'objet : le téléchargement est observé ici.
    const creerUrl = vi.fn(() => "blob:export");
    vi.stubGlobal(
      "URL",
      Object.assign(class extends URL {}, {
        createObjectURL: creerUrl,
        revokeObjectURL: vi.fn(),
      }),
    );
    vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    ouvrirProfil();

    await user.click(
      screen.getByRole("button", { name: "Supprimer mon compte" }),
    );
    await user.click(
      screen.getByRole("button", { name: "Télécharger mes données avant" }),
    );

    await waitFor(() => expect(creerUrl).toHaveBeenCalledTimes(1));
    expect(nombreAppels("GET", "/export")).toBe(1);
  });

  it("ne propose pas de supprimer un compte administrateur", () => {
    ouvrirProfil(ROLE_ADMINISTRATEUR);

    expect(
      screen.queryByRole("button", { name: "Supprimer mon compte" }),
    ).toBeNull();
    expect(
      screen.getByText(/compte administrateur ne peut pas être supprimé ici/),
    ).toBeInTheDocument();
  });

  it("range les blocs dans l'ordre de la fiche, déconnexion en dernier", () => {
    ouvrirProfil(ROLE_ADMINISTRATEUR);

    const titres = screen
      .getAllByRole("heading", { level: 2 })
      .map((titre) => titre.textContent);
    expect(titres).toEqual([
      "Profil physique (facultatif)",
      "Consentement",
      "Sports favoris",
      "Mot de passe",
      "Documents légaux",
      "Mes données",
      "Application",
      "Administration",
    ]);
    const boutons = screen.getAllByRole("button");
    expect(boutons.at(-1)).toHaveTextContent("Se déconnecter");
    expect(screen.getByText("Installer l'application")).toBeInTheDocument();
  });

  it("annonce la longueur minimale du nouveau mot de passe", async () => {
    const user = userEvent.setup();
    ouvrirProfil();

    await user.click(
      screen.getByRole("button", { name: /modifier mon mot de passe/i }),
    );

    expect(screen.getByText("8 caractères minimum")).toBeInTheDocument();
  });
});

describe("Inscription (ECR-CPT-01)", () => {
  it.each([
    ["identifiants", [/ne pourra pas être modifiée/, /8 caractères minimum/]],
    ["cgu", [/Aide à la décision indicative/]],
    ["consentement", [/Ils sont facultatifs/, /changer d.avis/]],
    ["sports", [/départage les deux activités/]],
  ] as const)("explique l'étape « %s »", (etape, textes) => {
    render(<RegistrationForm etapeInitiale={etape} />);

    for (const texte of textes) {
      expect(screen.getByText(texte)).toBeInTheDocument();
    }
  });

  it("avance avec « Continuer » dès la première étape", () => {
    render(<RegistrationForm />);

    expect(
      screen.getByRole("button", { name: "Continuer" }),
    ).toBeInTheDocument();
  });
});
