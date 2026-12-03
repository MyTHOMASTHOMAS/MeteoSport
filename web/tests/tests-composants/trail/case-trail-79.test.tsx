/**
 * CASE-TRAIL-79 — Suggestion sans résultat : contraintes et trace proche
 * (SPEC-TRAIL-04 AC-4 interface ; cas limites 1 et 7 ; REQ-010 ;
 * P-15, P-18, P-19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * fetch mocké ; TZ=UTC. Suggestions lancées depuis le formulaire.
 *
 * Frontière : calcul contraintes/proche → TRAIL-17 ; départ→arrivée
 * écran → TRAIL-65 ; erreurs saisie → TRAIL-78 ; alertes → TRAIL-75 ;
 * suggestion valide → TRAIL-44.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailSearchPage` ← WEB-PG-007 ; `TrailResultPage` ← WEB-PG-008
 *   (`signature-web-src.md`)
 * - `BlockingConstraintsPanel` ← WEB-FT-015 ; `RouteSuggestionForm`
 *   ← WEB-FT-011 ; `TrailMap` ← WEB-FT-012 (`signature-web-components.md`)
 * - `useRouteSuggestion` ← WEB-HK-008 ; `trail.api` ← WEB-API-003 ;
 *   `trailSearchStore` ← WEB-STO-004 (`signature-web-etat.md`)
 * - `CONTRAINTE_*`, `TYPE_PARCOURS_PROCHE`, `TYPE_TRAJET_CHOISI`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - `POST /api/trail/suggestion` ← SRV-CTL-004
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
  CONTRAINTE_DISTANCE,
  CONTRAINTE_NIVEAU,
  TYPE_PARCOURS_PROCHE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { TrailSearchPage } from "../../../src/pages/trail-search-page.js";
import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";

const FUSEAU_PROCESSUS = "UTC";
const CHEMIN_SUGGESTION = "/api/trail/suggestion";

const ID_S7 = "S7";
const ID_S2 = "S2";
const ID_S1 = "S1";
const ID_A = "A";
const ID_B = "B";
const ID_C = "C";
const ID_D = "D";
const ID_E = "E";

const NIVEAU_CONFIRME = "confirme";
const NIVEAU_DEBUTANT = "debutant";
const NIVEAUX_TEST = Object.freeze([
  NIVEAU_DEBUTANT,
  "intermediaire",
  NIVEAU_CONFIRME,
] as const);

const LONGUEUR_PROCHE_S2_KM = 32;
const LONGUEUR_PROCHE_S1_KM = 20;
const DUREE_PROCHE_S1_MIN = 240; // 4 h
const DENIVELE_ESSAIS_2_3 = 1_000;

type ModeFetch =
  | "essai1_distance"
  | "essai2_niveau"
  | "essai3_sans_proche"
  | "trajet_choisi_s2"
  | "trajet_choisi_s1";

type ControleFetch = {
  suggestions: number;
  mode: ModeFetch;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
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

/** Ancien trajet par S7 — Données CASE. */
function corpsAncienTrajetS7(): unknown {
  return gelerProfond({
    trajetChoisi: gelerProfond({
      id: "trajet-ancien-s7",
      type: TYPE_TRAJET_CHOISI,
      longueurM: 4_000,
      longueurKm: 4,
      denivelePositifM: 300,
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S7,
          nom: "S7",
          departId: ID_D,
          arriveeId: ID_E,
        }),
      ]),
      sentiers: gelerProfond([gelerProfond({ id: ID_S7, nom: "S7" })]),
      geometrie: gelerProfond([
        gelerProfond({ lon: 55.3, lat: -21.1, alt: 100 }),
        gelerProfond({ lon: 55.34, lat: -21.1, alt: 100 }),
      ]),
    }),
    contraintes: gelerProfond([]),
    traceProche: null,
    parcoursProche: null,
    trajetConseille: null,
  });
}

