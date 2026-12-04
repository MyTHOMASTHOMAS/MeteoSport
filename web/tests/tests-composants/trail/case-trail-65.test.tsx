/**
 * CASE-TRAIL-65 — Contraintes et parcours proche affichés à l'écran
 * (SPEC-TRAIL-03 AC-3/AC-4 interface, cas limites 1–2 ; P-19 ; REQ-003, R-01).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * fetch mocké ; TZ=UTC. Recherches lancées depuis l'écran.
 *
 * Frontière : détection contraintes → TRAIL-11/12/38–40 ; calcul sans
 * tracé → TRAIL-13 ; alertes/conseillé → TRAIL-50/64 ; saisie → TRAIL-62 ;
 * suggestion écran → TRAIL-79.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailSearchPage` ← WEB-PG-007 ; `TrailResultPage` ← WEB-PG-008
 *   (`signature-web-src.md`)
 * - `BlockingConstraintsPanel` ← WEB-FT-015 ; `TrailSearchForm` ← WEB-FT-010 ;
 *   `TrailMap` ← WEB-FT-012 ; `ItinerarySummary` ← WEB-FT-013
 *   (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003 ;
 *   `trailSearchStore` ← WEB-STO-004 (`signature-web-etat.md`)
 * - `CONTRAINTE_*`, `TYPE_PARCOURS_PROCHE`, `TYPE_TRAJET_CHOISI`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  CONTRAINTE_DENIVELE_ACCEPTE,
  CONTRAINTE_DIFFICULTE_MAXIMALE,
  CONTRAINTE_POINTS_NON_RELIES,
  TYPE_PARCOURS_PROCHE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailSearchPage } from "../../../src/pages/trail-search-page.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";
import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";

const FUSEAU_PROCESSUS = "UTC";
const CHEMIN_RECHERCHE = "/api/trail/recherche";

const ID_S7 = "S7";
const ID_S9 = "S9";
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";

const DENIVELE_MIN_M = 1_800;
const DENIVELE_PROCHE_M = 900;
const LONGUEUR_PROCHE_KM = 5;

type ModeFetch = "avec_proche" | "sans_proche" | "trajet_choisi_s9";

type ControleFetch = {
  recherches: number;
  mode: ModeFetch;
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

/** Ancien trajet D→E par S7 — Données CASE, conforme au contrat. */
function corpsAncienTrajetS7(): unknown {
  return creerReponseItineraire({
    trajetChoisi: creerTrajet({
      type: TYPE_TRAJET_CHOISI,
      sentiers: [{ id: ID_S7, nom: "S7" }],
      longueurTotaleM: 4_000,
      denivelePositifTotalM: 300,
    }),
  });
}

/** Parcours proche S9 (A → N) — Données CASE. */
function parcoursProcheS9(
  type: typeof TYPE_PARCOURS_PROCHE | typeof TYPE_TRAJET_CHOISI,
) {
  return creerTrajet({
    type,
    sentiers: [{ id: ID_S9, nom: "S9", cotation: "moyen" }],
    longueurTotaleM: LONGUEUR_PROCHE_KM * 1_000,
    denivelePositifTotalM: DENIVELE_PROCHE_M,
    cotationGlobale: "moyen",
  });
}

/** Première réponse : 2 contraintes + parcours proche S9 — Données CASE. */
function corpsAvecParcoursProche(): unknown {
  return creerReponseItineraire({
    contraintes: [
      {
        code: CONTRAINTE_DENIVELE_ACCEPTE,
        message: "Le dénivelé accepté est insuffisant pour relier ces points.",
        valeurNecessaire: DENIVELE_MIN_M,
      },
      {
        code: CONTRAINTE_DIFFICULTE_MAXIMALE,
        message: "La difficulté maximale demandée ne permet aucun parcours.",
        valeurNecessaire: null,
      },
    ],
    parcoursProche: parcoursProcheS9(TYPE_PARCOURS_PROCHE),
  });
}

/** Après « Voir ce parcours » — S9 comme trajet choisi. */
function corpsTrajetChoisiS9(): unknown {
  return creerReponseItineraire({
    trajetChoisi: parcoursProcheS9(TYPE_TRAJET_CHOISI),
  });
}

/** Seconde réponse : points non reliés, sans parcours proche — Données. */
function corpsSansParcoursProche(): unknown {
  return creerReponseItineraire({
    contraintes: [
      {
        code: CONTRAINTE_POINTS_NON_RELIES,
        message:
          "Aucun chemin continu du référentiel ne relie ces deux points.",
        valeurNecessaire: null,
      },
    ],
  });
}

