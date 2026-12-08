/**
 * CASE-AUTH-31 — Politique de confidentialité à l'inscription et depuis le compte
 * (SPEC-AUTH-05 AC-5, REQ-018).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Inscription : `RegistrationForm` (WEB-FT-002) étape consentement 3/4
 * (ECR-CPT-01) → `legal-documents` (WEB-FT-040) ; retour sans recreer le
 * formulaire. Compte : `ProfilePage` (WEB-PG-014). Version lue depuis
 * `shared/` (SHD-CST-003), sans la recopier.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { VERSION_POLITIQUE_EN_VIGUEUR } from "@meteosport/shared/constants/role.constants.js";

import { RegistrationForm } from "../../../src/components/features/auth/registration-form.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import {
  creerConsentement,
  creerProfil,
  creerSessionOuverte,
} from "../../helpers/compte.fixture.js";

/** Données CASE-AUTH-31. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";

/**
 * Conteneur de la politique ouverte (WEB-FT-040), distinct des CGU.
 */
function conteneurPolitiqueOuverte(): HTMLElement {
  const dialog =
    screen.queryByRole("dialog", {
      name: /politique de confidentialité|confidentialité/i,
    }) ??
    screen.queryByRole("document", {
      name: /politique de confidentialité|confidentialité/i,
    });
  if (dialog) {
    return dialog;
  }

  const region =
    screen.queryByRole("region", {
      name: /politique de confidentialité|confidentialité/i,
    }) ??
    screen.queryByLabelText(/politique de confidentialité|confidentialité/i) ??
    screen.queryByTestId("legal-documents-politique");
  if (region) {
    return region;
  }

  throw new Error(
    "Conteneur de la politique ouvert introuvable (WEB-FT-040 legal-documents)",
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

function caseAttestation(): HTMLElement {
  const caseCoche =
    screen.queryByRole("checkbox", { name: /15\s*ans|atteste/i }) ??
    screen.queryByLabelText(/15\s*ans|atteste/i);
  expect(caseCoche, "case attestation attendue").toBeTruthy();
  return caseCoche!;
}

function caseAcceptationCgu(): HTMLElement {
  const caseCoche =
    screen.queryByRole("checkbox", {
      name: /accepte.*(cgu|conditions)|conditions d'utilisation/i,
    }) ?? screen.queryByLabelText(/accepte.*(cgu|conditions)|j'accepte/i);
  expect(caseCoche, "case acceptation CGU attendue").toBeTruthy();
  return caseCoche!;
}

function choixConsentement(): HTMLInputElement[] {
  const radios = screen.queryAllByRole<HTMLInputElement>("radio");
  expect(
    radios,
    "les deux choix de consentement (accepter / refuser) sont attendus",
  ).toHaveLength(2);
  return radios;
}

function nombreChoixCoches(radios: readonly HTMLInputElement[]): number {
  return radios.filter((radio) => radio.checked).length;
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
 * Remplit les étapes 1–2 et arrive à l'étape consentement sans choisir.
 */
async function arriverEtapeConsentementSansChoix(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await user.type(champIdentifiant(), IDENTIFIANT);
  await user.type(champMotDePasse(), MOT_DE_PASSE);
  await allerEtapeSuivante(user);

  const attestation = caseAttestation();
  if (!(attestation as HTMLInputElement).checked) {
    await user.click(attestation);
  }
  const acceptation = caseAcceptationCgu();
  if (!(acceptation as HTMLInputElement).checked) {
    await user.click(acceptation);
  }
  await allerEtapeSuivante(user);

  expect(nombreChoixCoches(choixConsentement())).toBe(0);
}

function assertPolitiqueEtPasCgu(conteneur: HTMLElement): void {
  expect((conteneur.textContent ?? "").trim().length).toBeGreaterThan(0);

  const titrePolitique =
    within(conteneur).queryByRole("heading", {
      name: /politique de confidentialité/i,
    }) ?? within(conteneur).queryByText(/politique de confidentialité/i);
  expect(titrePolitique, "document affiché = politique").toBeTruthy();

  expect(
    within(conteneur).queryByRole("heading", {
      name: /conditions d'utilisation|\bcgu\b/i,
    }),
  ).toBeNull();
}

function assertVersionSharedAffichee(conteneur: HTMLElement): void {
  const versionShared = VERSION_POLITIQUE_EN_VIGUEUR;
  expect(
    typeof versionShared === "string" || typeof versionShared === "number",
    "VERSION_POLITIQUE_EN_VIGUEUR doit être définie dans shared (SHD-CST-003)",
  ).toBe(true);

  const motifVersion = new RegExp(
    String(versionShared).replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  expect(
    within(conteneur).getByText(motifVersion),
    "la version affichée doit être celle de shared/",
  ).toBeTruthy();
}

/**
 * Double HTTP pour la page compte uniquement (session connectée).
 * Ne pas l'installer pendant l'inscription : le CASE exige un visiteur
 * sans session (SPEC-AUTH-05 AC-5 / parcours inscription).
 */
function installerFetchCompteConnecte(): typeof fetch {
  const fetchOriginal = globalThis.fetch;
  globalThis.fetch = vi.fn((entree: RequestInfo | URL) => {
    const url =
      typeof entree === "string"
        ? entree
        : entree instanceof URL
          ? entree.href
          : entree.url;

    const json = (corps: unknown): Response =>
      new Response(JSON.stringify(corps), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    if (url.includes("/api/session")) {
      return Promise.resolve(json(creerSessionOuverte(IDENTIFIANT)));
    }
    if (url.includes("/api/moi/profil")) {
      return Promise.resolve(json(creerProfil({ consentementActif: false })));
    }
    if (url.includes("/api/moi/consentement")) {
      return Promise.resolve(json(creerConsentement("non_accorde")));
    }

    return Promise.resolve(
      new Response(JSON.stringify({}), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );
  });
  return fetchOriginal;
}

describe("CASE-AUTH-31 — politique consultable inscription et compte", () => {
  let fetchOriginal: typeof fetch | undefined;

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
    if (fetchOriginal !== undefined) {
      globalThis.fetch = fetchOriginal;
      fetchOriginal = undefined;
    }
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_31_politique_consultable_inscription_et_compte", async () => {
    const user = userEvent.setup();

    // ——— À l'inscription ———
    // Étant donné — visiteur sans session à l'étape consentement (3/4)
    sessionStore.reinitialiser?.();
    render(<RegistrationForm />);
    await arriverEtapeConsentementSansChoix(user);

    // Quand — il ouvre la politique de confidentialité (WEB-FT-040)
    const boutonOuvrirInscription =
      screen.queryByRole("button", {
        name: /politique de confidentialité|lire la politique|consulter la politique/i,
      }) ??
      screen.queryByRole("link", {
        name: /politique de confidentialité|confidentialité/i,
      });
    expect(
      boutonOuvrirInscription,
      "accès à la politique proposé à l'étape consentement",
    ).toBeTruthy();
    await user.click(boutonOuvrirInscription!);

    // Alors — politique en vigueur sans demander de connexion
    const politiqueInscription = conteneurPolitiqueOuverte();
    assertPolitiqueEtPasCgu(politiqueInscription);
    assertVersionSharedAffichee(politiqueInscription);
    expect(
      screen.queryByRole("form", { name: /connexion/i }) ??
        screen.queryByRole("button", { name: /^se connecter$/i }),
    ).toBeNull();

    // Quand — retour via le bouton proposé (sans recréer le formulaire)
    const boutonRetour =
      screen.queryByRole("button", {
        name: /revenir à l'inscription|retour.*inscription/i,
      }) ??
      within(politiqueInscription).queryByRole("button", {
        name: /revenir|retour/i,
      });
    expect(
      boutonRetour,
      "bouton « Revenir à l'inscription » (WEB-FT-040)",
    ).toBeTruthy();
    await user.click(boutonRetour!);

    // Alors — étape consentement, toujours sans choix coché
    expect(nombreChoixCoches(choixConsentement())).toBe(0);

    // Et — attestation et CGU conservées (revenir à l'étape 2)
    const boutonPrecedentVersCgu =
      screen.queryByRole("button", {
        name: /précédent|étape précédente|âge et conditions|cgu/i,
      }) ?? screen.queryByRole("button", { name: /^←/ });
    expect(
      boutonPrecedentVersCgu,
      "contrôle de retour à l'étape CGU attendu",
    ).toBeTruthy();
    await user.click(boutonPrecedentVersCgu!);

    expect(caseAttestation()).toBeChecked();
    expect(caseAcceptationCgu()).toBeChecked();

    // Et — identifiant et mot de passe conservés (étape 1)
    const boutonPrecedentVersIdentifiants =
      screen.queryByRole("button", {
        name: /précédent|étape précédente|étape 1|identifiants/i,
      }) ??
      screen.queryByRole("link", {
        name: /précédent|étape précédente|étape 1|identifiants/i,
      }) ??
      screen.queryByRole("button", { name: /^←/ });
    expect(
      boutonPrecedentVersIdentifiants,
      "contrôle de retour à la 1ʳᵉ étape attendu",
    ).toBeTruthy();
    await user.click(boutonPrecedentVersIdentifiants!);

    expect(champIdentifiant()).toHaveValue(IDENTIFIANT);
    expect(champMotDePasse()).toHaveValue(MOT_DE_PASSE);

    cleanup();

    // ——— Depuis le compte ———
    // Étant donné — julien@exemple.re connecté sur la page du compte
    fetchOriginal = installerFetchCompteConnecte();
    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });
    render(<ProfilePage />);

    // Quand — il ouvre la politique de confidentialité
    const boutonOuvrirCompte =
      screen.queryByRole("button", {
        name: /politique de confidentialité|lire la politique|consulter la politique/i,
      }) ??
      screen.queryByRole("link", {
        name: /politique de confidentialité|confidentialité/i,
      });
    expect(
      boutonOuvrirCompte,
      "un accès à la politique doit être proposé sur la page du compte",
    ).toBeTruthy();
    await user.click(boutonOuvrirCompte!);

    // Alors — politique en vigueur (pas les CGU), même version shared/
    const politiqueCompte = conteneurPolitiqueOuverte();
    assertPolitiqueEtPasCgu(politiqueCompte);
    assertVersionSharedAffichee(politiqueCompte);
  });
});
