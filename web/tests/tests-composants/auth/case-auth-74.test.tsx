/**
 * CASE-AUTH-74 — Retour à la connexion sans session valide
 * (SPEC-AUTH-02 AC-6 interface, P-14 ; cas limites 2 et 3 ; R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * Routeur + client HTTP de l'app ; réponses serveur et rechargement simulés.
 * - `AuthGuardLayout` ← WEB-LAY-004 (`signature-web-src.md`)
 * - `LoginPage` ← WEB-PG-001 ; `ProfilePage` ← WEB-PG-014
 * - `sessionStore` ← WEB-STO-002 ; hooks session/profil ← WEB-HK-002 / WEB-HK-004
 * - purge/redirection sur 401 ← WEB-LIB-003 / WEB-SVC-003 (ADR-006), sans
 *   appeler la purge directement depuis le test
 */
import { cleanup, render, screen, waitFor, act } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthGuardLayout } from "../../../src/layouts/auth-guard-layout.js";
import { LoginPage } from "../../../src/pages/login-page.js";
import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import {
  creerProfil,
  creerSessionOuverte,
} from "../../helpers/compte.fixture.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const VMA_JULIEN = 17.3;

const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Lagon-2027";
const VMA_SARAH = 12.6;

const CHEMIN_PROFIL_UI = "/profil";
const CHEMIN_CONNEXION_UI = "/connexion";
const CHEMIN_INSCRIPTION_UI = "/inscription";

type ModeSession = "anonyme" | "julien" | "sarah";

type ControleFetch = {
  modeSession: ModeSession;
  demandesProfil: number;
  reponsesProfilJulien: number;
  /**
   * Prochaine (ou suivantes) GET /api/moi/profil → 401 session invalide.
   * GET /api/session reste à `modeSession` (jamais 401, signatures ADR-006).
   */
  profilSessionInvalide: boolean;
  /** Promesse retardée pour le profil de Sarah (null = immédiat). */
  profilSarahDiffere: Promise<Response> | null;
  resolveProfilSarah: ((reponse: Response) => void) | null;
};

const MARQUEURS_JULIEN = Object.freeze([
  IDENTIFIANT_JULIEN,
  "17.3",
  "17,3",
  String(VMA_JULIEN),
] as const);

function texteVisibleContientJulien(): boolean {
  const texte = document.body.textContent ?? "";
  return MARQUEURS_JULIEN.some((marqueur) => texte.includes(marqueur));
}

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") {
    return entree;
  }
  if (entree instanceof URL) {
    return entree.href;
  }
  return entree.url;
}

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function reponseSession(mode: ModeSession): Response {
  if (mode === "anonyme") {
    return reponseJson({ connecte: false, identifiant: null, roles: [] });
  }
  return reponseJson(
    creerSessionOuverte(
      mode === "sarah" ? IDENTIFIANT_SARAH : IDENTIFIANT_JULIEN,
    ),
  );
}

/** Corps `GET /api/moi/profil` conforme au contrat (consentement actif). */
function reponseProfil(mode: ModeSession): Response {
  return reponseJson(
    creerProfil({
      consentementActif: true,
      vma: mode === "sarah" ? VMA_SARAH : VMA_JULIEN,
    }),
  );
}

function monterApplication(entreeInitiale: string): void {
  render(
    <MemoryRouter initialEntries={[entreeInitiale]}>
      <Routes>
        <Route element={<AuthGuardLayout />}>
          <Route path={CHEMIN_PROFIL_UI} element={<ProfilePage />} />
        </Route>
        <Route path={CHEMIN_CONNEXION_UI} element={<LoginPage />} />
        <Route
          path={CHEMIN_INSCRIPTION_UI}
          element={<main aria-label="Inscription">Inscription</main>}
        />
      </Routes>
    </MemoryRouter>,
  );
}

function ecranConnexionVisible(): boolean {
  return (
    screen.queryByRole("heading", { name: /connexion|se connecter/i }) !==
      null ||
    screen.queryByLabelText(/identifiant|e-?mail|adresse/i) !== null ||
    screen.queryByRole("button", { name: /se connecter|connexion/i }) !== null
  );
}

function lienInscriptionPresent(): boolean {
  const lien =
    screen.queryByRole("link", {
      name: /inscription|créer.*compte|s'inscrire/i,
    }) ?? screen.queryByRole("link", { name: /inscrire/i });
  if (!lien) {
    return false;
  }
  const href = lien.getAttribute("href") ?? "";
  return href.includes("inscription") || href.includes("register");
}