/** Essai 1 : contrainte distance + trace proche S2 32 km. */
function corpsEssai1(): unknown {
  return gelerProfond({
    trajetChoisi: null,
    trace: null,
    contraintes: gelerProfond([
      gelerProfond({
        code: CONTRAINTE_DISTANCE,
        contrainte: CONTRAINTE_DISTANCE,
      }),
    ]),
    traceProche: gelerProfond({
      id: "proche-s2",
      type: TYPE_PARCOURS_PROCHE,
      longueurM: LONGUEUR_PROCHE_S2_KM * 1_000,
      longueurKm: LONGUEUR_PROCHE_S2_KM,
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S2,
          nom: "S2",
          departId: ID_A,
          arriveeId: ID_B,
        }),
      ]),
      sentiers: gelerProfond([gelerProfond({ id: ID_S2, nom: "S2" })]),
      geometrie: gelerProfond([
        gelerProfond({ lon: 55.4, lat: -21.1, alt: 150 }),
        gelerProfond({ lon: 55.5, lat: -21.1, alt: 150 }),
      ]),
    }),
    parcoursProche: null,
    trajetConseille: null,
  });
}

/** Essai 2 : contraintes niveau + dénivelé + trace proche S1 20 km / 4 h. */
function corpsEssai2(): unknown {
  return gelerProfond({
    trajetChoisi: null,
    trace: null,
    contraintes: gelerProfond([
      gelerProfond({
        code: CONTRAINTE_NIVEAU,
        contrainte: CONTRAINTE_NIVEAU,
      }),
      gelerProfond({
        code: CONTRAINTE_DENIVELE_ACCEPTE,
        contrainte: CONTRAINTE_DENIVELE_ACCEPTE,
      }),
    ]),
    traceProche: gelerProfond({
      id: "proche-s1",
      type: TYPE_PARCOURS_PROCHE,
      longueurM: LONGUEUR_PROCHE_S1_KM * 1_000,
      longueurKm: LONGUEUR_PROCHE_S1_KM,
      dureeEstimeeMinutes: DUREE_PROCHE_S1_MIN,
      dureeMinutes: DUREE_PROCHE_S1_MIN,
      passages: gelerProfond([
        gelerProfond({
          sentierId: ID_S1,
          nom: "S1",
          departId: ID_A,
          arriveeId: ID_C,
        }),
      ]),
      sentiers: gelerProfond([gelerProfond({ id: ID_S1, nom: "S1" })]),
      geometrie: gelerProfond([
        gelerProfond({ lon: 55.35, lat: -21.12, alt: 120 }),
        gelerProfond({ lon: 55.42, lat: -21.12, alt: 120 }),
      ]),
    }),
    parcoursProche: null,
    trajetConseille: null,
  });
}

/** Essai 3 : contrainte dénivelé, aucune trace proche. */
function corpsEssai3(): unknown {
  return gelerProfond({
    trajetChoisi: null,
    trace: null,
    contraintes: gelerProfond([
      gelerProfond({
        code: CONTRAINTE_DENIVELE_ACCEPTE,
        contrainte: CONTRAINTE_DENIVELE_ACCEPTE,
      }),
    ]),
    traceProche: null,
    parcoursProche: null,
    aucuneTraceProche: true,
    messageTraceProche: "Aucune trace proche n'a été trouvée",
    message: "Aucune trace proche n'a été trouvée",
    trajetConseille: null,
  });
}

function corpsTrajetChoisiDepuisProche(
  procheSource: unknown,
  id: string,
): unknown {
  const o = procheSource as { traceProche: Record<string, unknown> };
  return gelerProfond({
    trajetChoisi: gelerProfond({
      ...o.traceProche,
      type: TYPE_TRAJET_CHOISI,
      id,
    }),
    contraintes: gelerProfond([]),
    traceProche: null,
    parcoursProche: null,
    trajetConseille: null,
  });
}

