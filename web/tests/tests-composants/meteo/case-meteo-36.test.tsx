/**
 * CASE-METEO-36 — Mentions exigées par les sources affichées
 * (SPEC-METEO-01 cas limite 4, REQ-113, ADR-005, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * coque connectée + pied de page ; mentions lues du serveur (jamais
 * écrites en dur dans le test comme source de vérité affichée).
 *
 * Frontière : catalogue/config → METEO-01 ; affichage cartes → hors
 * portée ; Playwright Open-Meteo → écart sommaire / ADR-006.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `MainLayout` ← WEB-LAY-003 (`signature-web-src.md`)
 * - `TrailResultPage` ← WEB-PG-008 ; `SpotPage` ← WEB-PG-012
 * - `useDisplaySettings` ← WEB-HK-020 ; `settings.api` ← WEB-API-009
 * - `settingsStore` ← WEB-STO-006 (`signature-web-etat.md`)
 * - Schéma mentions ← SHD-SCH-014 (`signature-shared.md`)
 * - Route API serveur `GET /api/reglages-affichage` ← SRV-CTL-013
 */
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { useEffect } from "react";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { MainLayout } from "../../../src/layouts/main-layout.js";
import { SpotPage } from "../../../src/pages/spot-page.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { settingsStore } from "../../../src/stores/settings.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { schemaReglagesAffichage } from "@meteosport/shared/schemas/public-settings.schema.js";

import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";
import { creerSessionOuverte } from "../../helpers/compte.fixture.js";
import { creerPageSpot } from "../../helpers/meteo.fixture.js";

/** Mentions — Données / Gherkin CASE. */
const MENTION_OPEN_METEO = "Météo : Open-Meteo (CC BY 4.0)";
const MENTION_TEMOIN = "Données : Témoin";
const MENTION_CARTE = "© Carte témoin";

const CHEMIN_ITINERAIRE = "/trail/resultat";
const CHEMIN_SPOT = "/spots/spot-temoin";

const LARGEUR_MOBILE = 360;

/** Itinéraire affiché, conforme au contrat (données à jour). */
const RESULTAT_ITINERAIRE = creerReponseItineraire({
  trajetChoisi: creerTrajet({
    sentiers: [{ id: "sentier-temoin", nom: "Sentier témoin" }],
  }),
});

type SituationMentions = {
  readonly n: 1 | 2 | 3;
  readonly mentionsSources: readonly string[];
};

const SITUATIONS: readonly SituationMentions[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    mentionsSources: Object.freeze([MENTION_OPEN_METEO]),
  }),
  Object.freeze({
    n: 2 as const,
    mentionsSources: Object.freeze([MENTION_OPEN_METEO, MENTION_TEMOIN]),
  }),
  Object.freeze({
    n: 3 as const,
    mentionsSources: Object.freeze([] as string[]),
  }),
]);

type ControleFetch = {
  mentionsSources: readonly string[];
  attributionCarte: string;
};

/**
 * Mention au format du contrat (`schemaMentionSource`) : le pied de page
 * affiche « libellé (licence) ».
 */
function versMentionContrat(texte: string): unknown {
  const licence = /\(([^)]+)\)$/.exec(texte)?.[1] ?? "Licence témoin";
  const libelle = texte.replace(/\s*\([^)]+\)$/, "");
  return {
    source: libelle === "Données : Témoin" ? "temoin" : "open-meteo",
    libelle,
    licence,
    url: null,
  };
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

function fixerLargeurMobile(): void {
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    writable: true,
    value: LARGEUR_MOBILE,
  });
  window.dispatchEvent(new Event("resize"));
}

function piedDePage(): HTMLElement {
  const footer =
    screen.queryByRole("contentinfo") ??
    screen.queryByTestId("pied-de-page-mentions") ??
    document.querySelector("footer");
  expect(footer, "pied de page WEB-LAY-003 attendu").toBeTruthy();
  return footer as HTMLElement;
}

function listeMentionsSources(pied: HTMLElement): HTMLElement {
  const liste =
    within(pied).queryByRole("list", {
      name: /mentions.*sources|sources de donn/i,
    }) ??
    within(pied).queryByTestId("mentions-sources-donnees") ??
    within(pied).queryByLabelText(/mentions.*sources|sources de donn/i);
  return liste ?? pied;
}

function textesMentionsSourcesVisibles(pied: HTMLElement): string[] {
  const zone = listeMentionsSources(pied);
  const items = within(zone).queryAllByRole("listitem");
  if (items.length > 0) {
    return items.map((el) => (el.textContent ?? "").trim()).filter(Boolean);
  }
  // Repli : textes exacts présents dans le pied, hors carte.
  const texte = zone.textContent ?? "";
  const trouves: string[] = [];
  for (const m of [MENTION_OPEN_METEO, MENTION_TEMOIN]) {
    if (texte.includes(m)) {
      trouves.push(m);
    }
  }
  return trouves;
}

