/**
 * CASE-TRAIL-02 — Type de sortie, dénivelé et difficulté envoyés
 * (SPEC-TRAIL-01 AC-2, REQ-002, REQ-008 filtre difficulté facultatif).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée ; réponse serveur simulée (recherche acceptée).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailSearchForm` ← WEB-FT-010 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`) — via le formulaire
 * - Schéma critères ← SHD-SCH-005 ; types ← SHD-TYP-005
 *   (`signature-shared.md`)
 * - Types aller simple / aller-retour ← SHD-CST-004
 * - Fuseau La Réunion ← SHD-CST-007 ; chemins API ← SHD-CST-008
 * - Route `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailSearchForm } from "../../../src/components/features/trail/trail-search-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE. */
const FUSEAU_PROCESSUS = "UTC";
/** 15/01/2027 07h12 à La Réunion (UTC+4) = 03h12 UTC. */
const HORLOGE_0712_UTC = "2027-01-15T03:12:00.000Z";

const DEPART = "La Possession";
const ARRIVEE = "Mafate";
const DENIVELE_ESSAI_1 = 2500;
const DENIVELE_ESSAI_2 = 1800;
const DIFFICULTE_MOYEN = "moyen";

const CHEMIN_RECHERCHE = "/api/trail/recherche";

type RechercheCapturee = {
  url: string;
  method: string;
  corps: Record<string, unknown>;
};

type ControleFetch = {
  recherches: RechercheCapturee[];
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

function reponseRechercheAcceptee(): Response {
  return reponseJson(
    Object.freeze({
      acceptee: true,
      message: "recherche acceptée",
      itineraires: Object.freeze([]),
    }),
  );
}

function lireCorpsJson(init?: RequestInit): Promise<Record<string, unknown>> {
  if (!init?.body) return Promise.resolve({});
  if (typeof init.body === "string") {
    try {
      return Promise.resolve(JSON.parse(init.body) as Record<string, unknown>);
    } catch {
      return Promise.resolve({});
    }
  }
  if (init.body instanceof FormData) {
    const objet: Record<string, unknown> = {};
    init.body.forEach((valeur, cle) => {
      objet[cle] = valeur;
    });
    return Promise.resolve(objet);
  }
  return Promise.resolve({});
}

function monterFormulaireVierge(): void {
  render(<TrailSearchForm />);
}

function racineCriteres(
  corps: Record<string, unknown>,
): Record<string, unknown> {
  if (corps.criteres && typeof corps.criteres === "object") {
    return corps.criteres as Record<string, unknown>;
  }
  if (corps.recherche && typeof corps.recherche === "object") {
    return corps.recherche as Record<string, unknown>;
  }
  return corps;
}

function lireChamp(
  corps: Record<string, unknown>,
  cles: readonly string[],
): unknown {
  const racines = [corps, racineCriteres(corps)];
  for (const racine of racines) {
    for (const cle of cles) {
      if (cle in racine) return racine[cle];
    }
  }
  return undefined;
}

function normaliserLieu(valeur: unknown): string | null {
  if (valeur == null) return null;
  if (typeof valeur === "string") return valeur.trim();
  if (typeof valeur === "object") {
    const objet = valeur as Record<string, unknown>;
    const nom = objet.nom ?? objet.libelle ?? objet.label ?? objet.name;
    if (typeof nom === "string") return nom.trim();
  }
  return enTexte(valeur).trim();
}

function departDepuisCorps(corps: Record<string, unknown>): string | null {
  return normaliserLieu(
    lireChamp(corps, [
      "depart",
      "pointDepart",
      "point_depart",
      "lieuDepart",
      "from",
    ]),
  );
}

function arriveeDepuisCorps(corps: Record<string, unknown>): string | null {
  return normaliserLieu(
    lireChamp(corps, [
      "arrivee",
      "pointArrivee",
      "point_arrivee",
      "lieuArrivee",
      "to",
    ]),
  );
}

/**
 * Normalise le type de sortie vers « aller_simple » ou « aller_retour ».
 */
function typeSortieDepuisCorps(
  corps: Record<string, unknown>,
): "aller_simple" | "aller_retour" | null {
  const brut = lireChamp(corps, [
    "typeSortie",
    "type_sortie",
    "type",
    "allerRetour",
    "modeSortie",
  ]);
  if (brut == null) return null;
  if (typeof brut === "boolean") {
    return brut ? "aller_retour" : "aller_simple";
  }
  const texte = enTexte(brut)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s-]+/g, "_");
  if (
    texte === "aller_simple" ||
    texte === "simple" ||
    texte === "one_way" ||
    texte === "aller-simple"
  ) {
    return "aller_simple";
  }
  if (
    texte === "aller_retour" ||
    texte === "retour" ||
    texte === "round_trip" ||
    texte === "aller-retour"
  ) {
    return "aller_retour";
  }
  return null;
}

