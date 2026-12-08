/**
 * CASE-AUTH-75 — Champs du profil selon le consentement
 * (SPEC-AUTH-05 AC-6 interface, cas limites 2 et 8, REQ-018, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `ProfilePage` (WEB-PG-014) + `ProfileForm` (WEB-FT-007) /
 * `ConsentForm` (WEB-FT-006) ; réponses `/api/moi/…` simulées (WEB-API-002).
 * Refus serveur hors portée (`CASE-AUTH-28`).
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

/** Données CASE-AUTH-75. */
import {
  creerConsentement,
  creerProfil,
  creerSessionOuverte,
} from "../../helpers/compte.fixture.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const IDENTIFIANT = "julien@exemple.re";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

const PROFIL_VALEURS = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

const CHAMPS_PROFIL = Object.freeze([
  Object.freeze({ name: "age", libelle: /âge|age/i, valeur: "35" }),
  Object.freeze({ name: "poids", libelle: /poids/i, valeur: "70" }),
  Object.freeze({ name: "taille", libelle: /taille/i, valeur: "175" }),
  Object.freeze({ name: "vma", libelle: /vma/i, valeur: "14" }),
] as const);

type DemandeCapturee = {
  url: string;
  method: string;
  corps: string;
};

type EtatSimule = {
  consentement: boolean;
  age: number | null;
  poids: number | null;
  taille: number | null;
  vma: number | null;
};

/** Corps `GET /api/moi/profil` conforme au contrat, d'après l'état simulé. */
function corpsProfil(etat: EtatSimule): unknown {
  return creerProfil({
    consentementActif: etat.consentement,
    age: etat.age,
    poids: etat.poids,
    taille: etat.taille,
    vma: etat.vma,
  });
}

/** Corps `GET /api/moi/consentement` conforme au contrat. */
function corpsConsentement(etat: EtatSimule): unknown {
  return creerConsentement(etat.consentement ? "accorde" : "non_accorde");
}

function champParLibelle(libelle: RegExp): HTMLElement | null {
  return (
    screen.queryByLabelText(libelle) ??
    screen.queryByRole("spinbutton", { name: libelle }) ??
    screen.queryByRole("textbox", { name: libelle })
  );
}

function estChampDisponible(element: HTMLElement | null): boolean {
  if (element === null) {
    return false;
  }
  if (element instanceof HTMLInputElement) {
    return !element.disabled && !element.readOnly && element.type !== "hidden";
  }
  if (element instanceof HTMLTextAreaElement) {
    return !element.disabled && !element.readOnly;
  }
  if (element instanceof HTMLSelectElement) {
    return !element.disabled;
  }
  return element.getAttribute("aria-disabled") !== "true";
}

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

function champModifiable(libelle: RegExp): HTMLElement {
  const champ = champParLibelle(libelle);
  expect(champ, `champ « ${libelle} » attendu`).toBeTruthy();
  expect(
    estChampDisponible(champ),
    `champ « ${libelle} » doit être modifiable`,
  ).toBe(true);
  return champ!;
}

function demandesRetrait(
  demandes: readonly DemandeCapturee[],
): DemandeCapturee[] {
  return demandes.filter(
    (d) => d.url.includes(CHEMIN_CONSENTEMENT) && d.method === "DELETE",
  );
}

