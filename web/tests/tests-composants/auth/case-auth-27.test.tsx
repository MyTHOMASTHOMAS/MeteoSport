/**
 * CASE-AUTH-27 — Consentement jamais pré-coché
 * (SPEC-AUTH-05 AC-1, REQ-018, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Parcours 1 : étape consentement de l'inscription (3/4, ECR-CPT-01)
 * via `RegistrationForm` (WEB-FT-002) + `radio-group` (WEB-UI-012).
 * Parcours 2 : consentement ouvert depuis le profil (WEB-PG-014 /
 * WEB-FT-006) pour `julien@exemple.re` ayant refusé à l'inscription.
 * L'enregistrement de la date est hors portée (`CASE-AUTH-30`).
 */
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";

/** Données CASE-AUTH-27. */
const IDENTIFIANT = "julien@exemple.re";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

type DemandeCapturee = {
  url: string;
  method: string;
};

/**
 * Les deux choix radio de l'étape consentement (accepter / refuser).
 */
function choixConsentementInscription(): HTMLInputElement[] {
  const radios = screen.queryAllByRole("radio") as HTMLInputElement[];
  expect(
    radios,
    "les deux choix de consentement (accepter / refuser) sont attendus",
  ).toHaveLength(2);
  return radios;
}

function nombreChoixCoches(radios: readonly HTMLInputElement[]): number {
  return radios.filter((radio) => radio.checked).length;
}

function radioAccepter(): HTMLElement {
  const choix =
    screen.queryByRole("radio", {
      name: /accepte|accorde|oui|enregistrées/i,
    }) ??
    screen.queryByLabelText(
      /j'accepte.*données|accepte.*consentement|accorde/i,
    );
  expect(choix, "choix « accepter » attendu").toBeTruthy();
  return choix!;
}

function radioRefuser(): HTMLElement {
  const choix =
    screen.queryByRole("radio", {
      name: /refuse|valeurs par défaut|non/i,
    }) ?? screen.queryByLabelText(/je refuse|refuse.*consentement/i);
  expect(choix, "choix « refuser » attendu").toBeTruthy();
  return choix!;
}

function boutonContinuer(): HTMLElement {
  const bouton = screen.queryByRole("button", {
    name: /continuer|suivant|étape suivante/i,
  });
  expect(bouton, "bouton Continuer attendu").toBeTruthy();
  return bouton!;
}

/**
 * Indique si l'écran affiche encore l'étape consentement (3/4),
 * pas le classement des sports (4/4).
 */
function estToujoursEtapeConsentement(): boolean {
  const radios = screen.queryAllByRole("radio");
  if (radios.length !== 2) {
    return false;
  }
  const classement =
    screen.queryByText(/sports favoris|classez vos deux sports/i) ??
    screen.queryByRole("button", {
      name: /créer mon compte|créer le compte/i,
    });
  return classement == null;
}

/**
 * Case / contrôle d'accord affiché depuis le profil
 * (« Donner mon consentement », non pré-coché).
 */
function controleAccordProfil(): HTMLInputElement {
  const caseAccord =
    (screen.queryByRole("checkbox", {
      name: /consentement|accorde|accepte|données de forme/i,
    }) as HTMLInputElement | null) ??
    (screen.queryByRole("radio", {
      name: /accorde|accepte|oui|données/i,
    }) as HTMLInputElement | null) ??
    (screen.queryByLabelText(
      /donne?r? mon consentement|j'accepte|accorde/i,
    ) as HTMLInputElement | null);

  expect(
    caseAccord,
    "contrôle d'accord depuis le profil attendu (non pré-coché)",
  ).toBeTruthy();
  return caseAccord!;
}

function demandesAccord(
  demandes: readonly DemandeCapturee[],
): DemandeCapturee[] {
  return demandes.filter(
    (d) =>
      d.url.includes(CHEMIN_CONSENTEMENT) &&
      (d.method === "PUT" ||
        d.method === "POST" ||
        d.method === "PATCH" ||
        d.method === "DELETE"),
  );
}

describe("CASE-AUTH-27 — consentement jamais pré-coché", () => {
  const demandes: DemandeCapturee[] = [];
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;
    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      async (entree: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof entree === "string"
            ? entree
            : entree instanceof URL
              ? entree.href
              : entree.url;
        const method = (init?.method ?? "GET").toUpperCase();
        demandes.push({ url, method });

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          return new Response(
            JSON.stringify({
              connecte: true,
              identifiant: IDENTIFIANT,
              roles: Object.freeze(["utilisateur"]),
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        // Consentement de Julien au départ : refusé à l'inscription
        if (
          url.includes("/api/moi/profil") ||
          url.includes("/api/moi/consentement") ||
          url.includes("/api/moi/")
        ) {
          return new Response(
            JSON.stringify({
              consentement: false,
              age: null,
              poids: null,
              taille: null,
              vma: null,
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    ) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_27_consentement_jamais_precoche", async () => {
    const user = userEvent.setup();

    // ——— Parcours 1 : étape consentement de l'inscription (3/4, ECR-CPT-01) ———
    // Étant donné — visiteur à l'étape du consentement (WEB-FT-002 / WEB-UI-012)
    render(<RegistrationForm etapeInitiale="consentement" />);

    const choixOuverture = choixConsentementInscription();
    // Alors — aucun choix de consentement n'est coché (0 sur 2)
    expect(nombreChoixCoches(choixOuverture)).toBe(0);
    expect(radioAccepter()).not.toBeChecked();
    expect(radioRefuser()).not.toBeChecked();

    // Quand — il essaie de continuer sans choisir
    await user.click(boutonContinuer());

    // Alors — il reste à cette étape et aucun choix n'est coché (0 sur 2)
    expect(estToujoursEtapeConsentement()).toBe(true);
    expect(nombreChoixCoches(choixConsentementInscription())).toBe(0);

    // Quand — il choisit d'accepter (geste actif, sans état forcé)
    await user.click(radioAccepter());

    // Alors — seul le choix « accepter » est coché (1 sur 2)
    const choixApresAcceptation = choixConsentementInscription();
    expect(nombreChoixCoches(choixApresAcceptation)).toBe(1);
    expect(radioAccepter()).toBeChecked();
    expect(radioRefuser()).not.toBeChecked();

    cleanup();
    demandes.length = 0;

    // ——— Parcours 2 : profil de julien@exemple.re (consentement refusé) ———
    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: Object.freeze(["utilisateur"]),
    });

    // Étant donné — utilisateur connecté ayant refusé à l'inscription
    render(<ProfilePage />);

    // Quand — il ouvre le consentement depuis son profil (WEB-FT-006 via WEB-PG-014)
    const boutonOuvrirConsentement =
      screen.queryByRole("button", {
        name: /donne?r? mon consentement|consentement|accorder/i,
      }) ??
      screen.queryByRole("link", {
        name: /donne?r? mon consentement|consentement/i,
      });
    expect(
      boutonOuvrirConsentement,
      "action pour ouvrir le consentement depuis le profil attendue",
    ).toBeTruthy();
    await user.click(boutonOuvrirConsentement!);

    // Alors — l'accord n'est pas coché (refus à l'inscription ≠ accord)
    expect(controleAccordProfil()).not.toBeChecked();

    // Et — aucune demande d'accord n'a été envoyée (ouvrir ≠ accorder)
    expect(demandesAccord(demandes)).toHaveLength(0);
  });
});