function installerFetch(ctrl: ControleFetch): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((entree: RequestInfo | URL, init?: RequestInit) => {
      const url = urlDepuisEntree(entree);
      if (
        url.includes(CHEMIN_RECHERCHE) &&
        (init?.method ?? "GET").toUpperCase() === "POST"
      ) {
        ctrl.recherches += 1;
        if (ctrl.mode === "avec_proche") {
          return Promise.resolve(reponseJson(corpsAvecParcoursProche(), 200));
        }
        if (ctrl.mode === "trajet_choisi_s9") {
          return Promise.resolve(reponseJson(corpsTrajetChoisiS9(), 200));
        }
        return Promise.resolve(reponseJson(corpsSansParcoursProche(), 200));
      }
      return Promise.resolve(reponseJson({ ok: true }, 200));
    }),
  );
}

function preparerAncienTrajet(): void {
  const corps = corpsAncienTrajetS7();
  trailSearchStore.reinitialiser?.();
  trailSearchStore.definirResultat?.(corps);
  trailSearchStore.mettreAJour?.({ resultat: corps });
  trailSearchStore.definirResultat?.(corps);
}

function monterEcranAvecAncienTrajet(): void {
  preparerAncienTrajet();
  render(
    <>
      <TrailSearchPage />
      <TrailResultPage />
    </>,
  );
}

function texteEcran(): string {
  return (document.body.textContent ?? "").toLowerCase();
}

function assertAncienTrajetS7Visible(): void {
  const t = texteEcran();
  expect(t).toMatch(/s7/);
  // Tracé / géométrie signalés (carte ou résumé)
  const carte =
    document.querySelector("[data-testid='trail-map']") ??
    document.querySelector(".leaflet-container") ??
    document.querySelector("[data-geometrie]") ??
    document.querySelector("[data-trace]");
  expect(
    carte != null || t.includes("trac") || t.includes("4") || t.includes("km"),
    "ancien trajet S7 / tracé visible",
  ).toBe(true);
}

async function saisirChamp(
  user: ReturnType<typeof userEvent.setup>,
  libelles: readonly RegExp[],
  valeur: string,
): Promise<void> {
  let champ: HTMLElement | null = null;
  for (const libelle of libelles) {
    champ =
      screen.queryByLabelText(libelle) ??
      screen.queryByRole("textbox", { name: libelle }) ??
      screen.queryByRole("combobox", { name: libelle });
    if (champ) break;
  }
  expect(champ, `champ ${libelles[0]}`).toBeTruthy();
  await user.clear(champ!);
  await user.type(champ!, valeur);
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
  depart: string,
  arrivee: string,
  options?: { difficulte?: string },
): Promise<void> {
  await saisirChamp(user, [/^départ$/i, /départ/i], depart);
  await saisirChamp(user, [/^arrivée$/i, /arrivée/i], arrivee);

  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);

  await saisirChamp(user, [/dénivelé/i], "1000");

  if (options?.difficulte) {
    const diff =
      screen.queryByLabelText(/difficulté\s+maximale/i) ??
      screen.queryByRole("combobox", { name: /difficulté/i });
    const difficulte = options.difficulte;
    if (diff instanceof HTMLSelectElement) {
      const option = Array.from(diff.options).find((o) =>
        new RegExp(difficulte, "i").test(o.textContent ?? ""),
      );
      expect(option, `option ${options.difficulte}`).toBeTruthy();
      await user.selectOptions(diff, option!);
    } else if (diff) {
      await user.clear(diff);
      await user.type(diff, options.difficulte);
      const opt = screen.queryByRole("option", {
        name: new RegExp(options.difficulte, "i"),
      });
      if (opt) await user.click(opt);
    }
  }

  const bouton =
    screen.queryByRole("button", { name: /rechercher|lancer|chercher/i }) ??
    screen.queryByRole("button", { name: /valider/i });
  expect(bouton, "bouton de recherche").toBeTruthy();
  await user.click(bouton!);
}

function boutonVoirParcoursProche(): HTMLElement | null {
  return (
    screen.queryByRole("button", { name: /voir\s+ce\s+parcours/i }) ??
    screen.queryByRole("button", { name: /voir\s+le\s+parcours\s+proche/i }) ??
    screen.queryByRole("link", { name: /voir\s+ce\s+parcours/i }) ??
    screen.queryByRole("button", { name: /afficher\s+ce\s+parcours/i })
  );
}

function contrainteVisible(motif: RegExp): boolean {
  return motif.test(texteEcran());
}