function installerFetch(ctrl: ControleFetch): void {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (entree: RequestInfo | URL, init?: RequestInit) => {
      const url = urlDepuisEntree(entree);
      const method = (init?.method ?? "GET").toUpperCase();

      if (url.includes("/api/session") || url.includes("/api/auth/session")) {
        if (method === "GET") {
          return reponseJson(
            gelerProfond({
              connecte: true,
              identifiant: "utilisateur-test@exemple.re",
              roles: gelerProfond(["utilisateur"]),
            }),
          );
        }
      }

      if (url.includes(CHEMIN_SUGGESTION) && method === "POST") {
        ctrl.suggestions += 1;
        if (ctrl.mode === "essai1_distance") {
          return reponseJson(corpsEssai1(), 200);
        }
        if (ctrl.mode === "essai2_niveau") {
          return reponseJson(corpsEssai2(), 200);
        }
        if (ctrl.mode === "essai3_sans_proche") {
          return reponseJson(corpsEssai3(), 200);
        }
        if (ctrl.mode === "trajet_choisi_s2") {
          return reponseJson(
            corpsTrajetChoisiDepuisProche(corpsEssai1(), "trajet-choisi-s2"),
            200,
          );
        }
        if (ctrl.mode === "trajet_choisi_s1") {
          return reponseJson(
            corpsTrajetChoisiDepuisProche(corpsEssai2(), "trajet-choisi-s1"),
            200,
          );
        }
      }

      if (method === "GET") return reponseJson(gelerProfond({}), 200);
      return reponseJson(gelerProfond({ message: "non prévu" }), 404);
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
      <TrailSearchPage modeSuggestion niveaux={NIVEAUX_TEST} />
      <TrailResultPage
        resultat={corpsAncienTrajetS7() as never}
        reponse={corpsAncienTrajetS7() as never}
        trajetChoisi={
          (corpsAncienTrajetS7() as { trajetChoisi: unknown })
            .trajetChoisi as never
        }
      />
    </>,
  );
}

function texteEcran(): string {
  return (document.body.textContent ?? "").toLowerCase();
}

function assertAncienTrajetS7Visible(): void {
  const t = texteEcran();
  expect(t).toMatch(/s7/);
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
      screen.queryByRole("spinbutton", { name: libelle }) ??
      screen.queryByRole("combobox", { name: libelle });
    if (champ) break;
  }
  expect(champ, `champ ${libelles[0]}`).toBeTruthy();
  await user.clear(champ!);
  await user.type(champ!, valeur);
}

async function choisirModeParDistance(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const choix =
    screen.queryByRole("radio", {
      name: /par\s+distance|mode\s+distance|distance\s+souhait/i,
    }) ??
    screen.queryByRole("tab", { name: /distance/i }) ??
    screen.queryByRole("button", {
      name: /par\s+distance|suggestion\s+par\s+distance/i,
    }) ??
    screen.queryByLabelText(/par\s+distance|mode\s+.*distance/i);
  expect(choix, "mode distance").toBeTruthy();
  await user.click(choix!);
}

async function choisirModeParNiveau(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const choix =
    screen.queryByRole("radio", {
      name: /par\s+niveau|niveau\s+souhaité|mode\s+niveau/i,
    }) ??
    screen.queryByRole("tab", { name: /niveau/i }) ??
    screen.queryByRole("button", {
      name: /par\s+niveau|suggestion\s+par\s+niveau/i,
    }) ??
    screen.queryByLabelText(/par\s+niveau|mode\s+.*niveau/i);
  expect(choix, "mode niveau").toBeTruthy();
  await user.click(choix!);
}

async function saisirPlageDistance(
  user: ReturnType<typeof userEvent.setup>,
  minKm: string,
  maxKm: string,
): Promise<void> {
  const min =
    screen.queryByLabelText(/distance\s+minimale|minimum/i) ??
    document.querySelector('input[name*="distanceMin" i]');
  const max =
    screen.queryByLabelText(/distance\s+maximale|maximum/i) ??
    document.querySelector('input[name*="distanceMax" i]');
  expect(min, "distance min").toBeTruthy();
  expect(max, "distance max").toBeTruthy();
  await user.clear(min as HTMLElement);
  await user.type(min as HTMLElement, minKm);
  await user.clear(max as HTMLElement);
  await user.type(max as HTMLElement, maxKm);
}

