/**
 * CASE-AUTH-73 — Identifiant en lecture seule dans le compte
 * (SPEC-AUTH-01 AC-10, cas limite 8).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `ProfilePage` (WEB-PG-014) + `ProfileForm` (WEB-FT-007) ;
 * session connectée (WEB-STO-002).
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfileForm } from "../../../src/components/features/profile/profile-form.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

/** Données CASE-AUTH-73. */
const IDENTIFIANT = "julien@exemple.re";

const MOTIF_ACTION_MODIFIER_IDENTIFIANT =
  /modifier.*(identifiant|e-?mail|adresse)|changer.*(identifiant|e-?mail|adresse)|éditer.*(identifiant|e-?mail)/i;

/**
 * Indique si un contrôle de formulaire est modifiable par l'utilisateur.
 */
function estChampModifiable(element: HTMLElement): boolean {
  if (element instanceof HTMLInputElement) {
    if (element.type === "hidden") {
      return false;
    }
    return !element.disabled && !element.readOnly;
  }
  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly;
  }
  if (element instanceof HTMLSelectElement) {
    return !element.disabled;
  }
  if (element.isContentEditable) {
    return true;
  }
  return false;
}

/**
 * Champs (y compris désactivés / lecture seule) dont la valeur est l'identifiant.
 */
function champsContenantIdentifiant(
  conteneur: HTMLElement | Document = document,
): HTMLElement[] {
  const racine = conteneur instanceof Document ? conteneur.body : conteneur;
  const selecteurs =
    "input, textarea, select, [contenteditable='true'], [role='textbox'], [role='searchbox']";
  return Array.from(racine.querySelectorAll<HTMLElement>(selecteurs)).filter(
    (element) => {
      const valeur =
        element instanceof HTMLInputElement ||
        element instanceof HTMLTextAreaElement ||
        element instanceof HTMLSelectElement
          ? element.value
          : (element.textContent ?? "");
      return valeur.trim() === IDENTIFIANT;
    },
  );
}

/**
 * Boutons et liens qui proposent de modifier l'identifiant.
 */
function actionsModifierIdentifiant(
  conteneur: HTMLElement | Document = document,
): HTMLElement[] {
  const query = conteneur instanceof Document ? screen : within(conteneur);
  const boutons = query.queryAllByRole("button");
  const liens = query.queryAllByRole("link");
  return [...boutons, ...liens].filter((action) =>
    MOTIF_ACTION_MODIFIER_IDENTIFIANT.test(
      `${action.textContent ?? ""} ${action.getAttribute("aria-label") ?? ""} ${action.getAttribute("title") ?? ""}`,
    ),
  );
}

describe("CASE-AUTH-73 — identifiant en lecture seule dans le compte", () => {
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn((entree: RequestInfo | URL) => {
      const url =
        typeof entree === "string"
          ? entree
          : entree instanceof URL
            ? entree.href
            : entree.url;

      if (url.includes("/api/session")) {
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

      if (url.includes("/api/moi/profil") || url.includes("/api/moi/")) {
        return Promise.resolve(
          new Response(
            JSON.stringify({
              consentement: true,
              age: null,
              poids: null,
              taille: null,
              vma: null,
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
    });
  });

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_73_identifiant_en_lecture_seule_dans_le_compte", () => {
    // Étant donné / Quand — page du compte (WEB-PG-014)
    const { unmount } = render(<ProfilePage />);

    // Alors — identifiant affiché (une page vide ne prouverait rien)
    expect(screen.getByText(IDENTIFIANT)).toBeTruthy();

    // Et — aucun champ modifiable ne contient l'identifiant
    // (tous les champs sont inspectés, y compris disabled / readOnly)
    const champsCompte = champsContenantIdentifiant();
    expect(champsCompte.filter(estChampModifiable)).toHaveLength(0);

    // Et — aucune action ne propose de le modifier
    expect(actionsModifierIdentifiant()).toHaveLength(0);

    unmount();

    // Quand — formulaire de modification du profil (WEB-FT-007, 2ᵉ écran)
    render(<ProfileForm />);

    // Alors — aucun champ du formulaire profil ne permet de modifier l'identifiant
    const champsProfil = champsContenantIdentifiant();
    expect(champsProfil.filter(estChampModifiable)).toHaveLength(0);
    expect(actionsModifierIdentifiant()).toHaveLength(0);
  });
});
