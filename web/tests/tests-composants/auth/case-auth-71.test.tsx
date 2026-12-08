/**
 * CASE-AUTH-71 — Profil facultatif proposé après l'inscription
 * (SPEC-AUTH-01 scénario « Inscription complète avec consentement », REQ-016).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Parcours UI : `RegistrationPage` (WEB-PG-002) → mode « bienvenue »
 * `ProfilePage` (WEB-PG-014 / ECR-CPT-04) ; `ProfileForm` (WEB-FT-007) ;
 * sans ouvrir directement l'écran profil.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegistrationPage } from "../../../src/pages/registration-page.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE-AUTH-71. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";

const CHAMPS_PROFIL = Object.freeze([
  Object.freeze({ name: "age", libelle: /âge|age/i }),
  Object.freeze({ name: "poids", libelle: /poids/i }),
  Object.freeze({ name: "taille", libelle: /taille/i }),
  Object.freeze({ name: "vma", libelle: /vma/i }),
] as const);

type DemandeCapturee = {
  url: string;
  method: string;
  corps: string;
  instant: number;
};

async function allerEtapeSuivante(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const boutonSuivant = screen.queryByRole("button", {
    name: /suivant|continuer|étape suivante/i,
  });
  expect(boutonSuivant, "bouton étape suivante attendu").toBeTruthy();
  await user.click(boutonSuivant!);
}

/**
 * Remplit les quatre étapes d'une inscription valide (consentement accordé)
 * et valide (« Créer mon compte »).
 */
