/**
 * CASE-TRAIL-63 — Ajustement refusé ou dépassement affiché à l'écran
 * (SPEC-TRAIL-02 AC-5/AC-6 interface, cas limites 1, 2 et 5 ; REQ-003).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * fetch mocké ; TZ=UTC. Action d'ajustement de l'écran (pas de mutation
 * directe de l'état de la page).
 *
 * Frontière : refus serveur → TRAIL-10 ; détection dépassement → TRAIL-56 ;
 * recalculs → TRAIL-09 ; conseillé → TRAIL-72 ; confirmation GPX → GPX-03.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailResultPage` ← WEB-PG-008 (`signature-web-src.md`)
 * - `ItinerarySummary` ← WEB-FT-013 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003 ;
 *   `trailSearchStore` ← WEB-STO-004 (`signature-web-etat.md`)
 * - SHD-SCH-006/007 ; SHD-CST-004 (`signature-shared.md`)
 * - `POST /api/trail/ajustement` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 */
import {
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailResultPage } from "../../../src/pages/trail-result-page.js";
import { trailSearchStore } from "../../../src/stores/trail-search.store.js";
import {
  creerReponseItineraire,
  creerTrajet,
} from "../../helpers/itineraire.fixture.js";

const FUSEAU_PROCESSUS = "UTC";
const CHEMIN_AJUSTEMENT = "/api/trail/ajustement";

const MSG_HORS_REFERENTIEL =
  "Ce tracé ne fait pas partie des sentiers officiels.";
const MSG_DISCONTINU =
  "Ce tracé ne relie plus le départ et l'arrivée.";

const ID_S1 = "S1";
const ID_S2 = "S2";
const ID_S5 = "S5";

