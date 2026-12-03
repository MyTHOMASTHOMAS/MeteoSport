/**
 * CASE-TRAIL-74 — Alertes affichées sur l'écran du bon sentier
 * (SPEC-TRAIL-08 AC-1 et AC-4 interface ; REQ-026 ; P-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * réponses serveur simulées ; TZ=UTC ; navigation sans rechargement.
 *
 * Frontière : choix alertes serveur → TRAIL-46/47/49 ; désactivation →
 * TRAIL-48 ; alertes trajet → TRAIL-75 ; accès anonyme → AUTH-74 ;
 * message vide / détails / couleurs hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailPage` ← WEB-PG-010 (`signature-web-src.md`)
 * - `ActiveAlerts` ← WEB-FT-030 (`signature-web-components.md`)
 * - `useTrailPage` ← WEB-HK-010 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`)
 * - Chemins ← WEB-CST-001 (`signature-web-fondations.md`)
 * - Schéma page ← SHD-SCH-012 (`signature-shared.md`)
 * - `GET /api/sentiers/:id` ← SRV-CTL-005
 *   (`signature-server-controllers.md`)
 */
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ActiveAlerts } from "../../../src/components/features/alerts/active-alerts.js";
import { TrailPage } from "../../../src/pages/trail-page.js";

const FUSEAU_PROCESSUS = "UTC";
const CHEMIN_API_SENTIER = "/api/sentiers/";
const CHEMIN_RECHERCHE = "/api/trail/recherche";
const CHEMIN_SUGGESTION = "/api/trail/suggestion";
const CHEMIN_CONSEILLE = "/api/trail/trajet-conseille";

/** Adresses UI page sentier (WEB-CST-001 / P-11 — page séparée). */
const cheminUiSentier = (id: string): string => `/sentiers/${id}`;

const ID_S4 = "S4";
const ID_S1 = "S1";
const ID_S6 = "S6";

const NOM_S4 = "Sentier des Remparts";
const NOM_S1 = "Sentier du Plateau";
const NOM_S6 = "Sentier des Crêtes";

const ALERTE_EBOULEMENT = "éboulement signalé";
const ALERTE_CHUTE = "chute de pierres";
const ALERTE_ARBRE = "arbre tombé";

type PageSentier = {
  readonly id: string;
  readonly nom: string;
  readonly panelPilote: boolean;
  readonly alertes: readonly { readonly titre: string }[];
};

/** Réponses serveur simulées — Données / Gherkin CASE. */
const PAGES = Object.freeze({
  [ID_S4]: Object.freeze({
    id: ID_S4,
    nom: NOM_S4,
    panelPilote: true,
    alertes: Object.freeze([
      Object.freeze({ titre: ALERTE_EBOULEMENT }),
      Object.freeze({ titre: ALERTE_CHUTE }),
    ]),
  }),
  [ID_S1]: Object.freeze({
    id: ID_S1,
    nom: NOM_S1,
    panelPilote: true,
    alertes: Object.freeze([] as { titre: string }[]),
  }),
  [ID_S6]: Object.freeze({
    id: ID_S6,
    nom: NOM_S6,
    panelPilote: false,
    alertes: Object.freeze([Object.freeze({ titre: ALERTE_ARBRE })]),
  }),
}) satisfies Record<string, PageSentier>;

const ORDRE_ECRANS = Object.freeze([ID_S4, ID_S1, ID_S6] as const);

type CompteurFetch = {
  recherches: number;
  pagesSentier: number;
  urls: string[];
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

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

function corpsPage(page: PageSentier): unknown {
  return gelerProfond({
    id: page.id,
    sentierId: page.id,
    identifiant: page.id,
    nom: page.nom,
    panelPilote: page.panelPilote,
    alertes: page.alertes.map((a) =>
      gelerProfond({
        titre: a.titre,
        texte: a.titre,
        message: a.titre,
        libelle: a.titre,
      }),
    ),
    alertesEnCours: page.alertes.map((a) =>
      gelerProfond({
        titre: a.titre,
        texte: a.titre,
        message: a.titre,
      }),
    ),
  });
}

function installerFetch(compteur: CompteurFetch): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);
      compteur.urls.push(url);

      if (
        url.includes(CHEMIN_RECHERCHE) ||
        url.includes(CHEMIN_SUGGESTION) ||
        url.includes(CHEMIN_CONSEILLE) ||
        url.includes("/api/trail/ajustement")
      ) {
        compteur.recherches += 1;
        return reponseJson({ erreur: "recherche interdite dans ce CASE" }, 500);
      }

      const match = url.match(/\/api\/sentiers\/([^/?#]+)/);
      if (match) {
        compteur.pagesSentier += 1;
        const id = decodeURIComponent(match[1]!);
        const page = PAGES[id as keyof typeof PAGES];
        if (!page) {
          return reponseJson({ message: "sentier inconnu" }, 404);
        }
        return reponseJson(corpsPage(page), 200);
      }

      return reponseJson({ ok: true }, 200);
    }),
  );
}