describe("CASE-AUTH-75 — champs du profil selon le consentement", () => {
  const demandes: DemandeCapturee[] = [];
  let etat: EtatSimule;
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    demandes.length = 0;
    // Consentement de Julien : refusé à l'inscription
    etat = {
      consentement: false,
      age: null,
      poids: null,
      taille: null,
      vma: null,
    };

    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });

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

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          return Promise.resolve(
            new Response(JSON.stringify(creerSessionOuverte(IDENTIFIANT)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_CONSENTEMENT) && method === "GET") {
          return Promise.resolve(
            new Response(JSON.stringify(corpsConsentement(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_CONSENTEMENT) && method === "PUT") {
          // Réponse simulée : accord accepté
          etat.consentement = true;
          return Promise.resolve(
            new Response(JSON.stringify(creerConsentement("accorde")), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_CONSENTEMENT) && method === "DELETE") {
          etat.consentement = false;
          etat.age = null;
          etat.poids = null;
          etat.taille = null;
          etat.vma = null;
          return Promise.resolve(
            new Response(JSON.stringify(creerConsentement("retire")), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "GET") {
          return Promise.resolve(
            new Response(JSON.stringify(corpsProfil(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "PUT") {
          // Réponse simulée : enregistrement / effacement acceptés
          let parse: Record<string, unknown> = {};
          try {
            parse = JSON.parse(corps) as Record<string, unknown>;
          } catch {
            parse = {};
          }
          for (const cle of ["age", "poids", "taille", "vma"] as const) {
            if (Object.hasOwn(parse, cle)) {
              const valeur = parse[cle];
              etat[cle] =
                valeur === null || valeur === undefined || valeur === ""
                  ? null
                  : Number(valeur);
            }
          }
          return Promise.resolve(
            new Response(JSON.stringify(corpsProfil(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes("/api/moi/")) {
          return Promise.resolve(
            new Response(JSON.stringify(corpsProfil(etat)), {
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

  it("test_CASE_AUTH_75_champs_du_profil_selon_le_consentement", async () => {
    const user = userEvent.setup();

    // Étant donné / Quand — julien connecté, consentement refusé, ouvre son profil
    render(<ProfilePage />);

    await waitFor(() => {
      expect(
        screen.queryByText(IDENTIFIANT) ??
          screen.queryByRole("button", {
            name: /donne?r? mon consentement|consentement/i,
          }),
      ).toBeTruthy();
    });

    // Alors — aucun des quatre champs n'est disponible (0 sur 4)
    for (const champ of CHAMPS_PROFIL) {
      expect(
        estChampDisponible(champParLibelle(champ.libelle)),
        `sans consentement, « ${champ.name} » doit être masqué ou désactivé`,
      ).toBe(false);
    }

    // Et — message invitant à donner son consentement
    const messageInvitation =
      screen.queryByRole("alert") ??
      screen.queryByRole("status") ??
      screen.queryByText(
        /donne?r?.*(consentement|accord)|consentement.*(requis|nécessaire|obligatoire)|invite.*consent/i,
      );
    expect(
      messageInvitation,
      "un message doit inviter à donner son consentement",
    ).toBeTruthy();

    // Quand — il donne son consentement depuis cet écran (action UI, pas d'état forcé)
    const boutonConsentement =
      screen.queryByRole("button", {
        name: /donne?r? mon consentement|accorder|accepter.*consentement/i,
      }) ??
      screen.queryByRole("link", {
        name: /donne?r? mon consentement|consentement/i,
      });
    expect(
      boutonConsentement,
      "action d'accord proposée à l'écran",
    ).toBeTruthy();
    await user.click(boutonConsentement!);

    // Confirmation éventuelle du geste d'accord (case / radio / bouton valider)
    const caseAccord =
      screen.queryByRole("checkbox", {
        name: /consentement|accorde|accepte|données de forme/i,
      }) ??
      screen.queryByRole("radio", {
        name: /accorde|accepte|oui|données/i,
      });
    if (caseAccord && !(caseAccord as HTMLInputElement).checked) {
      await user.click(caseAccord);
    }
    const boutonConfirmer =
      screen.queryByRole("button", {
        name: /confirmer|enregistrer|valider|accorder|donne?r? mon consentement/i,
      }) ?? screen.queryByRole("button", { name: /envoyer|soumettre/i });
    if (
      boutonConfirmer &&
      boutonConfirmer !== boutonConsentement &&
      !(boutonConfirmer as HTMLButtonElement).disabled
    ) {
      await user.click(boutonConfirmer);
    }

    await waitFor(() => {
      expect(etat.consentement).toBe(true);
    });

    // Alors — les quatre champs sont modifiables (4 sur 4)
    for (const champ of CHAMPS_PROFIL) {
      champModifiable(champ.libelle);
    }

    // Quand — il enregistre 35 / 70 / 175 / 14
    for (const champ of CHAMPS_PROFIL) {
      const element = champModifiable(champ.libelle);
      await user.clear(element);
      await user.type(element, champ.valeur);
    }

    const boutonEnregistrer =
      screen.queryByRole("button", {
        name: /enregistrer|sauvegarder|valider|mettre à jour/i,
      }) ?? screen.queryByRole("button", { name: /sauver/i });
    expect(
      boutonEnregistrer,
      "bouton d'enregistrement du profil attendu",
    ).toBeTruthy();
    await user.click(boutonEnregistrer!);

    await waitFor(() => {
      expect(etat.age).toBe(PROFIL_VALEURS.age);
      expect(etat.poids).toBe(PROFIL_VALEURS.poids);
      expect(etat.taille).toBe(PROFIL_VALEURS.taille);
      expect(etat.vma).toBe(PROFIL_VALEURS.vma);
    });

    // Et — il efface ensuite ces quatre données
    for (const champ of CHAMPS_PROFIL) {
      const element = champModifiable(champ.libelle);
      await user.clear(element);
    }
    await user.click(boutonEnregistrer!);

    await waitFor(() => {
      expect(etat.age).toBeNull();
      expect(etat.poids).toBeNull();
      expect(etat.taille).toBeNull();
      expect(etat.vma).toBeNull();
    });

    // Alors — champs vides (0/4) et toujours modifiables (4/4)
    for (const champ of CHAMPS_PROFIL) {
      const element = champModifiable(champ.libelle);
      expect(
        estChampVide(element),
        `champ « ${champ.name} » doit être vide après effacement`,
      ).toBe(true);
    }

    // Et — aucune demande de retrait du consentement
    expect(demandesRetrait(demandes)).toHaveLength(0);
    expect(etat.consentement).toBe(true);
  });
});