async function saisirHeure08h(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const heure =
    screen.queryByLabelText(/heure\s+de\s+départ/i) ??
    (document.querySelector('input[type="time"]') as HTMLElement | null);
  if (!heure) return;
  await user.clear(heure);
  if (heure instanceof HTMLInputElement && heure.type === "time") {
    await user.type(heure, "08:00");
    if (heure.value !== "08:00") {
      heure.value = "08:00";
      heure.dispatchEvent(new Event("input", { bubbles: true }));
      heure.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } else {
    await user.type(heure, "08h00");
  }
}

async function choisirNiveauConfirme(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const champ =
    screen.queryByLabelText(/niveau\s+souhaité|niveau/i) ??
    screen.queryByRole("combobox", { name: /niveau/i }) ??
    document.querySelector('select[name*="niveau" i]');
  expect(champ, "niveau").toBeTruthy();
  if (champ instanceof HTMLSelectElement) {
    const option = Array.from(champ.options).find((o) =>
      /confirmé|confirme/i.test(o.text + o.value),
    );
    expect(option).toBeTruthy();
    await user.selectOptions(champ, option!.value);
    return;
  }
  const radio =
    screen.queryByRole("radio", { name: /confirmé/i }) ??
    screen.queryByLabelText(/confirmé/i);
  if (radio) {
    await user.click(radio);
    return;
  }
  await user.click(champ as HTMLElement);
  const option =
    screen.queryByRole("option", { name: /confirmé/i }) ??
    screen.queryByText(/confirmé/i);
  expect(option).toBeTruthy();
  await user.click(option!);
}

async function lancerSuggestionDistance(
  user: ReturnType<typeof userEvent.setup>,
  options?: { deniveleM?: number },
): Promise<void> {
  await choisirModeParDistance(user);
  await saisirChamp(user, [/^départ$/i, /départ/i], ID_A);
  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);
  await saisirHeure08h(user);
  await saisirPlageDistance(user, "40", "50");
  if (options?.deniveleM != null) {
    await saisirChamp(user, [/dénivelé/i], String(options.deniveleM));
  }
  const bouton =
    screen.queryByRole("button", {
      name: /suggérer|lancer\s+la\s+recherche|rechercher/i,
    }) ?? screen.queryByRole("button", { name: /suggestion|recherche/i });
  expect(bouton, "bouton suggestion").toBeTruthy();
  await user.click(bouton!);
}

async function lancerSuggestionNiveau(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await choisirModeParNiveau(user);
  await saisirChamp(user, [/^départ$/i, /départ/i], ID_A);
  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);
  await saisirHeure08h(user);
  await choisirNiveauConfirme(user);
  await saisirChamp(user, [/dénivelé/i], String(DENIVELE_ESSAIS_2_3));
  const bouton =
    screen.queryByRole("button", {
      name: /suggérer|lancer\s+la\s+recherche|rechercher/i,
    }) ?? screen.queryByRole("button", { name: /suggestion|recherche/i });
  expect(bouton, "bouton suggestion").toBeTruthy();
  await user.click(bouton!);
}

function boutonVoirTraceProche(): HTMLElement | null {
  return (
    screen.queryByRole("button", { name: /voir\s+ce\s+parcours/i }) ??
    screen.queryByRole("button", { name: /voir\s+cette\s+trace/i }) ??
    screen.queryByRole("button", { name: /voir\s+la\s+trace\s+proche/i }) ??
    screen.queryByRole("link", { name: /voir\s+ce\s+parcours/i }) ??
    screen.queryByRole("button", { name: /afficher\s+cette\s+trace/i })
  );
}

function contrainteVisible(motif: RegExp): boolean {
  return motif.test(texteEcran());
}

function assertPasTrajetChoisiAvecSentier(sentier: string): void {
  const resumeChoisi =
    screen.queryByTestId("trajet-choisi") ??
    screen.queryByLabelText(/trajet\s+choisi/i);
  if (resumeChoisi) {
    expect(
      within(resumeChoisi).queryByText(new RegExp(sentier, "i")),
    ).toBeNull();
  }
}