async function terminerInscriptionValide(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const champIdentifiant =
    screen.queryByLabelText(/identifiant|e-?mail|adresse/i) ??
    screen.queryByRole("textbox", { name: /identifiant|e-?mail|adresse/i });
  expect(champIdentifiant).toBeTruthy();
  await user.type(champIdentifiant!, IDENTIFIANT);

  const champMotDePasse =
    screen.queryByLabelText(/^mot de passe$/i) ??
    screen.queryByPlaceholderText(/mot de passe/i);
  expect(champMotDePasse).toBeTruthy();
  await user.type(champMotDePasse!, MOT_DE_PASSE);
  await allerEtapeSuivante(user);

  const attestation =
    screen.queryByRole("checkbox", { name: /15\s*ans|atteste/i }) ??
    screen.queryByLabelText(/15\s*ans|atteste/i);
  expect(attestation).toBeTruthy();
  if (!(attestation as HTMLInputElement).checked) {
    await user.click(attestation!);
  }
  const acceptationCgu =
    screen.queryByRole("checkbox", {
      name: /accepte.*(cgu|conditions)|conditions d'utilisation/i,
    }) ?? screen.queryByLabelText(/accepte.*(cgu|conditions)|j'accepte/i);
  expect(acceptationCgu).toBeTruthy();
  if (!(acceptationCgu as HTMLInputElement).checked) {
    await user.click(acceptationCgu!);
  }
  await allerEtapeSuivante(user);

  const consentementAccorde =
    screen.queryByRole("radio", {
      name: /accorde|accepte.*consentement|oui/i,
    }) ?? screen.queryByLabelText(/consentement.*accorde|j'accepte.*données/i);
  expect(consentementAccorde).toBeTruthy();
  await user.click(consentementAccorde!);
  await allerEtapeSuivante(user);

  // Classement 1. trail, 2. pêche (étape 4) — confirmation obligatoire
  // (inscription valide : cas limite 4 / CASE-AUTH-72)
  expect(
    screen.queryByText(/trail/i) ?? screen.queryByText(/pêche|peche/i),
  ).toBeTruthy();

  const confirmation =
    screen.queryByRole("checkbox", {
      name: /confirme cet ordre|je confirme|confirmer.*ordre/i,
    }) ??
    screen.queryByLabelText(/confirme cet ordre|je confirme|confirmer.*ordre/i);
  expect(confirmation, "case « Je confirme cet ordre » attendue").toBeTruthy();
  if (!(confirmation as HTMLInputElement).checked) {
    await user.click(confirmation!);
  }

  const boutonCreer =
    screen.queryByRole("button", {
      name: /créer mon compte|créer le compte|s'inscrire|valider/i,
    }) ?? screen.queryByRole("button", { name: /créer/i });
  expect(boutonCreer, "bouton de validation finale attendu").toBeTruthy();
  await user.click(boutonCreer!);
}

function champProfil(libelle: RegExp): HTMLElement {
  const champ =
    screen.queryByLabelText(libelle) ??
    screen.queryByRole("spinbutton", { name: libelle }) ??
    screen.queryByRole("textbox", { name: libelle });
  expect(champ, `champ profil « ${libelle} » attendu`).toBeTruthy();
  return champ!;
}

/** Champ numérique ou texte sans saisie (0 sur 4 remplis). */
function estChampVide(element: HTMLElement): boolean {
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLTextAreaElement
  ) {
    if (element instanceof HTMLInputElement && element.type === "number") {
      return element.value === "" || Number.isNaN(element.valueAsNumber);
    }
    return element.value === "";
  }
  return (element.textContent ?? "").trim() === "";
}

describe("CASE-AUTH-71 — profil facultatif après inscription", () => {
  const demandes: DemandeCapturee[] = [];
  let compteurInstant = 0;
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;
    compteurInstant = 0;
    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (entree: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof entree === "string"
            ? entree
            : entree instanceof URL
              ? entree.href
              : entree.url;
        const method = (init?.method ?? "GET").toUpperCase();
        const corps =
          typeof init?.body === "string"
            ? init.body
            : init?.body != null
              ? enTexte(init.body)
              : "";
        compteurInstant += 1;
        demandes.push({ url, method, corps, instant: compteurInstant });

        if (url.includes(CHEMIN_INSCRIPTION) && method === "POST") {
          // Réponse simulée : compte créé et utilisateur connecté
          return Promise.resolve(
            new Response(
              JSON.stringify({
                connecte: true,
                identifiant: IDENTIFIANT,
                roles: [ROLE_UTILISATEUR],
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            ),
          );
        }

        if (url.includes("/api/session") && method === "GET") {
          return Promise.resolve(
            new Response(
              JSON.stringify({
                connecte: true,
                identifiant: IDENTIFIANT,
                roles: [ROLE_UTILISATEUR],
              }),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            ),
          );
        }

        return Promise.resolve(
          new Response(JSON.stringify({}), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        );
      },
    );
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_71_profil_facultatif_propose_apres_inscription", async () => {
    const user = userEvent.setup();

    // Départ sur l'inscription (pas l'écran profil directement) — WEB-PG-002
    render(
      <MemoryRouter initialEntries={["/inscription"]}>
        <Routes>
          <Route path="/inscription" element={<RegistrationPage />} />
          <Route path="/compte" element={<ProfilePage />} />
          <Route path="/profil" element={<ProfilePage />} />
          <Route
            path="/"
            element={
              <main aria-label="Aujourd'hui">
                <h1>Aujourd'hui</h1>
              </main>
            }
          />
        </Routes>
      </MemoryRouter>,
    );

    // Étant donné — dernière étape d'une inscription valide, consentement accordé
    // Quand — création du compte acceptée par le serveur (simulée)
    await terminerInscriptionValide(user);

    await waitFor(() => {
      expect(
        screen.queryByRole("button", { name: /plus tard/i }) ??
          screen.queryByLabelText(/âge|age/i),
      ).toBeTruthy();
    });

    // Alors — formulaire de profil facultatif, quatre champs vides
    for (const champ of CHAMPS_PROFIL) {
      const element = champProfil(champ.libelle);
      expect(
        estChampVide(element),
        `champ « ${champ.name} » doit être vide à l'ouverture`,
      ).toBe(true);
    }

    const instantApresInscription =
      demandes.find(
        (d) => d.url.includes(CHEMIN_INSCRIPTION) && d.method === "POST",
      )?.instant ?? 0;
    expect(instantApresInscription).toBeGreaterThan(0);

    // Quand — « Plus tard » (ECR-CPT-04)
    const boutonPlusTard = screen.getByRole("button", { name: /plus tard/i });
    await user.click(boutonPlusTard);

    // Alors — accès à l'application
    await waitFor(() => {
      expect(
        screen.queryByRole("main", { name: /aujourd'hui/i }) ??
          screen.queryByRole("heading", { name: /aujourd'hui/i }) ??
          screen.queryByRole("navigation"),
      ).toBeTruthy();
    });

    // Et — aucune demande d'enregistrement du profil après la création
    const enregistrementsProfil = demandes.filter(
      (d) =>
        d.instant > instantApresInscription &&
        d.url.includes(CHEMIN_PROFIL) &&
        (d.method === "PUT" || d.method === "POST" || d.method === "PATCH"),
    );
    expect(enregistrementsProfil).toHaveLength(0);
  });
});
