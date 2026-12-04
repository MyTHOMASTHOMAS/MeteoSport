/**
 * CASE-AUTH-76 — Suppression annulée à l'étape de confirmation
 * (SPEC-AUTH-10 AC-3 interface, scénario « Suppression annulée », REQ-019).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `ProfilePage` (WEB-PG-014) + `AccountDataActions` (WEB-FT-009) /
 * `useAccountData` (WEB-HK-005) ; `POST /api/moi/suppression` simulé
 * (WEB-API-002) — accepterait la demande si elle était envoyée.
 * Hors portée : AUTH-47/45/48/54 ; fermeture onglet.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import {
  creerConsentement,
  creerProfil,
  creerSessionOuverte,
} from "../../helpers/compte.fixture.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE-AUTH-76. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  demandesAOuverture: 0,
  demandesApresAnnuler: 0,
  compteAffiche: IDENTIFIANT,
} as const);

type DemandeCapturee = {
  url: string;
  method: string;
  corps: string;
};

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") {
    return entree;
  }
  if (entree instanceof URL) {
    return entree.href;
  }
  return entree.url;
}

function demandesSuppression(
  demandes: readonly DemandeCapturee[],
): DemandeCapturee[] {
  return demandes.filter(
    (d) =>
      d.url.includes(CHEMIN_SUPPRESSION) &&
      (d.method === "POST" || d.method === "DELETE"),
  );
}

function boutonOuvrirConfirmation(
  conteneur: HTMLElement = document.body,
): HTMLElement {
  const zone = within(conteneur);
  const bouton =
    zone.queryByRole("button", {
      name: /supprimer (mon )?compte|suppression du compte|effacer mon compte|fermer mon compte/i,
    }) ??
    zone.queryByRole("link", {
      name: /supprimer (mon )?compte|suppression/i,
    });
  expect(bouton, "action d'ouverture de la confirmation").toBeTruthy();
  return bouton!;
}

function champMotDePasseConfirmation(
  conteneur: HTMLElement = document.body,
): HTMLInputElement {
  const zone = within(conteneur);
  const parLabel =
    zone.queryByLabelText(/mot de passe/i) ??
    zone.queryByPlaceholderText(/mot de passe/i);
  if (parLabel instanceof HTMLInputElement) {
    return parLabel;
  }
  const passwords = Array.from(
    conteneur.querySelectorAll<HTMLInputElement>('input[type="password"]'),
  );
  expect(
    passwords.length,
    "champ mot de passe de confirmation attendu",
  ).toBeGreaterThan(0);
  return passwords[passwords.length - 1]!;
}

function boutonAnnuler(conteneur: HTMLElement = document.body): HTMLElement {
  const zone = within(conteneur);
  const annuler =
    zone.queryByRole("button", { name: /^annuler$/i }) ??
    zone.queryByRole("button", { name: /annuler/i });
  expect(annuler, "bouton « Annuler » (ECR-CPT-05)").toBeTruthy();
  return annuler!;
}

function confirmationOuverte(conteneur: HTMLElement = document.body): boolean {
  const zone = within(conteneur);
  const dialogue =
    zone.queryByRole("dialog") ??
    zone.queryByRole("alertdialog") ??
    conteneur.querySelector(
      "[data-confirmation-suppression], .confirmation-suppression",
    );
  if (dialogue) {
    return true;
  }
  // Confirmation inline : champ MDP + Annuler visibles
  const annuler = zone.queryByRole("button", { name: /annuler/i });
  const mdp = conteneur.querySelector('input[type="password"]');
  return annuler !== null && mdp !== null;
}

function lireSessionCourante(): {
  connecte?: boolean;
  identifiant?: string;
} {
  const store = sessionStore as {
    lireSession?: () => unknown;
    getSnapshot?: () => unknown;
    session?: unknown;
  };
  const brut =
    store.lireSession?.() ?? store.getSnapshot?.() ?? store.session ?? null;
  if (brut !== null && typeof brut === "object") {
    return brut;
  }
  return {};
}

describe("CASE-AUTH-76 — suppression annulée sans demande envoyée", () => {
  const demandes: DemandeCapturee[] = [];
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;

    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (entree: RequestInfo | URL, init?: RequestInit) => {
        const url = urlDepuisEntree(entree);
        const method = (init?.method ?? "GET").toUpperCase();
        const corps =
          typeof init?.body === "string"
            ? init.body
            : init?.body != null
              ? enTexte(init.body)
              : "";
        demandes.push({ url, method, corps });

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          return Promise.resolve(
            new Response(JSON.stringify(creerSessionOuverte(IDENTIFIANT)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes("/api/moi/profil") && method === "GET") {
          // CASE-AUTH-76 ne fixe que l'identifiant connecté : profil sans donnée
          return Promise.resolve(
            new Response(
              JSON.stringify(creerProfil({ consentementActif: false })),
              {
                status: 200,
                headers: { "content-type": "application/json" },
              },
            ),
          );
        }

        if (url.includes("/api/moi/consentement") && method === "GET") {
          return Promise.resolve(
            new Response(JSON.stringify(creerConsentement("non_accorde")), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        // Serveur simulé : une demande de suppression serait acceptée
        // (revue CASE — seule l'annulation empêche l'envoi)
        if (url.includes(CHEMIN_SUPPRESSION) && method === "POST") {
          return Promise.resolve(
            new Response(JSON.stringify({ message: "Compte supprimé." }), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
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
    sessionStore.reinitialiser?.();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_76_suppression_annulee_sans_demande_envoyee", async () => {
    const user = userEvent.setup();

    // Étant donné — Julien connecté sur la page de son compte
    const { container } = render(<ProfilePage />);
    expect(lireSessionCourante().connecte).toBe(true);
    expect(lireSessionCourante().identifiant).toBe(
      RESULTAT_ATTENDU.compteAffiche,
    );

    const avantOuverture = demandesSuppression(demandes).length;

    // Quand — il ouvre la confirmation de suppression
    await user.click(boutonOuvrirConfirmation(container));
    expect(confirmationOuverte(container)).toBe(true);

    // Alors — aucune demande de suppression n'est envoyée
    expect(demandesSuppression(demandes).length - avantOuverture).toBe(
      RESULTAT_ATTENDU.demandesAOuverture,
    );
    expect(demandesSuppression(demandes)).toHaveLength(
      RESULTAT_ATTENDU.demandesAOuverture,
    );

    // Quand — il saisit son bon mot de passe puis « Annuler »
    const champMdp = champMotDePasseConfirmation(container);
    await user.clear(champMdp);
    await user.type(champMdp, MOT_DE_PASSE);
    expect(champMdp.value).toBe(MOT_DE_PASSE);

    const avantAnnuler = demandesSuppression(demandes).length;
    await user.click(boutonAnnuler(container));

    // Alors — confirmation fermée, page du compte, toujours connecté
    expect(confirmationOuverte(container)).toBe(false);

    const sessionApres = lireSessionCourante();
    expect(sessionApres.connecte).toBe(true);
    expect(sessionApres.identifiant).toBe(RESULTAT_ATTENDU.compteAffiche);

    const pageCompteVisible =
      (document.body.textContent ?? "").includes(IDENTIFIANT) ||
      screen.queryByText(IDENTIFIANT) !== null ||
      screen.queryByDisplayValue(IDENTIFIANT) !== null;
    expect(pageCompteVisible).toBe(true);

    // Et — aucune demande de suppression après « Annuler »
    expect(demandesSuppression(demandes).length - avantAnnuler).toBe(
      RESULTAT_ATTENDU.demandesApresAnnuler,
    );
    expect(demandesSuppression(demandes)).toHaveLength(0);
  });
});
