/**
 * CASE-AUTH-72 — Ordre des sports envoyé seulement après confirmation
 * (SPEC-AUTH-01 AC-8, cas limite 4, REQ-017).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `RegistrationForm` (WEB-FT-002) + `sortable-list` (WEB-UI-011) ;
 * case « Je confirme cet ordre » ; envoi via WEB-API-001 uniquement
 * après confirmation.
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE-AUTH-72. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const ORDRE_DEFAUT = Object.freeze(["trail", "peche"] as const);
const ORDRE_PECHE_TRAIL = Object.freeze(["peche", "trail"] as const);

type DemandeCapturee = {
  url: string;
  method: string;
  corps: string;
};

function demandesInscription(
  demandes: readonly DemandeCapturee[],
): DemandeCapturee[] {
  return demandes.filter(
    (d) => d.url.includes(CHEMIN_INSCRIPTION) && d.method === "POST",
  );
}

function lireClassementSports(corps: string): unknown {
  try {
    const parse = JSON.parse(corps) as Record<string, unknown>;
    return (
      parse.classementSports ?? parse.classement_sports ?? parse.sportsFavoris
    );
  } catch {
    return undefined;
  }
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
 * Remplit les étapes 1–3 (valides) et arrive à l'étape classement.
 * Ne touche ni à l'ordre ni à la confirmation.
 */
async function arriverEtapeClassement(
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

  // Ordre affiché par défaut : 1. trail, 2. pêche
  expect(screen.getByText(/trail/i)).toBeTruthy();
  expect(screen.getByText(/pêche|peche/i)).toBeTruthy();
}

function caseConfirmationOrdre(): HTMLElement {
  const caseCoche =
    screen.queryByRole("checkbox", {
      name: /confirme cet ordre|je confirme|confirmer.*ordre/i,
    }) ??
    screen.queryByLabelText(/confirme cet ordre|je confirme|confirmer.*ordre/i);
  expect(caseCoche, "case « Je confirme cet ordre » attendue").toBeTruthy();
  return caseCoche!;
}

function boutonCreerCompte(): HTMLElement {
  const bouton =
    screen.queryByRole("button", {
      name: /créer mon compte|créer le compte|s'inscrire|valider/i,
    }) ?? screen.queryByRole("button", { name: /créer/i });
  expect(bouton, "bouton créer le compte attendu").toBeTruthy();
  return bouton!;
}

/**
 * Inverse l'ordre via les boutons monter/descendre (WEB-UI-011), sans état direct.
 */
async function inverserOrdreVersPecheTrail(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const boutonMonterPeche =
    screen.queryByRole("button", {
      name: /(?:pêche|peche).*(?:haut|monter|premier)|(?:haut|monter).*?(?:pêche|peche)/i,
    }) ??
    screen.queryByRole("button", {
      name: /(?:trail).*(?:bas|descendre)|(?:bas|descendre).*trail/i,
    });
  expect(
    boutonMonterPeche,
    "contrôle pour placer pêche en 1ʳᵉ position attendu",
  ).toBeTruthy();
  await user.click(boutonMonterPeche!);
}

describe("CASE-AUTH-72 — ordre des sports après confirmation", () => {
  const demandes: DemandeCapturee[] = [];
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;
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

        if (url.includes(CHEMIN_INSCRIPTION) && method === "POST") {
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
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_72_ordre_des_sports_envoye_apres_confirmation", async () => {
    const user = userEvent.setup();

    // ——— Premier visiteur ———
    render(<RegistrationForm />);
    await arriverEtapeClassement(user);

    const confirmation = caseConfirmationOrdre();
    expect(confirmation).not.toBeChecked();

    // Quand — créer sans confirmer l'ordre par défaut
    await user.click(boutonCreerCompte());
    expect(demandesInscription(demandes)).toHaveLength(0);
    // Message d'invitation (formulation non imposée) — pas le texte d'aide
    // déjà affiché (« Classez vos deux sports »)
    const messageInvitation =
      screen.queryByRole("alert") ??
      screen.queryByRole("status") ??
      screen.queryByText(/^classer les deux sports\.?$/i) ??
      screen.queryByText(
        /veuillez.*classer|confirmez? (cet )?ordre|confirmation.*(ordre|classement).*(requise|obligatoire)|doit.*confirmer/i,
      );
    expect(
      messageInvitation,
      "un message doit inviter à classer / confirmer l'ordre des sports",
    ).toBeTruthy();

    // Confirme, puis change l'ordre → confirmation invalidée
    await user.click(confirmation);
    expect(caseConfirmationOrdre()).toBeChecked();
    await inverserOrdreVersPecheTrail(user);
    expect(caseConfirmationOrdre()).not.toBeChecked();

    // Essai sans nouvelle confirmation
    await user.click(boutonCreerCompte());
    expect(demandesInscription(demandes)).toHaveLength(0);

    // Confirme le nouvel ordre et crée
    await user.click(caseConfirmationOrdre());
    await user.click(boutonCreerCompte());

    const inscriptionsVisiteur1 = demandesInscription(demandes);
    expect(inscriptionsVisiteur1).toHaveLength(1);
    expect(lireClassementSports(inscriptionsVisiteur1[0]!.corps)).toEqual([
      ...ORDRE_PECHE_TRAIL,
    ]);

    // ——— Second visiteur : confirme l'ordre par défaut sans le modifier ———
    cleanup();
    demandes.length = 0;
    render(<RegistrationForm />);
    await arriverEtapeClassement(user);

    expect(caseConfirmationOrdre()).not.toBeChecked();
    await user.click(caseConfirmationOrdre());
    await user.click(boutonCreerCompte());

    const inscriptionsVisiteur2 = demandesInscription(demandes);
    expect(inscriptionsVisiteur2).toHaveLength(1);
    expect(lireClassementSports(inscriptionsVisiteur2[0]!.corps)).toEqual([
      ...ORDRE_DEFAUT,
    ]);
  });
});