describe("CASE-TRAIL-79 — suggestion sans résultat affichée", () => {
  const ctrl: ControleFetch = { suggestions: 0, mode: "essai1_distance" };

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    ctrl.suggestions = 0;
    ctrl.mode = "essai1_distance";
    installerFetch(ctrl);
    cleanup();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_79_suggestion_sans_resultat_affichee", async () => {
    const user = userEvent.setup();

    // ==================================================================
    // Essai 1 — distance 40–50 km : contrainte distance + trace proche S2
    // ==================================================================
    monterEcranAvecAncienTrajet();
    assertAncienTrajetS7Visible();

    await lancerSuggestionDistance(user);

    await waitFor(() => {
      expect(ctrl.suggestions).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      expect(contrainteVisible(/distance/i)).toBe(true);
    });

    // Une seule contrainte (distance) — pas niveau / dénivelé
    expect(contrainteVisible(/distance/i)).toBe(true);
    expect(texteEcran()).not.toMatch(/niveau\s+et\s+dénivel/);
    // Trace proche S2, 32 km — pas encore trajet choisi
    expect(texteEcran()).toMatch(/s2/);
    expect(texteEcran()).toMatch(/32/);
    expect(texteEcran()).toMatch(/trace\s+proche|proche/);
    expect(texteEcran()).not.toMatch(/s7/);
    assertPasTrajetChoisiAvecSentier("s2");

    const voir1 = boutonVoirTraceProche();
    expect(voir1, "action pour voir la trace proche (essai 1)").toBeTruthy();

    ctrl.mode = "trajet_choisi_s2";
    await user.click(voir1!);

    await waitFor(() => {
      expect(texteEcran()).toMatch(/s2/);
      expect(texteEcran()).toMatch(/trajet\s+choisi|choisi/);
    });
    const carte1 =
      document.querySelector("[data-testid='trail-map']") ??
      document.querySelector(".leaflet-container") ??
      document.querySelector("[data-geometrie]") ??
      document.querySelector("[data-trace]");
    expect(
      carte1 != null ||
        texteEcran().includes("32") ||
        texteEcran().includes("km"),
      "tracé S2 affiché après l'action",
    ).toBe(true);

    // ==================================================================
    // Essai 2 — niveau confirmé : niveau + dénivelé + trace proche S1
    // ==================================================================
    cleanup();
    ctrl.suggestions = 0;
    ctrl.mode = "essai2_niveau";
    installerFetch(ctrl);
    monterEcranAvecAncienTrajet();
    assertAncienTrajetS7Visible();

    await lancerSuggestionNiveau(user);

    await waitFor(() => {
      expect(ctrl.suggestions).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      expect(contrainteVisible(/niveau/i)).toBe(true);
      expect(contrainteVisible(/dénivel|denivel/i)).toBe(true);
    });

    // Les DEUX contraintes (pas seulement la première)
    expect(contrainteVisible(/niveau/i)).toBe(true);
    expect(contrainteVisible(/dénivel|denivel/i)).toBe(true);
    // Pas de contrainte distance
    const panel =
      screen.queryByTestId("contraintes") ??
      screen.queryByTestId("blocking-constraints") ??
      screen.queryByLabelText(/contraintes/i);
    if (panel) {
      expect(within(panel).queryByText(/distance/i)).toBeNull();
    }

    expect(texteEcran()).toMatch(/s1/);
    expect(texteEcran()).toMatch(/20|4\s*h|240/);
    expect(texteEcran()).toMatch(/trace\s+proche|proche/);
    expect(texteEcran()).not.toMatch(/s7/);
    assertPasTrajetChoisiAvecSentier("s1");

    const voir2 = boutonVoirTraceProche();
    expect(voir2, "action pour voir la trace proche (essai 2)").toBeTruthy();

    ctrl.mode = "trajet_choisi_s1";
    await user.click(voir2!);

    await waitFor(() => {
      expect(texteEcran()).toMatch(/s1/);
      expect(texteEcran()).toMatch(/trajet\s+choisi|choisi/);
    });

    // ==================================================================
    // Essai 3 — distance : contrainte dénivelé, aucune trace proche
    // ==================================================================
    cleanup();
    ctrl.suggestions = 0;
    ctrl.mode = "essai3_sans_proche";
    installerFetch(ctrl);
    monterEcranAvecAncienTrajet();
    assertAncienTrajetS7Visible();

    await lancerSuggestionDistance(user, { deniveleM: DENIVELE_ESSAIS_2_3 });

    await waitFor(() => {
      expect(ctrl.suggestions).toBeGreaterThanOrEqual(1);
    });

    await waitFor(() => {
      expect(contrainteVisible(/dénivel|denivel/i)).toBe(true);
    });

    expect(texteEcran()).toMatch(/aucune\s+trace\s+proche/);
    expect(texteEcran()).not.toMatch(/s7/);
    expect(texteEcran()).not.toMatch(/s2/);
    expect(texteEcran()).not.toMatch(/s1/);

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
        "carte sans tracé (essai 3)",
      ).toBe(true);
    }

    // Aucune action pour voir une trace proche
    expect(boutonVoirTraceProche()).toBeNull();
  });
});
