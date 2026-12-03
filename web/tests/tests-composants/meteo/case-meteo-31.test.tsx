/**
 * CASE-METEO-31 — Source en panne ou absence de connexion
 * (SPEC-METEO-06 AC-7, cas limites 7 et 8 ; REQ-103, REQ-109 ;
 * ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant : Vitest + Testing Library + jsdom ; vrai client HTTP
 * (WEB-SVC-003) avec réseau simulé ; même application sur 4 étapes ;
 * mobile 360 px.
 *
 * Frontière : vrai navigateur → ARCH-21 ; 502/504 → ADR-006 ;
 * session expirée → AUTH-74 ; contenu panne → METEO-27 ; noms →
 * METEO-30 ; dates/valeurs gardées → METEO-43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `ConnectivityLayout` ← WEB-LAY-001 (`signature-web-src.md`)
 * - `SpotPage` ← WEB-PG-012 ; `OfflineScreen` ← WEB-FT-036
 *   (`signature-web-components.md`)
 * - `FreshnessNotice` ← WEB-FT-024 ; `SpotForecast` ← WEB-FT-027
 * - `apiClient` ← WEB-SVC-003 ; `connectivityService` ← WEB-SVC-002
 *   (`signature-web-infra.md`)
 * - `useConnectivity` ← WEB-HK-006 (`signature-web-etat.md`)
 * - Libellés hors connexion ← WEB-CST-002 (`signature-web-fondations.md`)
 * - Route serveur `GET /api/spots/:id` ← SRV-CTL-007 ;
 *   `GET /api/sante` ← santé ADR-006
 */
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  LABEL_HORS_CONNEXION,
  LABEL_RECONNECTER,
  LABEL_REESSAYER,
} from "../../../src/constants/labels.constants.js";
import { OfflineScreen } from "../../../src/components/features/app-shell/offline-screen.js";
import { ConnectivityLayout } from "../../../src/layouts/connectivity-layout.js";
import { SpotPage } from "../../../src/pages/spot-page.js";
import { apiClient } from "../../../src/services/api-client.service.js";
import { connectivityService } from "../../../src/services/connectivity.service.js";
import { sessionStore } from "../../../src/stores/session.store.js";

const LARGEUR_MOBILE = 360;
const ID_SPOT = "spot-temoin";
const NOM_SPOT = "Spot Témoin";
const NOM_ZONE = "Côte Ouest";
const CHEMIN_SPOT = `/spots/${ID_SPOT}`;

type Etape = 1 | 2 | 3 | 4;

type ControleReseau = {
  etape: Etape;
  /** Si true, aucun fetch ne reçoit de réponse (échec de transport). */
  sansReponse: boolean;
};

function urlDepuisEntree(entree: RequestInfo | URL): string {
  if (typeof entree === "string") return entree;
  if (entree instanceof URL) return entree.href;
  return entree.url;
}

function reponseJson(corps: unknown, statut = 200): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: { "content-type": "application/json" },
  });
}

function fixerLargeurMobile(): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: LARGEUR_MOBILE,
  });
  window.dispatchEvent(new Event("resize"));
}

