/**
 * Derniers écarts d'écran : retour à la connexion après réinitialisation
 * (`ECR-CPT-03`), liens de la connexion (`ECR-CPT-02`), carte unique en pêche
 * (`ECR-PECHE-01`), niveau déduit au profil (`ECR-CPT-05`), départ par
 * position ou sur la carte (`ECR-TRAIL-02`) et fiche sentier en panneau
 * (`ECR-TRAIL-03`).
 */
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LoginForm } from "../../../src/components/features/auth/login-form.js";
import { TrailSearchForm } from "../../../src/components/features/trail/trail-search-form.js";
import { TrailStatusList } from "../../../src/components/features/trail/trail-status-list.js";
import { FishingPage } from "../../../src/pages/fishing-page.js";
import { LoginPage } from "../../../src/pages/login-page.js";
import { PasswordResetPage } from "../../../src/pages/password-reset-page.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { profileStore } from "../../../src/stores/profile.store.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const envois: { url: string; corps: Record<string, unknown> }[] = [];

function simulerReponses(corps: unknown = {}): void {
  vi.stubGlobal("fetch", (cible: unknown, options?: RequestInit) => {
    envois.push({
      url: String(cible),
      corps: JSON.parse(
        typeof options?.body === "string" ? options.body : "{}",
      ) as Record<string, unknown>,
    });
    return Promise.resolve(
      new Response(JSON.stringify(corps), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });
}

beforeEach(() => {
  envois.length = 0;
  trailSearchStore.reinitialiser();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("mot de passe modifié", () => {
  it("revient à la connexion avec un bandeau", async () => {
    simulerReponses({ message: "Mot de passe modifié." });
    render(
      <MemoryRouter initialEntries={["/reinitialisation/confirmation?jeton=a"]}>
        <Routes>
          <Route
            path="/reinitialisation/confirmation"
            element={<PasswordResetPage />}
          />
          <Route path="/connexion" element={<LoginPage />} />
        </Routes>
      </MemoryRouter>,
    );
    await userEvent.type(
      screen.getByLabelText("Nouveau mot de passe"),
      "Sentier-2026",
    );
    await userEvent.click(screen.getByRole("button", { name: /Enregistrer/ }));

    expect(
      await screen.findByText("Mot de passe modifié, connectez-vous."),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Se connecter" }),
    ).toBeInTheDocument();
  });
});

describe("connexion", () => {
  it("place l'oubli sous le mot de passe et l'inscription en dernier", () => {
    render(<LoginForm />);
    const suite = [
      screen.getByLabelText("Mot de passe"),
      screen.getByRole("link", { name: "Mot de passe oublié" }),
      screen.getByRole("button", { name: "Se connecter" }),
      screen.getByRole("link", { name: "Créer un compte" }),
    ];

    suite.slice(1).forEach((element, index) => {
      expect(
        suite[index]!.compareDocumentPosition(element) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });
    expect(screen.getByLabelText(/Adresse électronique/)).toBeInTheDocument();
    expect(screen.getByText("Pas encore de compte ?")).toBeInTheDocument();
  });
});

describe("accueil pêche", () => {
  it("n'a qu'un titre de carte autour du formulaire", () => {
    simulerReponses();
    render(<FishingPage />);

    expect(screen.getByText("Créneau et point de départ")).toBeInTheDocument();
    expect(screen.queryByText("Rechercher des spots")).toBeNull();
  });
});

describe("niveau déduit", () => {
  it("affiche le palier au profil et signale la VMA par défaut", async () => {
    simulerReponses({
      age: null,
      poids: null,
      taille: null,
      vma: null,
      consentementActif: true,
      defautsAppliques: ["age", "poids", "taille", "vma"],
      classementSports: ["trail", "peche"],
      niveauDeduit: { libelle: "Intermédiaire", vmaParDefaut: true },
    });
    sessionStore.definirSession({
      connecte: true,
      identifiant: "julien@exemple.re",
      roles: [],
    });
    render(
      <MemoryRouter>
        <ProfilePage />
      </MemoryRouter>,
    );

    expect(
      await screen.findByText(/Niveau déduit : palier « Intermédiaire »/),
    ).toHaveTextContent("VMA par défaut");
    sessionStore.reinitialiser();
    profileStore.reinitialiser();
  });
});

describe("départ trail", () => {
  async function chercher(): Promise<Record<string, unknown>> {
    await userEvent.type(screen.getByLabelText(/^Arrivée/), "Mafate");
    await userEvent.type(screen.getByLabelText(/Dénivelé/), "800");
    await userEvent.click(
      screen.getByRole("button", { name: /Rechercher l'itinéraire/ }),
    );
    return envois.find((envoi) => envoi.url.includes("recherche"))!.corps;
  }

  it("envoie la position actuelle comme départ", async () => {
    simulerReponses();
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: -21.0, longitude: 55.4 },
          } as GeolocationPosition),
      },
    });
    render(<TrailSearchForm />);
    await userEvent.click(
      screen.getByRole("button", { name: "Ma position, pour le départ" }),
    );

    expect(screen.getByLabelText(/^Départ/)).toHaveValue("Ma position");
    expect((await chercher()).depart).toEqual({
      latitude: -21.0,
      longitude: 55.4,
      libelle: null,
    });
  });

  it("envoie le point choisi sur la carte", async () => {
    simulerReponses();
    render(<TrailSearchForm />);
    await userEvent.click(
      screen.getByRole("button", { name: "Sur la carte, pour le départ" }),
    );
    const carte = screen.getByRole("dialog", { name: "Départ sur la carte" });
    const valider = within(carte).getByRole("button", {
      name: "Utiliser ce point",
    });
    expect(valider).toBeDisabled();
    fireEvent.click(carte.querySelector(".leaflet-container")!);
    await userEvent.click(valider);

    expect(screen.queryByRole("dialog")).toBeNull();
    const depart = (await chercher()).depart as Record<string, number>;
    expect(depart.latitude).toBeCloseTo(-21.115, 1);
    expect(depart.longitude).toBeCloseTo(55.536, 1);
  });

  it("revient au nom dès que le texte est modifié", async () => {
    simulerReponses();
    vi.stubGlobal("navigator", {
      geolocation: {
        getCurrentPosition: (ok: PositionCallback) =>
          ok({
            coords: { latitude: -21.0, longitude: 55.4 },
          } as GeolocationPosition),
      },
    });
    render(<TrailSearchForm />);
    await userEvent.click(
      screen.getByRole("button", { name: "Ma position, pour le départ" }),
    );
    const champ = screen.getByLabelText(/^Départ/);
    await userEvent.clear(champ);
    await userEvent.type(champ, "La Possession");

    expect((await chercher()).depart).toEqual({ nom: "La Possession" });
  });
});

describe("fiche sentier", () => {
  it("s'ouvre en panneau depuis l'itinéraire", async () => {
    render(
      <MemoryRouter>
        <TrailStatusList
          construireLienFiche={(id) => `/sentiers/${id}`}
          sentiers={[
            {
              id: "S2",
              nom: "Sentier S2",
              cotation: "moyen",
              etat: {
                etat: "ferme",
                miseAJour: { date: "2027-01-15T02:00:00.000Z" },
                forcage: { etat: "ferme", depuis: "2027-01-14T02:00:00.000Z" },
              },
              alertes: [{ contenu: "Travaux signalés" }],
            },
          ]}
        />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Sentier S2" }));
    const panneau = screen.getByRole("dialog", { name: "Sentier S2" });

    expect(panneau).toHaveTextContent("Cotation officielle : moyen");
    expect(panneau).toHaveTextContent("forçage administrateur depuis le 14/01");
    expect(panneau).toHaveTextContent("Travaux signalés");
    expect(
      within(panneau).getByRole("link", { name: "Voir la page du sentier" }),
    ).toHaveAttribute("href", "/sentiers/S2");

    await userEvent.click(
      within(panneau).getByRole("button", { name: "Fermer" }),
    );
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});