function deniveleDepuisCorps(corps: Record<string, unknown>): unknown {
  return lireChamp(corps, [
    "deniveleAccepte",
    "denivele_accepte",
    "denivele",
    "denivelePositif",
    "deniveleMax",
    "dPlus",
  ]);
}

/**
 * Difficulté maximale : `undefined` si absente (filtre facultatif),
 * sinon la valeur normalisée.
 */
function difficulteMaximaleDepuisCorps(
  corps: Record<string, unknown>,
): string | null | undefined {
  const cles = [
    "difficulteMaximale",
    "difficulte_maximale",
    "difficulteMax",
    "cotationMaximale",
    "filtreDifficulte",
  ] as const;
  const racines = [corps, racineCriteres(corps)];
  let present = false;
  let valeur: unknown = undefined;
  for (const racine of racines) {
    for (const cle of cles) {
      if (cle in racine) {
        present = true;
        valeur = racine[cle];
        break;
      }
    }
    if (present) break;
  }
  if (!present) return undefined;
  if (
    valeur == null ||
    valeur === "" ||
    valeur === "toutes" ||
    valeur === "Toutes"
  ) {
    return null;
  }
  return enTexte(valeur)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

async function saisirLieu(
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
  expect(champ, `champ lieu (${valeur}) attendu`).toBeTruthy();
  await user.clear(champ!);
  await user.type(champ!, valeur);
}

async function choisirTypeSortie(
  user: ReturnType<typeof userEvent.setup>,
  libelle: RegExp,
): Promise<void> {
  const choix =
    screen.queryByRole("radio", { name: libelle }) ??
    screen.queryByLabelText(libelle) ??
    screen.queryByRole("button", { name: libelle });
  expect(choix, `choix type de sortie ${libelle} attendu`).toBeTruthy();
  await user.click(choix!);
}

async function saisirDenivele(
  user: ReturnType<typeof userEvent.setup>,
  metres: number,
): Promise<void> {
  const champ =
    screen.queryByLabelText(/dénivelé/i) ??
    screen.queryByRole("spinbutton", { name: /dénivelé/i }) ??
    screen.queryByRole("textbox", { name: /dénivelé/i });
  expect(champ, "champ dénivelé accepté attendu").toBeTruthy();
  await user.clear(champ!);
  await user.type(champ!, String(metres));
}

async function nePasChoisirDifficulte(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  // Filtre facultatif : laisser « Toutes » / aucune cotation, ou ne rien toucher
  const select =
    screen.queryByLabelText(/difficulté\s+maximale/i) ??
    screen.queryByRole("combobox", { name: /difficulté/i });
  if (select instanceof HTMLSelectElement) {
    const optionToutes =
      Array.from(select.options).find((o) =>
        /toutes|aucune|sans|—|-/.test(o.text),
      ) ?? select.options[0];
    if (optionToutes) {
      await user.selectOptions(select, optionToutes.value);
    }
    return;
  }
  const radioToutes = screen.queryByRole("radio", {
    name: /toutes|aucune\s+difficulté|sans\s+limite/i,
  });
  if (radioToutes) {
    await user.click(radioToutes);
  }
  // Sinon : ne rien faire (aucune difficulté pré-sélectionnée attendue)
}

async function choisirDifficulteMoyen(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const select =
    screen.queryByLabelText(/difficulté\s+maximale/i) ??
    screen.queryByRole("combobox", { name: /difficulté/i });
  if (select instanceof HTMLSelectElement) {
    const option = Array.from(select.options).find((o) =>
      /moyen/i.test(o.text),
    );
    expect(option, "option difficulté « moyen » attendue").toBeTruthy();
    await user.selectOptions(select, option!.value);
    return;
  }
  const choix =
    screen.queryByRole("radio", { name: /^moyen$/i }) ??
    screen.queryByRole("option", { name: /^moyen$/i }) ??
    screen.queryByLabelText(/^moyen$/i);
  expect(choix, "choix difficulté « moyen » attendu").toBeTruthy();
  await user.click(choix!);
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", {
      name: /construire\s+l['']itinéraire|lancer\s+la\s+recherche|rechercher/i,
    }) ?? screen.queryByRole("button", { name: /itinéraire|recherche/i });
  expect(bouton, "bouton de lancement attendu").toBeTruthy();
  await user.click(bouton!);
}

async function preparerDepartArrivee(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await saisirLieu(
    user,
    [/^départ$/i, /point\s+de\s+départ|lieu\s+de\s+départ|départ/i],
    DEPART,
  );
  await saisirLieu(
    user,
    [/^arrivée$/i, /point\s+d'arrivée|lieu\s+d'arrivée|arrivée/i],
    ARRIVEE,
  );
}