/** Corps spot — réponses 200 avec pannes dans le contenu (Données). */
function corpsSpotEtape(etape: 1 | 3 | 4): Record<string, unknown> {
  const base = Object.freeze({
    id: ID_SPOT,
    nom: NOM_SPOT,
    latitude: -21.1,
    longitude: 55.3,
    zoneId: "cote-ouest",
    nomZone: NOM_ZONE,
  });

  if (etape === 1) {
    return Object.freeze({
      ...base,
      previsions: Object.freeze({
        disponible: true,
        dateMiseAJour: "2027-01-15T07:00:00.000+04:00",
        temperatureC: 24,
        zone: NOM_ZONE,
      }),
      vigilances: Object.freeze({
        disponible: true,
        vigilanceMajeure: false,
        absenceConfirmee: true,
        zone: NOM_ZONE,
      }),
      donneesMarines: Object.freeze({
        disponible: false,
        indisponible: true,
        panne: true,
        message: `données marines du « ${NOM_SPOT} » indisponibles`,
        element: NOM_SPOT,
        typeDonnee: "marines",
      }),
    });
  }

  if (etape === 3) {
    return Object.freeze({
      ...base,
      previsions: Object.freeze({
        disponible: true,
        dateMiseAJour: "2027-01-15T07:30:00.000+04:00",
        temperatureC: 26,
        zone: NOM_ZONE,
      }),
      vigilances: Object.freeze({
        disponible: true,
        vigilanceMajeure: false,
        absenceConfirmee: true,
        zone: NOM_ZONE,
      }),
      donneesMarines: Object.freeze({
        disponible: false,
        indisponible: true,
        panne: true,
        message: `données marines du « ${NOM_SPOT} » indisponibles`,
        element: NOM_SPOT,
        typeDonnee: "marines",
      }),
    });
  }

  // Étape 4 : trois types en panne, sans donnée antérieure
  return Object.freeze({
    ...base,
    previsions: Object.freeze({
      disponible: false,
      indisponible: true,
      panne: true,
      message: `prévisions de « ${NOM_ZONE} » indisponibles pour « ${NOM_SPOT} »`,
      element: NOM_ZONE,
      typeDonnee: "prévisions",
    }),
    vigilances: Object.freeze({
      disponible: false,
      indisponible: true,
      panne: true,
      message: `vigilances de « ${NOM_ZONE} » indisponibles pour « ${NOM_SPOT} »`,
      element: NOM_ZONE,
      typeDonnee: "vigilances",
    }),
    donneesMarines: Object.freeze({
      disponible: false,
      indisponible: true,
      panne: true,
      message: `données marines du « ${NOM_SPOT} » indisponibles`,
      element: NOM_SPOT,
      typeDonnee: "marines",
    }),
  });
}

function ecranHorsConnexion(): HTMLElement | null {
  return (
    screen.queryByRole("heading", {
      name: new RegExp(LABEL_HORS_CONNEXION ?? "hors connexion|pas de connexion|reconnect", "i"),
    }) ??
    screen.queryByTestId("ecran-hors-connexion") ??
    screen.queryByLabelText(/hors connexion|absence de connexion/i) ??
    (document.body.textContent?.toLowerCase().includes("hors connexion") ||
    document.body.textContent?.toLowerCase().includes("reconnect")
      ? (document.querySelector("[data-testid='ecran-hors-connexion']") as HTMLElement) ??
        screen.queryByText(/hors connexion|pas de connexion|reconnectez/i)
      : null)
  );
}

function pageSpotVisible(): boolean {
  const titre =
    screen.queryByRole("heading", { name: new RegExp(NOM_SPOT, "i") }) ??
    screen.queryByText(new RegExp(NOM_SPOT));
  const ecran = ecranHorsConnexion();
  if (ecran && ecran.checkVisibility?.() !== false) {
    // Si l'écran hors connexion remplace tout, la page n'est pas « affichée »
    const ecranTexte = (ecran.textContent ?? "").toLowerCase();
    if (
      ecranTexte.includes("hors connexion") ||
      ecranTexte.includes("reconnect")
    ) {
      return false;
    }
  }
  return Boolean(titre);
}

function temperatureAffichee(): number | null {
  const texte = document.body.textContent ?? "";
  // Ne pas lire derrière un écran hors connexion
  if (ecranHorsConnexion() && !pageSpotVisible()) return null;
  const m24 = texte.match(/\b24\s*°\s*C\b/i);
  const m26 = texte.match(/\b26\s*°\s*C\b/i);
  if (m26) return 26;
  if (m24) return 24;
  return null;
}

function messagesPanneVisibles(): string[] {
  if (ecranHorsConnexion() && !pageSpotVisible()) return [];
  const notices =
    screen.queryAllByTestId(/freshness|indisponib|panne|message-secteur/i) ??
    [];
  const textes: string[] = [];
  for (const el of notices) {
    const t = (el.textContent ?? "").trim();
    if (t) textes.push(t);
  }
  if (textes.length === 0) {
    const corps = document.body.textContent ?? "";
    const motifs = [
      /données marines[^.\n]{0,80}Spot Témoin/i,
      /prévisions[^.\n]{0,80}Côte Ouest/i,
      /vigilances[^.\n]{0,80}Côte Ouest/i,
      /marines[^.\n]{0,40}indisponible/i,
      /prévisions[^.\n]{0,40}indisponible/i,
      /vigilances[^.\n]{0,40}indisponible/i,
    ];
    for (const m of motifs) {
      const match = corps.match(m);
      if (match) textes.push(match[0]);
    }
  }
  return textes;
}

