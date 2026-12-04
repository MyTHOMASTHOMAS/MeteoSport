/**
 * CASE-AUTH-63 — Inscription abandonnée : aucun compte ni donnée conservés
 * (SPEC-AUTH-01 cas limite 3, REQ-015).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `RegistrationForm` (WEB-FT-002) ; aucune demande via WEB-API-001 avant
 * validation finale ; stockage navigateur (`localStorage` / `sessionStorage`)
 * sans valeur saisie (ADR-006).
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE-AUTH-63. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CHEMIN_INSCRIPTION = "/api/auth/inscription";

const EXEMPLES_ETAPES = Object.freeze([
  Object.freeze({ etape: 1 as const }),
  Object.freeze({ etape: 2 as const }),
  Object.freeze({ etape: 3 as const }),
  Object.freeze({ etape: 4 as const }),
]);

/** Valeurs saisies à rechercher dans les demandes et le stockage. */
const VALEURS_SAISIES = Object.freeze([
  IDENTIFIANT,
  MOT_DE_PASSE,
  "trail",
  "peche",
  "pêche",
]);

type DemandeCapturee = {
  url: string;
  method: string;
  corps: string;
};

function viderStockages(): void {
  localStorage.clear();
  sessionStorage.clear();
}

function texteStockage(stockage: Storage): string {
  const parties: string[] = [];
  for (let i = 0; i < stockage.length; i += 1) {
    const cle = stockage.key(i);
    if (cle === null) {
      continue;
    }
    parties.push(cle, stockage.getItem(cle) ?? "");
  }
  return parties.join("\n");
}

function contientValeurSaisie(texte: string): string | undefined {
  const normalise = texte.toLocaleLowerCase("fr-FR");
  return VALEURS_SAISIES.find((valeur) =>
    normalise.includes(valeur.toLocaleLowerCase("fr-FR")),
  );
}

function champIdentifiant(): HTMLElement {
  const champ =
    screen.queryByLabelText(/identifiant|e-?mail|adresse/i) ??
    screen.queryByRole("textbox", { name: /identifiant|e-?mail|adresse/i });
  expect(champ, "champ identifiant attendu").toBeTruthy();
  return champ!;
}

function champMotDePasse(): HTMLElement {
  const champ =
    screen.queryByLabelText(/^mot de passe$/i) ??
    screen.queryByPlaceholderText(/mot de passe/i);
  expect(champ, "champ mot de passe attendu").toBeTruthy();
  return champ!;
}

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
 * Remplit les étapes 1..N sans validation finale (« Créer mon compte »).
 */
async function remplirJusquaEtape(
  user: ReturnType<typeof userEvent.setup>,
  etape: 1 | 2 | 3 | 4,
): Promise<void> {
  // Étape 1 — identifiant et mot de passe
  await user.type(champIdentifiant(), IDENTIFIANT);
  await user.type(champMotDePasse(), MOT_DE_PASSE);
  if (etape === 1) {
    return;
  }
  await allerEtapeSuivante(user);

  // Étape 2 — attestation et acceptation CGU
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
  if (etape === 2) {
    return;
  }
  await allerEtapeSuivante(user);

  // Étape 3 — consentement accordé (radio, jamais pré-coché)
  const consentementAccorde =
    screen.queryByRole("radio", {
      name: /accorde|accepte.*consentement|oui/i,
    }) ?? screen.queryByLabelText(/consentement.*accorde|j'accepte.*données/i);
  expect(
    consentementAccorde,
    "choix consentement accordé attendu",
  ).toBeTruthy();
  await user.click(consentementAccorde!);
  if (etape === 3) {
    return;
  }
  await allerEtapeSuivante(user);

  // Étape 4 — classement 1. trail, 2. pêche, sans « Créer mon compte »
  const listeClassement =
    screen.queryByTestId("registration-sports-ranking") ??
    screen.queryByRole("list", { name: /classement|sports/i }) ??
    screen.getByText(/trail|pêche|peche/i).closest("ul,ol,[role='list']");
  expect(listeClassement, "liste de classement attendue").toBeTruthy();
  // L'ordre initial ou les boutons monter/descendre (WEB-UI-011) fixent trail puis pêche
  const boutonTrailHaut = screen.queryByRole("button", {
    name: /trail.*(haut|monter|premier)|monter.*trail/i,
  });
  if (boutonTrailHaut) {
    await user.click(boutonTrailHaut);
  }
}

describe("CASE-AUTH-63 — abandon inscription sans compte ni donnée", () => {
  const demandes: DemandeCapturee[] = [];
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;
    viderStockages();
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
        demandes.push({ url, method, corps });
        return Promise.resolve(
          new Response(JSON.stringify({ connecte: false }), {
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
    viderStockages();
    vi.restoreAllMocks();
  });

  it.each(EXEMPLES_ETAPES)(
    "test_CASE_AUTH_63_abandon_sans_compte_ni_donnee_etape_$etape",
    async ({ etape }) => {
      const user = userEvent.setup();

      // Étant donné — visiteur sans session, sans donnée navigateur
      expect(localStorage.length).toBe(0);
      expect(sessionStorage.length).toBe(0);

      const { unmount } = render(<RegistrationForm />);

      // Et — inscription remplie jusqu'à l'étape, sans validation finale
      await remplirJusquaEtape(user, etape);

      // Quand — il quitte l'inscription
      unmount();

      // Alors — aucune demande d'inscription ; aucune demande avec valeur saisie
      const demandesInscription = demandes.filter((d) =>
        d.url.includes(CHEMIN_INSCRIPTION),
      );
      expect(demandesInscription).toHaveLength(0);

      for (const demande of demandes) {
        const trouvee = contientValeurSaisie(
          `${demande.url}\n${demande.corps}`,
        );
        expect(
          trouvee,
          `aucune demande ne doit contenir « ${trouvee} » (${demande.method} ${demande.url})`,
        ).toBeUndefined();
      }

      // Et — stockage navigateur sans valeur saisie
      const dansLocal = contientValeurSaisie(texteStockage(localStorage));
      expect(
        dansLocal,
        `localStorage ne doit pas contenir « ${dansLocal} »`,
      ).toBeUndefined();
      const dansSession = contientValeurSaisie(texteStockage(sessionStorage));
      expect(
        dansSession,
        `sessionStorage ne doit pas contenir « ${dansSession} »`,
      ).toBeUndefined();

      // Quand — il rouvre l'inscription
      render(<RegistrationForm />);

      // Alors — première étape, sans aucune valeur saisie
      expect(champIdentifiant()).toHaveValue("");
      expect(champMotDePasse()).toHaveValue("");
    },
  );
});