type ControleFetch = {
  appels: number;
  sequence: ReadonlyArray<"hors_ref" | "discontinu" | "accepte">;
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

/** Trajet de départ — Données CASE, conforme au contrat. */
function corpsDepart(): unknown {
  return creerReponseItineraire({
    trajetChoisi: creerTrajet({
      sentiers: [
        { id: ID_S1, nom: "S1", cotation: "moyen" },
        { id: ID_S2, nom: "S2", cotation: "moyen" },
      ],
      longueurTotaleM: 5000,
      denivelePositifTotalM: 500,
      cotationGlobale: "moyen",
      verdict: "favorable",
      heureArriveeEstimee: "2027-01-15T06:00:00.000Z",
    }),
  });
}

/** Réponse acceptée S1+S5 avec deux dépassements — Données CASE. */
function corpsAccepte(): unknown {
  return creerReponseItineraire({
    trajetChoisi: creerTrajet({
      sentiers: [
        { id: ID_S1, nom: "S1", cotation: "moyen" },
        { id: ID_S5, nom: "S5", cotation: "difficile" },
      ],
      longueurTotaleM: 6000,
      denivelePositifTotalM: 900,
      cotationGlobale: "difficile",
      verdict: "defavorable",
      heureArriveeEstimee: "2027-01-15T07:00:00.000Z",
      avertissements: [
        "Dénivelé accepté dépassé de 200 m.",
        "Difficulté maximale dépassée.",
      ],
    }),
  });
}

function installerFetch(ctrl: ControleFetch): void {
  vi.stubGlobal(
    "fetch",
    vi.fn((entree: RequestInfo | URL, init?: RequestInit) => {
      const url = urlDepuisEntree(entree);
      if (
        url.includes(CHEMIN_AJUSTEMENT) &&
        (init?.method ?? "GET").toUpperCase() === "POST"
      ) {
        const etape = ctrl.sequence[ctrl.appels] ?? "accepte";
        ctrl.appels += 1;
        if (etape === "hors_ref") {
          return Promise.resolve(reponseJson({ message: MSG_HORS_REFERENTIEL }, 422));
        }
        if (etape === "discontinu") {
          return Promise.resolve(reponseJson({ message: MSG_DISCONTINU }, 422));
        }
        return Promise.resolve(reponseJson(corpsAccepte(), 200));
      }
      return Promise.resolve(reponseJson({ ok: true }, 200));
    }),
  );
}

function monterEcran(corps: unknown): void {
  trailSearchStore.definirResultat?.(corps);
  trailSearchStore.mettreAJour?.({ resultat: corps });
  trailSearchStore.reinitialiser?.();
  trailSearchStore.definirResultat?.(corps);
  render(<TrailResultPage resultat={corps as never} />);
}

function texteEcran(): string {
  return (document.body.textContent ?? "").toLowerCase();
}

function assertInfosDepartVisibles(): void {
  const t = texteEcran();
  expect(t).toMatch(/s1/);
  expect(t).toMatch(/s2/);
  expect(t).not.toMatch(/s5/);
  // Distance, dénivelé, difficulté, verdict, arrivée
  expect(t).toMatch(/5\s*km|5000/);
  expect(t).toMatch(/500/);
  expect(t).toMatch(/moyen/);
  expect(t).toMatch(/favorable/);
  expect(t).toMatch(/10\s*h\s*00|10:00|06:00/);
}

async function declencherAjustement(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", { name: /ajuster/i }) ??
    screen.queryByRole("button", { name: /remplacer/i }) ??
    screen.queryByRole("button", { name: /modifier\s+le\s+trajet/i }) ??
    screen.queryByLabelText(/ajuster/i);
  expect(bouton, "action d'ajustement à l'écran").toBeTruthy();
  await user.click(bouton!);

  // Formulaire d'ajustement (choix laissé ouvert par la spec) : S2 → S5
  const champRemplace = screen.queryByLabelText(/sentier à remplacer/i);
  if (champRemplace) {
    await user.selectOptions(champRemplace, ID_S2);
  }
  const champRemplacant = screen.queryByRole("textbox", {
    name: /sentier de remplacement/i,
  });
  if (champRemplacant) {
    await user.clear(champRemplacant);
    await user.type(champRemplacant, ID_S5);
  }

  // Choix éventuel du remplacant (S5) si l'UI le propose
  const optionS5 =
    screen.queryByRole("option", { name: /s5/i }) ??
    screen.queryByRole("radio", { name: /s5/i }) ??
    screen.queryByLabelText(/s5/i) ??
    screen.queryByText(/^s5$/i);
  if (optionS5) {
    await user.click(optionS5);
  }

  const confirmer =
    screen.queryByRole("button", { name: /appliquer|valider\s+l.?ajust|confirmer\s+l.?ajust/i });
  if (confirmer) {
    // Confirmation de choix d'ajustement (pas confirmation de dépassement)
    await user.click(confirmer);
  }
}

describe("CASE-TRAIL-63 — réactions de l'écran à un ajustement", () => {
  const ctrl: ControleFetch = {
    appels: 0,
    sequence: Object.freeze(["hors_ref", "discontinu", "accepte"]),
  };

  beforeEach(() => {
    expect(FUSEAU_PROCESSUS).toBe("UTC");
    ctrl.appels = 0;
    installerFetch(ctrl);
    cleanup();
    monterEcran(corpsDepart());
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_63_reactions_de_l_ecran_a_un_ajustement", async () => {
    const user = userEvent.setup();
    assertInfosDepartVisibles();

    // ——— Refus 1 : hors référentiel ———
    await declencherAjustement(user);
    await waitFor(() => {
      expect(texteEcran()).toContain(
        MSG_HORS_REFERENTIEL.toLowerCase(),
      );
    });
    assertInfosDepartVisibles();
    expect(ctrl.appels).toBe(1);

    // ——— Refus 2 : discontinu (remplace le message) ———
    await declencherAjustement(user);
    await waitFor(() => {
      expect(texteEcran()).toContain(MSG_DISCONTINU.toLowerCase());
    });
    expect(texteEcran()).not.toContain(
      MSG_HORS_REFERENTIEL.toLowerCase(),
    );
    assertInfosDepartVisibles();
    expect(ctrl.appels).toBe(2);

    // ——— Accepté avec deux dépassements ———
    await declencherAjustement(user);
    await waitFor(() => {
      expect(texteEcran()).toMatch(/s5/);
    });
    expect(ctrl.appels).toBe(3);

    const t = texteEcran();
    // Six infos du nouveau trajet
    expect(t).toMatch(/s1/);
    expect(t).toMatch(/s5/);
    expect(t).not.toMatch(/s2/);
    expect(t).toMatch(/6\s*km|6000/);
    expect(t).toMatch(/900/);
    expect(t).toMatch(/difficile/);
    expect(t).toMatch(/défavorable|defavorable/);
    expect(t).toMatch(/11\s*h\s*00|11:00|07:00/);

    // Deux avertissements distincts
    expect(t).toMatch(/dénivel|denivel/);
    expect(t).toMatch(/difficult/);

    // Plus de message de refus
    expect(t).not.toContain(MSG_HORS_REFERENTIEL.toLowerCase());
    expect(t).not.toContain(MSG_DISCONTINU.toLowerCase());

    // Aucune confirmation bloquante (dialog)
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(
      screen.queryByRole("alertdialog"),
    ).toBeNull();

    // Actions validation et ajustement encore disponibles
    const valider =
      screen.queryByRole("button", { name: /valider/i }) ??
      screen.queryByRole("button", { name: /confirmer\s+le\s+trac/i }) ??
      screen.queryByRole("button", { name: /exporter\s+gpx/i });
    expect(valider, "action de validation disponible").toBeTruthy();

    const ajusterEncore =
      screen.queryByRole("button", { name: /ajuster/i }) ??
      screen.queryByRole("button", { name: /remplacer/i }) ??
      screen.queryByRole("button", { name: /modifier\s+le\s+trajet/i });
    expect(ajusterEncore, "action d'ajustement encore disponible").toBeTruthy();
  });
});