describe("CASE-AUTH-74 — retour connexion sans session valide", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;
  let urlRechargement: string | null;
  let assignSpy: ReturnType<typeof vi.fn>;
  let replaceSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    controle = {
      modeSession: "anonyme",
      demandesProfil: 0,
      reponsesProfilJulien: 0,
      profilSessionInvalide: false,
      profilSarahDiffere: null,
      resolveProfilSarah: null,
    };
    urlRechargement = null;
    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: false,
      identifiant: null,
      roles: [],
    });

    assignSpy = vi.fn((cible: string) => {
      urlRechargement = String(cible);
    });
    replaceSpy = vi.fn((cible: string) => {
      urlRechargement = String(cible);
    });
    vi.stubGlobal("location", {
      ...window.location,
      assign: assignSpy,
      replace: replaceSpy,
      href: "http://localhost/",
      pathname: "/",
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      async (entree: RequestInfo | URL, init?: RequestInit) => {
        const url = urlDepuisEntree(entree);
        const method = (init?.method ?? "GET").toUpperCase();

        if (url.includes("/api/session") && method === "GET") {
          return reponseSession(controle.modeSession);
        }

        if (url.includes("/api/auth/connexion") && method === "POST") {
          const corps = (
            typeof init?.body === "string" ? JSON.parse(init.body) : {}
          ) as Record<string, unknown>;
          const identifiant = enTexte(corps.identifiant ?? "");
          if (identifiant === IDENTIFIANT_SARAH) {
            controle.modeSession = "sarah";
            sessionStore.definirSession?.({
              connecte: true,
              identifiant: IDENTIFIANT_SARAH,
              roles: [ROLE_UTILISATEUR],
            });
            return reponseJson(creerSessionOuverte(IDENTIFIANT_SARAH));
          }
          controle.modeSession = "julien";
          sessionStore.definirSession?.({
            connecte: true,
            identifiant: IDENTIFIANT_JULIEN,
            roles: [ROLE_UTILISATEUR],
          });
          return reponseJson(creerSessionOuverte(IDENTIFIANT_JULIEN));
        }

        if (url.includes("/api/auth/deconnexion") && method === "POST") {
          controle.modeSession = "anonyme";
          sessionStore.definirSession?.({
            connecte: false,
            identifiant: null,
            roles: [],
          });
          return reponseJson({ message: "Vous êtes déconnecté." });
        }

        if (url.includes("/api/moi/profil") && method === "GET") {
          controle.demandesProfil += 1;

          if (controle.profilSessionInvalide) {
            // Session invalide côté serveur — sans appeler la déconnexion UI
            return reponseJson({ message: "Session invalide" }, 401);
          }

          if (controle.modeSession === "sarah") {
            if (controle.profilSarahDiffere) {
              return controle.profilSarahDiffere;
            }
            return reponseProfil("sarah");
          }

          if (controle.modeSession === "julien") {
            controle.reponsesProfilJulien += 1;
            return reponseProfil("julien");
          }

          // Anonyme : ne devrait pas être appelé (garde)
          return reponseJson({ message: "Non authentifié" }, 401);
        }

        return reponseJson({});
      },
    );
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    sessionStore.reinitialiser?.();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_74_retour_connexion_sans_session_valide", async () => {
    const user = userEvent.setup();

    // ——— 1. Aucune session ———
    controle.modeSession = "anonyme";
    controle.demandesProfil = 0;
    monterApplication(CHEMIN_PROFIL_UI);

    await waitFor(() => {
      expect(ecranConnexionVisible(), "écran de connexion (visiteur)").toBe(
        true,
      );
    });
    expect(lienInscriptionPresent(), "lien vers l'inscription").toBe(true);
    expect(
      controle.demandesProfil,
      "aucune demande de profil sans session",
    ).toBe(0);
    expect(texteVisibleContientJulien()).toBe(false);

    cleanup();

    // ——— 2. Après une déconnexion ———
    controle.modeSession = "julien";
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: IDENTIFIANT_JULIEN,
      roles: [ROLE_UTILISATEUR],
    });
    monterApplication(CHEMIN_PROFIL_UI);

    await waitFor(() => {
      expect(
        texteVisibleContientJulien(),
        "profil Julien avant déconnexion",
      ).toBe(true);
    });
    expect(screen.getByText(/17[,.]3/)).toBeTruthy();

    const boutonDeconnexion = screen.getByRole("button", {
      name: /se déconnecter|déconnexion/i,
    });
    await user.click(boutonDeconnexion);

    await waitFor(() => {
      expect(controle.modeSession).toBe("anonyme");
    });

    // Puis ouvre l'adresse du profil → écran de connexion, profil invisible
    cleanup();
    controle.modeSession = "anonyme";
    sessionStore.definirSession?.({
      connecte: false,
      identifiant: null,
      roles: [],
    });
    monterApplication(CHEMIN_PROFIL_UI);

    await waitFor(() => {
      expect(
        ecranConnexionVisible(),
        "connexion après déconnexion + /profil",
      ).toBe(true);
    });
    expect(
      texteVisibleContientJulien(),
      "profil Julien invisible après déconnexion",
    ).toBe(false);

    cleanup();

    // ——— 3. Après une expiration ———
    controle.modeSession = "julien";
    controle.profilSessionInvalide = false;
    urlRechargement = null;
    assignSpy.mockClear();
    replaceSpy.mockClear();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: IDENTIFIANT_JULIEN,
      roles: [ROLE_UTILISATEUR],
    });
    monterApplication(CHEMIN_PROFIL_UI);

    await waitFor(() => {
      expect(
        texteVisibleContientJulien(),
        "profil Julien avant expiration",
      ).toBe(true);
    });

    // Demande de profil → session plus valide (401), sans déconnexion UI
    // GET /api/session reste « julien » jusqu'au traitement du 401 (jamais 401)
    controle.profilSessionInvalide = true;
    const demandesAvantExpire = controle.demandesProfil;
    const boutonRechargerProfil =
      screen.queryByRole("button", {
        name: /actualiser|rafraîchir|recharger|profil/i,
      }) ?? null;
    if (boutonRechargerProfil) {
      await user.click(boutonRechargerProfil);
    } else {
      // Remonte le profil en gardant la session client « connectée » jusqu'au 401
      cleanup();
      sessionStore.definirSession?.({
        connecte: true,
        identifiant: IDENTIFIANT_JULIEN,
        roles: [ROLE_UTILISATEUR],
      });
      monterApplication(CHEMIN_PROFIL_UI);
    }

    await waitFor(() => {
      expect(
        controle.demandesProfil,
        "au moins une GET profil après expiration simulée",
      ).toBeGreaterThan(demandesAvantExpire);
    });

    await waitFor(() => {
      const rechargementDemande =
        urlRechargement !== null ||
        assignSpy.mock.calls.length > 0 ||
        replaceSpy.mock.calls.length > 0;
      expect(
        rechargementDemande,
        "rechargement vers la connexion demandé après 401 profil",
      ).toBe(true);
    });

    // Remonte l'application comme le ferait le navigateur après rechargement
    cleanup();
    controle.modeSession = "anonyme";
    controle.profilSessionInvalide = false;
    sessionStore.definirSession?.({
      connecte: false,
      identifiant: null,
      roles: [],
    });
    // Affectée par les espions `location` : le contrôle de flux ne le voit pas.
    const urlLue = urlRechargement as string | null;
    const cibleBrute =
      urlLue && /connexion/i.test(urlLue)
        ? urlLue.replace(/^https?:\/\/[^/]+/, "")
        : CHEMIN_CONNEXION_UI;
    const cible = cibleBrute.startsWith("/") ? cibleBrute : CHEMIN_CONNEXION_UI;
    monterApplication(cible);

    await waitFor(() => {
      expect(ecranConnexionVisible()).toBe(true);
    });
    expect(
      screen.queryByText(/session expir/i) ?? screen.queryByText(/reconnect/i),
      "invite à se reconnecter (WEB-CST-002, formulation non figée)",
    ).toBeTruthy();
    expect(texteVisibleContientJulien()).toBe(false);

    // Sarah se connecte ; réponse profil retardée
    let resolveSarah!: (reponse: Response) => void;
    controle.profilSarahDiffere = new Promise<Response>((resolve) => {
      resolveSarah = resolve;
    });
    controle.resolveProfilSarah = resolveSarah;

    const champIdentifiant =
      screen.queryByLabelText(/identifiant|e-?mail|adresse/i) ??
      screen.queryByRole("textbox", { name: /identifiant|e-?mail|adresse/i });
    expect(champIdentifiant).toBeTruthy();
    await user.clear(champIdentifiant!);
    await user.type(champIdentifiant!, IDENTIFIANT_SARAH);

    const champMotDePasse =
      screen.queryByLabelText(/^mot de passe$/i) ??
      screen.queryByPlaceholderText(/mot de passe/i);
    expect(champMotDePasse).toBeTruthy();
    await user.type(champMotDePasse!, MDP_SARAH);

    await user.click(
      screen.getByRole("button", { name: /se connecter|connexion/i }),
    );

    await waitFor(() => {
      expect(controle.modeSession).toBe("sarah");
    });

    cleanup();
    monterApplication(CHEMIN_PROFIL_UI);

    // Pendant l'attente : aucune donnée de Julien
    await act(async () => {
      await Promise.resolve();
    });
    expect(
      texteVisibleContientJulien(),
      "Julien invisible pendant l'attente Sarah",
    ).toBe(false);
    expect(screen.queryByText(/12[,.]6/)).toBeNull();

    // eslint-disable-next-line @typescript-eslint/require-await -- act async : vide les promesses en attente (React)
    await act(async () => {
      resolveSarah(reponseProfil("sarah"));
    });

    await waitFor(() => {
      expect(screen.getByText(/12[,.]6/)).toBeTruthy();
    });
    expect(
      texteVisibleContientJulien(),
      "Julien invisible après réponse Sarah",
    ).toBe(false);
  });
});