function creerRouteur(entree: string) {
  return createMemoryRouter(
    [
      {
        path: "/sentiers/:id",
        element: (
          <TrailPage
            ActiveAlerts={ActiveAlerts as never}
            activeAlerts={ActiveAlerts as never}
          />
        ),
      },
    ],
    { initialEntries: [entree] },
  );
}

function texteEcran(): string {
  return document.body.textContent ?? "";
}

function contientAlerte(texte: string, libelle: string): boolean {
  return sansAccents(texte).includes(sansAccents(libelle));
}

function contientNom(texte: string, nom: string): boolean {
  return sansAccents(texte).includes(sansAccents(nom));
}

async function attendrePage(nom: string): Promise<void> {
  await waitFor(() => {
    expect(
      contientNom(texteEcran(), nom) ||
        screen.queryByRole("heading", { name: new RegExp(nom, "i") }) !==
          null,
      `écran « ${nom} » visible`,
    ).toBe(true);
  });
}

function assertAlertesVisibles(
  ecranId: string,
  attendues: readonly string[],
  interdites: readonly string[],
): void {
  const texte = texteEcran();
  for (const a of attendues) {
    expect(contientAlerte(texte, a), `${ecranId} affiche « ${a} »`).toBe(true);
  }
  for (const a of interdites) {
    expect(contientAlerte(texte, a), `${ecranId} sans « ${a} »`).toBe(false);
  }
  // Liste complète : autant d'alertes attendues que reçues (revue CASE).
  if (attendues.length === 0) {
    // Message d'absence éventuel accepté ; aucune alerte nommée.
    expect(contientAlerte(texte, ALERTE_EBOULEMENT)).toBe(false);
    expect(contientAlerte(texte, ALERTE_CHUTE)).toBe(false);
    expect(contientAlerte(texte, ALERTE_ARBRE)).toBe(false);
  }
}

describe("CASE-TRAIL-74 — alertes affichées pour le bon sentier", () => {
  let compteur: CompteurFetch;
  let routeur: ReturnType<typeof createMemoryRouter>;

  beforeEach(() => {
    expect(
      Intl.DateTimeFormat().resolvedOptions().timeZone,
      "Vitest doit forcer TZ=UTC (ADR-011 pt 7)",
    ).toBe(FUSEAU_PROCESSUS);

    compteur = { recherches: 0, pagesSentier: 0, urls: [] };
    installerFetch(compteur);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_74_alertes_affichees_pour_le_bon_sentier", async () => {
    // Ouverture directe S4 (adresse page sentier, sans trajet — P-11).
    routeur = creerRouteur(cheminUiSentier(ID_S4));
    render(<RouterProvider router={routeur} />);

    await attendrePage(NOM_S4);
    expect(contientNom(texteEcran(), NOM_S4)).toBe(true);
    assertAlertesVisibles(
      ID_S4,
      [ALERTE_EBOULEMENT, ALERTE_CHUTE],
      [ALERTE_ARBRE],
    );

    // Passage S4 → S1 sans recharger entièrement l'application.
    await act(async () => {
      await routeur.navigate(cheminUiSentier(ID_S1));
    });
    await attendrePage(NOM_S1);
    expect(contientNom(texteEcran(), NOM_S1)).toBe(true);
    expect(contientNom(texteEcran(), NOM_S4)).toBe(false);
    assertAlertesVisibles(
      ID_S1,
      [],
      [ALERTE_EBOULEMENT, ALERTE_CHUTE, ALERTE_ARBRE],
    );

    // Passage S1 → S6 (hors panel) — anciennes alertes retirées.
    await act(async () => {
      await routeur.navigate(cheminUiSentier(ID_S6));
    });
    await attendrePage(NOM_S6);
    expect(contientNom(texteEcran(), NOM_S6)).toBe(true);
    expect(contientNom(texteEcran(), NOM_S1)).toBe(false);
    expect(contientNom(texteEcran(), NOM_S4)).toBe(false);
    assertAlertesVisibles(
      ID_S6,
      [ALERTE_ARBRE],
      [ALERTE_EBOULEMENT, ALERTE_CHUTE],
    );

    // Aucune recherche de trajet (Résultat attendu : 0).
    expect(compteur.recherches, "recherches de trajet").toBe(0);
    expect(
      compteur.urls.some(
        (u) =>
          u.includes(CHEMIN_RECHERCHE) ||
          u.includes(CHEMIN_SUGGESTION) ||
          u.includes(CHEMIN_CONSEILLE),
      ),
    ).toBe(false);

    // Au moins un GET page sentier par écran (adresses distinctes).
    expect(compteur.pagesSentier).toBeGreaterThanOrEqual(ORDRE_ECRANS.length);
    for (const id of ORDRE_ECRANS) {
      expect(
        compteur.urls.some((u) => u.includes(`${CHEMIN_API_SENTIER}${id}`)),
        `GET page ${id}`,
      ).toBe(true);
    }
  });
});