function assertPasLesDeuxAffichagesEnsemble(): void {
  const horsConnexion = Boolean(ecranHorsConnexion());
  const panne = messagesPanneVisibles().length > 0;
  expect(
    !(horsConnexion && panne && pageSpotVisible()),
    "panne et hors connexion jamais ensemble",
  ).toBe(true);
  // Plus strict : si hors connexion remplace la page, pas de panne visible
  if (horsConnexion && !pageSpotVisible()) {
    expect(messagesPanneVisibles().length).toBe(0);
  }
}

function monterApplication(): void {
  render(
    <MemoryRouter initialEntries={[CHEMIN_SPOT]}>
      <Routes>
        <Route element={<ConnectivityLayout />}>
          <Route path="/spots/:id" element={<SpotPage />} />
        </Route>
      </Routes>
      {/* OfflineScreen peut être rendu par le layout ; repli explicite */}
      <OfflineScreen />
    </MemoryRouter>,
  );
}

async function attendreChargementSpot(): Promise<void> {
  await waitFor(() => {
    expect(
      pageSpotVisible() || ecranHorsConnexion(),
      "page spot ou écran hors connexion",
    ).toBeTruthy();
  });
}

async function rechargerDepuisApplication(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  // Action de l'écran (réessayer / retour connexion) ou rechargement page.
  const bouton =
    screen.queryByRole("button", {
      name: new RegExp(
        `${LABEL_REESSAYER ?? "réessayer"}|${LABEL_RECONNECTER ?? "reconnect"}|réessayer|retry|actualiser|recharger`,
        "i",
      ),
    }) ?? screen.queryByRole("link", { name: /réessayer|reconnect/i });

  if (bouton) {
    await user.click(bouton);
  } else if (typeof connectivityService?.reessayer === "function") {
    await act(async () => {
      await connectivityService.reessayer();
    });
  } else {
    // Navigation interne (même app) vers la page spot
    await act(async () => {
      window.dispatchEvent(new Event("online"));
    });
    // Forcer un nouveau fetch via le client
    if (typeof apiClient?.get === "function") {
      await act(async () => {
        try {
          await apiClient.get(`/api/spots/${ID_SPOT}`);
        } catch {
          /* géré par connectivity */
        }
      });
    }
  }

  await attendreChargementSpot();
}