describe("CASE-TRAIL-02 — critères envoyés avec la recherche", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "les tests s'exécutent en UTC (ADR-011)",
    ).toBe(FUSEAU_PROCESSUS);

    controle = { recherches: [] };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      async (entree: RequestInfo | URL, init?: RequestInit) => {
        const url = urlDepuisEntree(entree);
        const method = (init?.method ?? "GET").toUpperCase();

        if (url.includes("/api/session") && method === "GET") {
          return reponseJson(
            Object.freeze({
              connecte: true,
              identifiant: "utilisateur-test@exemple.re",
              roles: [ROLE_UTILISATEUR],
            }),
          );
        }

        if (url.includes(CHEMIN_RECHERCHE) && method === "POST") {
          const corps = await lireCorpsJson(init);
          controle.recherches.push(
            Object.freeze({
              url,
              method,
              corps: Object.freeze({ ...corps }),
            }),
          );
          return reponseRechercheAcceptee();
        }

        if (method === "GET") {
          return reponseJson(Object.freeze({}));
        }
        return reponseJson(Object.freeze({ message: "non prévu" }), 404);
      },
    );
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_02_criteres_envoyes_avec_la_recherche", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    // ------------------------------------------------------------------
    // Essai 1 — Aller simple, 2 500 m, aucune difficulté maximale
    // ------------------------------------------------------------------
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));
    monterFormulaireVierge();

    await preparerDepartArrivee(user);
    // Choix explicite du type (sans dépendre du défaut)
    await choisirTypeSortie(user, /aller\s*simple/i);
    await saisirDenivele(user, DENIVELE_ESSAI_1);
    await nePasChoisirDifficulte(user);

    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.recherches.length,
        "une seule recherche envoyée (essai 1)",
      ).toBe(1);
    });

    const envoi1 = controle.recherches[0]!;
    expect(departDepuisCorps(envoi1.corps)).toBe(DEPART);
    expect(arriveeDepuisCorps(envoi1.corps)).toBe(ARRIVEE);
    expect(typeSortieDepuisCorps(envoi1.corps)).toBe("aller_simple");

    const denivele1 = deniveleDepuisCorps(envoi1.corps);
    expect(typeof denivele1, "dénivelé envoyé est un nombre").toBe("number");
    expect(denivele1).toBe(DENIVELE_ESSAI_1);
    // Pas de division / multiplication (toute la sortie)
    expect(denivele1).not.toBe(DENIVELE_ESSAI_1 / 2);
    expect(denivele1).not.toBe(DENIVELE_ESSAI_1 * 2);

    const difficulte1 = difficulteMaximaleDepuisCorps(envoi1.corps);
    expect(
      difficulte1 === undefined || difficulte1 === null,
      "aucun filtre de difficulté (absent ou null)",
    ).toBe(true);
    expect(difficulte1).not.toBe(DIFFICULTE_MOYEN);
    expect(difficulte1).not.toBe("facile");
    expect(difficulte1).not.toBe("difficile");

    // ------------------------------------------------------------------
    // Essai 2 — Nouveau formulaire : aller-retour, 1 800 m, « moyen »
    // ------------------------------------------------------------------
    cleanup();
    controle.recherches = [];
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));
    monterFormulaireVierge();

    await preparerDepartArrivee(user);
    await choisirTypeSortie(user, /aller\s*[- ]?retour/i);
    await saisirDenivele(user, DENIVELE_ESSAI_2);
    await choisirDifficulteMoyen(user);

    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.recherches.length,
        "une seule recherche envoyée (essai 2)",
      ).toBe(1);
    });

    const envoi2 = controle.recherches[0]!;
    expect(departDepuisCorps(envoi2.corps)).toBe(DEPART);
    expect(arriveeDepuisCorps(envoi2.corps)).toBe(ARRIVEE);
    expect(typeSortieDepuisCorps(envoi2.corps)).toBe("aller_retour");

    const denivele2 = deniveleDepuisCorps(envoi2.corps);
    expect(typeof denivele2, "dénivelé envoyé est un nombre").toBe("number");
    expect(denivele2).toBe(DENIVELE_ESSAI_2);
    // Échoue si multiplié/divisé par 2 en aller-retour
    expect(denivele2).not.toBe(DENIVELE_ESSAI_2 * 2);
    expect(denivele2).not.toBe(DENIVELE_ESSAI_2 / 2);

    const difficulte2 = difficulteMaximaleDepuisCorps(envoi2.corps);
    expect(difficulte2).toBe(DIFFICULTE_MOYEN);
  });
});