describe("CASE-TRAIL-65 — contraintes et parcours proche affichés", () => {
  const ctrl: ControleFetch = { recherches: 0, mode: "avec_proche" };

  beforeEach(() => {
    expect(FUSEAU_PROCESSUS).toBe("UTC");
    ctrl.recherches = 0;
    ctrl.mode = "avec_proche";
    installerFetch(ctrl);
    cleanup();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_65_contraintes_et_parcours_proche_affiches", async () => {
    const user = userEvent.setup();

    // ==================================================================
    // Essai 1 — avec parcours proche
    // ==================================================================
    monterEcranAvecAncienTrajet();
    assertAncienTrajetS7Visible();

    await lancerRecherche(user, ID_A, ID_B, { difficulte: "moyen" });

    await waitFor(() => {
      expect(ctrl.recherches).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      expect(contrainteVisible(/dénivel|denivel|accept/i)).toBe(true);
      expect(contrainteVisible(/difficult/i)).toBe(true);
    });

    // Les deux contraintes (pas seulement la première)
    expect(contrainteVisible(/dénivel|denivel/i)).toBe(true);
    expect(contrainteVisible(/difficult/i)).toBe(true);
    // Dénivelé minimal 1 800 m
    expect(texteEcran()).toMatch(/1[\s]?800|1800/);

    // Parcours proche S9, 900 m — pas encore trajet choisi
    expect(texteEcran()).toMatch(/s9/);
    expect(texteEcran()).toMatch(/900/);
    expect(texteEcran()).toMatch(/parcours\s+proche|proche/);
    // Ancien S7 disparu
    expect(texteEcran()).not.toMatch(/s7/);

    // Avant action : pas présenté comme trajet choisi
    const resumeChoisi =
      screen.queryByTestId("trajet-choisi") ??
      screen.queryByLabelText(/trajet\s+choisi/i);
    if (resumeChoisi) {
      expect(within(resumeChoisi).queryByText(/s9/i)).toBeNull();
    }
    const prochePanel =
      screen.queryByTestId("parcours-proche") ??
      screen.queryByLabelText(/parcours\s+proche/i) ??
      document.body;
    expect(
      texteEcran().includes("parcours proche") ||
        prochePanel.textContent?.toLowerCase().includes("s9"),
      "S9 présenté comme parcours proche",
    ).toBe(true);

    // Action « Voir ce parcours » (P-19)
    const voir = boutonVoirParcoursProche();
    expect(voir, "action pour voir le parcours proche").toBeTruthy();

    ctrl.mode = "trajet_choisi_s9";
    await user.click(voir!);

    await waitFor(() => {
      expect(texteEcran()).toMatch(/s9/);
      expect(texteEcran()).toMatch(/trajet\s+choisi|choisi/);
    });
    // Carte / tracé du parcours reçu
    const carteApres =
      document.querySelector("[data-testid='trail-map']") ??
      document.querySelector(".leaflet-container") ??
      document.querySelector("[data-geometrie]") ??
      document.querySelector("[data-trace]");
    expect(
      carteApres != null ||
        texteEcran().includes("5") ||
        texteEcran().includes("km"),
      "tracé S9 affiché après l'action",
    ).toBe(true);

    // ==================================================================
    // Essai 2 — sans parcours proche (nouvel utilisateur / nouvel écran)
    // ==================================================================
    cleanup();
    ctrl.recherches = 0;
    ctrl.mode = "sans_proche";
    installerFetch(ctrl);
    monterEcranAvecAncienTrajet();
    assertAncienTrajetS7Visible();

    await lancerRecherche(user, ID_A, ID_C);

    await waitFor(() => {
      expect(ctrl.recherches).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      expect(contrainteVisible(/non\s+reli|points\s+non|reliés|relies/i)).toBe(
        true,
      );
    });

    expect(texteEcran()).toMatch(/aucun\s+parcours\s+proche/);
    expect(texteEcran()).not.toMatch(/s7/);
    expect(texteEcran()).not.toMatch(/s9/);

    // Aucun tracé (carte absente ou vide)
    const carteVide =
      document.querySelector("[data-testid='trail-map']") ??
      document.querySelector(".leaflet-container");
    if (carteVide) {
      const geo =
        carteVide.getAttribute("data-geometrie") ??
        carteVide.getAttribute("data-trace") ??
        carteVide.getAttribute("data-polylines");
      expect(
        geo == null || geo === "" || geo === "[]" || geo === "null",
        "carte sans tracé",
      ).toBe(true);
    }

    // Pas de ligne inventée A–C
    expect(texteEcran()).not.toMatch(/ligne\s+droite|hors\s+sentier/);

    // Aucune action pour voir un parcours proche
    expect(boutonVoirParcoursProche()).toBeNull();
  });
});