describe("CASE-METEO-31 — source en panne ou absence de connexion", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleReseau;
  let appMontee = false;

  beforeEach(() => {
    fixerLargeurMobile();
    controle = { etape: 1, sansReponse: false };
    appMontee = false;

    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: "utilisateur.meteo31@exemple.re",
      roles: Object.freeze(["utilisateur"]),
    });
    connectivityService.reinitialiser?.();

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(async (entree: RequestInfo | URL) => {
      // Étape 2 : absence de réponse (échec de transport), pas un code HTTP.
      if (controle.sansReponse) {
        throw new TypeError("Failed to fetch");
      }

      const url = urlDepuisEntree(entree);

      if (/\/api\/sante\b/.test(url)) {
        return reponseJson({ statut: "ok" });
      }

      if (/\/api\/session\b/.test(url)) {
        return reponseJson({
          connecte: true,
          identifiant: "utilisateur.meteo31@exemple.re",
          roles: ["utilisateur"],
        });
      }

      if (/\/api\/spots\//i.test(url)) {
        const etape = controle.etape;
        if (etape === 2) {
          throw new TypeError("Failed to fetch");
        }
        return reponseJson(corpsSpotEtape(etape as 1 | 3 | 4));
      }

      return reponseJson({});
    }) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_METEO_31_source_en_panne_ou_absence_de_connexion", async () => {
    const user = userEvent.setup();

    // ── Étape 1 : page spot, 24 °C, message marines, pas hors connexion ─
    controle.etape = 1;
    controle.sansReponse = false;
    monterApplication();
    appMontee = true;
    await attendreChargementSpot();

    expect(pageSpotVisible(), "étape 1 : page du spot").toBe(true);
    expect(temperatureAffichee(), "étape 1 : 24 °C").toBe(24);
    const panne1 = messagesPanneVisibles();
    expect(panne1.length, "étape 1 : 1 message panne").toBe(1);
    expect(
      panne1.some((t) => /marines/i.test(t) && /Spot Témoin/i.test(t)),
      "étape 1 : message données marines du Spot Témoin",
    ).toBe(true);
    expect(ecranHorsConnexion(), "étape 1 : pas hors connexion").toBeFalsy();
    assertPasLesDeuxAffichagesEnsemble();
    // Nom / position présents
    expect(document.body.textContent).toMatch(/Spot Témoin/i);

    // ── Étape 2 : pas de réponse → écran hors connexion ──────────────
    expect(appMontee, "même application").toBe(true);
    controle.etape = 2;
    controle.sansReponse = true;
    await rechargerDepuisApplication(user);

    expect(ecranHorsConnexion(), "étape 2 : écran hors connexion").toBeTruthy();
    expect(pageSpotVisible(), "étape 2 : pas la page spot").toBe(false);
    expect(temperatureAffichee(), "étape 2 : aucune température").toBeNull();
    expect(messagesPanneVisibles().length, "étape 2 : aucun message panne").toBe(
      0,
    );
    // Invite à se reconnecter
    const texteOffline = (ecranHorsConnexion()?.textContent ?? "") +
      (document.body.textContent ?? "");
    expect(
      /reconnect|connexion|réessayer|reessayer/i.test(texteOffline),
      "étape 2 : invite à se reconnecter",
    ).toBe(true);
    // Aucune donnée des étapes précédentes visible / lisible
    expect(document.body.textContent ?? "").not.toMatch(/\b24\s*°\s*C\b/i);
    expect(
      (document.body.textContent ?? "").includes("24") &&
        pageSpotVisible(),
    ).toBe(false);
    assertPasLesDeuxAffichagesEnsemble();

    // ── Étape 3 : retour connexion, 26 °C, panne marines ─────────────
    controle.etape = 3;
    controle.sansReponse = false;
    await rechargerDepuisApplication(user);

    expect(ecranHorsConnexion(), "étape 3 : hors connexion disparu").toBeFalsy();
    expect(pageSpotVisible(), "étape 3 : page du spot").toBe(true);
    expect(temperatureAffichee(), "étape 3 : 26 °C (pas 24)").toBe(26);
    expect(document.body.textContent ?? "").not.toMatch(/\b24\s*°\s*C\b/i);
    const panne3 = messagesPanneVisibles();
    expect(panne3.length, "étape 3 : 1 message panne").toBe(1);
    expect(
      panne3.some((t) => /marines/i.test(t) && /Spot Témoin/i.test(t)),
    ).toBe(true);
    assertPasLesDeuxAffichagesEnsemble();

    // ── Étape 4 : trois pannes, page spot, pas hors connexion ────────
    controle.etape = 4;
    controle.sansReponse = false;
    await rechargerDepuisApplication(user);

    expect(pageSpotVisible(), "étape 4 : page du spot").toBe(true);
    expect(ecranHorsConnexion(), "étape 4 : pas hors connexion").toBeFalsy();
    expect(temperatureAffichee(), "étape 4 : aucune température").toBeNull();
    const panne4 = messagesPanneVisibles();
    expect(panne4.length, "étape 4 : 3 messages").toBe(3);
    expect(panne4.some((t) => /prévision/i.test(t))).toBe(true);
    expect(panne4.some((t) => /vigilance/i.test(t))).toBe(true);
    expect(panne4.some((t) => /marines/i.test(t))).toBe(true);
    // Nom et position toujours présents
    expect(document.body.textContent).toMatch(/Spot Témoin/i);
    assertPasLesDeuxAffichagesEnsemble();
  });
});