function monterApplication(entree: string): void {
  render(
    <MemoryRouter initialEntries={[entree]}>
      <NavigationHelper />
      <Routes>
        <Route element={<MainLayout />}>
          <Route
            path={CHEMIN_ITINERAIRE}
            element={
              <TrailResultPage resultat={RESULTAT_ITINERAIRE as never} />
            }
          />
          <Route path="/spots/:id" element={<SpotPage />} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

let naviguer: ReturnType<typeof useNavigate> | null = null;

/** Expose la navigation client : aucun écran trail ne lie un spot de pêche. */
function NavigationHelper(): null {
  const navigate = useNavigate();
  useEffect(() => {
    naviguer = navigate;
  }, [navigate]);
  return null;
}

async function allerAuSpot(): Promise<void> {
  expect(
    naviguer,
    "navigation itinéraire → spot sans recharger l'app",
  ).toBeTruthy();
  await act(async () => {
    await naviguer!(CHEMIN_SPOT);
  });
  await waitFor(() => {
    expect(
      screen.queryAllByRole("heading", { name: /spot/i }).length,
    ).toBeGreaterThan(0);
  });
}

function assertMentionsSurEcran(
  attendues: readonly string[],
  contexte: string,
): void {
  const pied = piedDePage();

  // Mentions complètes et visibles sans ouvrir de menu.
  expect(
    screen.queryByRole("button", { name: /mentions|crédits|sources/i }),
  ).toBeNull();

  const affichees = textesMentionsSourcesVisibles(pied);
  expect(affichees.length, `${contexte} : nombre de mentions sources`).toBe(
    attendues.length,
  );

  for (const mention of attendues) {
    expect(
      affichees.some((t) => t === mention) ||
        (pied.textContent ?? "").includes(mention),
      `${contexte} : « ${mention} » visible intégralement`,
    ).toBe(true);
  }

  // Mention de carte jamais ajoutée à la liste des sources de données.
  const zoneSources = listeMentionsSources(pied);
  if (attendues.length === 0) {
    expect(
      (zoneSources.textContent ?? "").includes(MENTION_CARTE) &&
        zoneSources !== pied,
    ).toBe(false);
    // Situation 3 : ni liste vide ostensible ni ancienne mention.
    expect(affichees).toEqual([]);
    expect((zoneSources.textContent ?? "").includes(MENTION_OPEN_METEO)).toBe(
      false,
    );
    expect((zoneSources.textContent ?? "").includes(MENTION_TEMOIN)).toBe(
      false,
    );
  } else {
    const items = within(zoneSources).queryAllByRole("listitem");
    if (items.length > 0) {
      expect(
        items.every((el) => !(el.textContent ?? "").includes(MENTION_CARTE)),
      ).toBe(true);
    }
  }
}

describe("CASE-METEO-36 — mentions des sources affichées", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    fixerLargeurMobile();
    controle = {
      mentionsSources: Object.freeze([]),
      attributionCarte: MENTION_CARTE,
    };

    sessionStore.reinitialiser?.();
    sessionStore.definirSession?.({
      connecte: true,
      identifiant: "utilisateur.meteo36@exemple.re",
      roles: [ROLE_UTILISATEUR],
    });
    settingsStore.reinitialiser?.();

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn((entree: RequestInfo | URL) => {
      const url = urlDepuisEntree(entree);

      if (/\/api\/session\b/.test(url)) {
        return Promise.resolve(
          reponseJson(creerSessionOuverte("utilisateur.meteo36@exemple.re")),
        );
      }

      // Deux listes distinctes : mentions sources ≠ attribution carte.
      if (/\/api\/reglages-affichage\b/.test(url)) {
        return Promise.resolve(
          reponseJson(
            schemaReglagesAffichage.parse({
              mentionsSources: controle.mentionsSources.map(versMentionContrat),
              fondsCarte: [
                {
                  code: "carte-temoin",
                  libelle: "Carte témoin",
                  attribution: controle.attributionCarte,
                  urlTuiles: "https://exemple.invalid/tuiles/{z}/{x}/{y}.png",
                  zoomMax: 18,
                  parDefaut: true,
                },
              ],
            }),
          ),
        );
      }

      if (/\/api\/spots\//i.test(url)) {
        return Promise.resolve(
          reponseJson(creerPageSpot({ id: "spot-temoin", nom: "Spot témoin" })),
        );
      }

      return Promise.resolve(reponseJson({ ok: true }));
    });
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    settingsStore.reinitialiser?.();
    sessionStore.reinitialiser?.();
  });

  it("test_CASE_METEO_36_mentions_des_sources_affichees", async () => {
    let totalMentionsAffichees = 0;
    let ecransVerifies = 0;

    for (const situation of SITUATIONS) {
      // Entre situations : aucune mention gardée par le test / store.
      settingsStore.reinitialiser?.();
      controle.mentionsSources = situation.mentionsSources;

      // eslint-disable-next-line @typescript-eslint/require-await -- act async : vide les promesses en attente (React)
      await act(async () => {
        monterApplication(CHEMIN_ITINERAIRE);
      });

      await waitFor(() => {
        expect(piedDePage()).toBeTruthy();
      });

      // Écran itinéraire (détail) : réglages chargés de façon asynchrone.
      await waitFor(() => {
        assertMentionsSurEcran(
          situation.mentionsSources,
          `situation ${situation.n} — itinéraire`,
        );
      });
      totalMentionsAffichees += situation.mentionsSources.length;
      ecransVerifies += 1;

      // Passage au spot sans recharger l'application.
      await allerAuSpot();

      assertMentionsSurEcran(
        situation.mentionsSources,
        `situation ${situation.n} — spot`,
      );
      totalMentionsAffichees += situation.mentionsSources.length;
      ecransVerifies += 1;

      cleanup();
    }

    // Résultat attendu : 6 écrans, 6 mentions cumulées (1+2+0)×2.
    expect(ecransVerifies).toBe(6);
    expect(totalMentionsAffichees).toBe(6);
  });
});
