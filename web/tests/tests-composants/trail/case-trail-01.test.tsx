/**
 * CASE-TRAIL-01 — Heure pré-remplie et date du jour non modifiable
 * (SPEC-TRAIL-01 AC-1, REQ-001, R-18 ; remise à jour au lancement ;
 * indication de modification P-2).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée (`vi.setSystemTime`), fuseau processus UTC ;
 * réponse serveur simulée (recherche acceptée).
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailSearchForm` ← WEB-FT-010 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`) — via le formulaire
 * - Page hôte éventuelle ← WEB-PG-007 (`signature-web-src.md`)
 * - Schéma critères ← SHD-SCH-005 ; types ← SHD-TYP-005
 *   (`signature-shared.md`)
 * - Fuseau La Réunion ← SHD-CST-007 ; chemins API ← SHD-CST-008
 * - Route `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 */
import {
  act,
  cleanup,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TrailSearchForm } from "../../../src/components/features/trail/trail-search-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE — fuseau métier La Réunion (UTC+4), tests en UTC. */
const FUSEAU_PROCESSUS = "UTC";
const JOUR_AFFICHE = "15/01/2027";
const DEPART = "La Possession";
const ARRIVEE = "Mafate";
const DENIVELE_ACCEPTE = 2500;

/** 15/01/2027 07h12 à La Réunion = 03h12 UTC. */
const OUVERTURE_0712_UTC = "2027-01-15T03:12:00.000Z";
/** 15/01/2027 07h15 à La Réunion = 03h15 UTC. */
const LANCEMENT_0715_UTC = "2027-01-15T03:15:00.000Z";
/** 15/01/2027 02h30 à La Réunion = 22h30 UTC la veille. */
const OUVERTURE_0230_UTC = "2027-01-14T22:30:00.000Z";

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

/**
 * Réponse simulée « recherche acceptée » (Données CASE).
 * Contenu minimal : ce cas ne vérifie pas l'itinéraire.
 */
function reponseRechercheAcceptee(): Response {
  return reponseJson(
    Object.freeze({
      acceptee: true,
      message: "recherche acceptée",
      itineraires: Object.freeze([]),
    }),
  );
}

function lireCorpsJson(
  init?: RequestInit,
): Promise<Record<string, unknown>> {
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

function monterFormulaire(): void {
  // Formulaire départ → arrivée (WEB-FT-010), piloté par useTrailSearch (WEB-HK-007)
  render(<TrailSearchForm />);
}

function champHeureDepart(): HTMLElement {
  const champ =
    screen.queryByLabelText(/heure\s+de\s+départ/i) ??
    screen.queryByRole("textbox", { name: /heure\s+de\s+départ/i }) ??
    screen.queryByRole("spinbutton", { name: /heure\s+de\s+départ/i }) ??
    document.querySelector(
      'input[type="time"][name*="heure" i], input[type="time"][aria-label*="heure" i], input[name*="heureDepart" i]',
    );
  expect(champ, "champ heure de départ attendu").toBeTruthy();
  return champ as HTMLElement;
}

function valeurHeureAffichee(champ: HTMLElement): string {
  if (champ instanceof HTMLInputElement) {
    return champ.value;
  }
  return (champ.textContent ?? "").trim();
}

/**
 * Normalise une heure affichée ou envoyée vers « HHhMM » (ex. 07h12).
 */
function normaliserHeureHhMm(brute: unknown): string | null {
  if (brute == null) return null;
  if (typeof brute === "number" && Number.isFinite(brute)) {
    const total = Math.trunc(brute);
    const h = Math.floor(total / 60);
    const m = total % 60;
    return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
  }
  const texte = enTexte(brute).trim();
  const matchHm = texte.match(/(\d{1,2})\s*[h:]\s*(\d{2})/i);
  if (matchHm) {
    return `${matchHm[1]!.padStart(2, "0")}h${matchHm[2]}`;
  }
  const iso = texte.match(/T(\d{2}):(\d{2})/);
  if (iso) {
    // Instant ISO : convertir en heure de La Réunion (UTC+4)
    const date = new Date(texte);
    if (!Number.isNaN(date.getTime())) {
      const utcH = date.getUTCHours();
      const utcM = date.getUTCMinutes();
      const totalMin = (utcH * 60 + utcM + 4 * 60) % (24 * 60);
      const h = Math.floor(totalMin / 60);
      const m = totalMin % 60;
      return `${String(h).padStart(2, "0")}h${String(m).padStart(2, "0")}`;
    }
    return `${iso[1]}h${iso[2]}`;
  }
  return null;
}

function heureDepuisCorps(corps: Record<string, unknown>): string | null {
  const candidats = [
    corps.heureDepart,
    corps.heure_depart,
    corps.heure,
    corps.departureTime,
    (corps.criteres as Record<string, unknown> | undefined)?.heureDepart,
    (corps.criteres as Record<string, unknown> | undefined)?.heure,
  ];
  for (const candidat of candidats) {
    const normalise = normaliserHeureHhMm(candidat);
    if (normalise) return normalise;
  }
  return null;
}

/**
 * Indication « heure modifiée » (P-2) : le nom exact du champ n'est pas
 * exigé (CASE « Ce que ce cas ne vérifie pas »).
 */
function indicationHeureModifiee(
  corps: Record<string, unknown>,
): boolean | null {
  const sources: unknown[] = [
    corps,
    corps.criteres,
    corps.recherche,
    corps.payload,
  ];
  const cles = [
    "heureModifiee",
    "heure_modifiee",
    "heureDepartModifiee",
    "heure_depart_modifiee",
    "modifiee",
    "heureAEteModifiee",
    "userModifiedDepartureTime",
    "departureTimeModified",
  ];
  for (const source of sources) {
    if (!source || typeof source !== "object") continue;
    const objet = source as Record<string, unknown>;
    for (const cle of cles) {
      if (cle in objet) {
        const valeur = objet[cle];
        if (typeof valeur === "boolean") return valeur;
        if (valeur === "true" || valeur === 1 || valeur === "1") return true;
        if (valeur === "false" || valeur === 0 || valeur === "0") return false;
      }
    }
  }
  return null;
}

function dateAfficheeContientJourAttendu(): boolean {
  const texte = document.body.textContent ?? "";
  // Formats acceptés pour « 15/01/2027 » à La Réunion (pas la veille UTC)
  return (
    texte.includes("15/01/2027") ||
    texte.includes("15/01/27") ||
    /15\s*[/.-]\s*01\s*[/.-]\s*2027/.test(texte) ||
    /15\s+janvier\s+2027/i.test(texte)
  );
}

function dateAfficheeEstVeilleUtc(): boolean {
  const texte = document.body.textContent ?? "";
  return (
    texte.includes("14/01/2027") ||
    texte.includes("14/01/27") ||
    /14\s*[/.-]\s*01\s*[/.-]\s*2027/.test(texte) ||
    /14\s+janvier\s+2027/i.test(texte)
  );
}

/**
 * Aucun champ ni bouton ne permet de choisir une autre date (AC-1 / R-18).
 */
function assertAucunSelecteurDeDate(): void {
  const inputsDate = document.querySelectorAll('input[type="date"]');
  expect(
    inputsDate.length,
    "aucun input[type=date] (date du jour non modifiable)",
  ).toBe(0);

  const selecteurs = screen.queryAllByRole("button", {
    name: /choisir.*date|autre\s+date|calendrier|date\s+de\s+sortie|demain/i,
  });
  expect(
    selecteurs.length,
    "aucun bouton pour choisir une autre date",
  ).toBe(0);

  const champsDate = screen.queryAllByLabelText(
    /date\s+de\s+(la\s+)?sortie|date\s+de\s+départ|choisir\s+une\s+date/i,
  );
  for (const champ of champsDate) {
    if (champ instanceof HTMLInputElement) {
      expect(
        champ.disabled || champ.readOnly || champ.type === "hidden",
        "un champ date éventuel doit être non modifiable",
      ).toBe(true);
    }
  }
}

async function remplirCriteresSansToucherHeure(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const depart =
    screen.queryByLabelText(/^départ$/i) ??
    screen.queryByLabelText(/point\s+de\s+départ|lieu\s+de\s+départ/i) ??
    screen.queryByRole("textbox", { name: /départ/i });
  expect(depart, "champ départ attendu").toBeTruthy();
  await user.clear(depart!);
  await user.type(depart!, DEPART);

  const arrivee =
    screen.queryByLabelText(/^arrivée$/i) ??
    screen.queryByLabelText(/point\s+d'arrivée|lieu\s+d'arrivée/i) ??
    screen.queryByRole("textbox", { name: /arrivée/i });
  expect(arrivee, "champ arrivée attendu").toBeTruthy();
  await user.clear(arrivee!);
  await user.type(arrivee!, ARRIVEE);

  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) {
    await user.click(allerSimple);
  }

  const denivele =
    screen.queryByLabelText(/dénivelé/i) ??
    screen.queryByRole("spinbutton", { name: /dénivelé/i }) ??
    screen.queryByRole("textbox", { name: /dénivelé/i });
  expect(denivele, "champ dénivelé accepté attendu").toBeTruthy();
  await user.clear(denivele!);
  await user.type(denivele!, String(DENIVELE_ACCEPTE));
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", {
      name: /construire\s+l['']itinéraire|lancer\s+la\s+recherche|rechercher/i,
    }) ??
    screen.queryByRole("button", { name: /itinéraire|recherche/i });
  expect(bouton, "bouton de lancement de la recherche attendu").toBeTruthy();
  await user.click(bouton!);
}

async function saisirHeure(
  user: ReturnType<typeof userEvent.setup>,
  champ: HTMLElement,
  heure: string,
): Promise<void> {
  // Saisie utilisateur (08h00) — sans muter l'état React directement
  const valeurInput = heure.replace("h", ":");
  if (champ instanceof HTMLInputElement && champ.type === "time") {
    await user.clear(champ);
    await user.type(champ, valeurInput);
    // Certains navigateurs jsdom exigent un changement explicite
    if (champ.value !== valeurInput) {
      await user.click(champ);
      champ.focus();
      await user.keyboard("{Control>}a{/Control}");
      await user.keyboard(valeurInput);
    }
    if (champ.value !== valeurInput) {
      // Dernier recours Testing Library : event change (pas setState)
      await userEvent.clear(champ);
      // eslint-disable-next-line @typescript-eslint/require-await -- act async : vide les promesses en attente (React)
      await act(async () => {
        champ.dispatchEvent(new Event("focus", { bubbles: true }));
        (champ).value = valeurInput;
        champ.dispatchEvent(new Event("input", { bubbles: true }));
        champ.dispatchEvent(new Event("change", { bubbles: true }));
      });
    }
    expect(
      normaliserHeureHhMm((champ).value),
      `heure saisie ${heure}`,
    ).toBe(heure);
    return;
  }
  await user.clear(champ);
  await user.type(champ, heure);
}

describe("CASE-TRAIL-01 — heure pré-remplie et date du jour non modifiable", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "les tests s'exécutent en UTC (ADR-011)",
    ).toBe(FUSEAU_PROCESSUS);

    controle = { recherches: [] };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));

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

        // Autres appels éventuels (réglages, santé) : réponse neutre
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

  it("test_CASE_TRAIL_01_heure_preremplie_et_date_du_jour", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    // ------------------------------------------------------------------
    // Essai 1 — Heure non modifiée : ouverture 07h12, lancement 07h15
    // ------------------------------------------------------------------
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));
    monterFormulaire();

    const heure1 = champHeureDepart();
    expect(
      normaliserHeureHhMm(valeurHeureAffichee(heure1)),
      "heure pré-remplie à l'ouverture = 07h12",
    ).toBe("07h12");
    expect(
      dateAfficheeContientJourAttendu(),
      `date affichée ${JOUR_AFFICHE}`,
    ).toBe(true);
    expect(
      dateAfficheeEstVeilleUtc(),
      "la date affichée ne doit pas être celle de la veille UTC",
    ).toBe(false);
    assertAucunSelecteurDeDate();

    // Remplit les autres champs SANS modifier l'heure
    await remplirCriteresSansToucherHeure(user);
    expect(
      normaliserHeureHhMm(valeurHeureAffichee(champHeureDepart())),
      "heure toujours 07h12 après saisie des autres champs",
    ).toBe("07h12");

    // Avance l'horloge simulée à 07h15 (sans attente réelle)
    // eslint-disable-next-line @typescript-eslint/require-await -- act async : vide les promesses en attente (React)
    await act(async () => {
      vi.setSystemTime(new Date(LANCEMENT_0715_UTC));
    });

    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.recherches.length,
        "une seule recherche envoyée (essai 1)",
      ).toBe(1);
    });

    const envoi1 = controle.recherches[0]!;
    expect(
      heureDepuisCorps(envoi1.corps),
      "heure envoyée = 07h15 (heure du lancement, pas 07h12)",
    ).toBe("07h15");
    expect(
      indicationHeureModifiee(envoi1.corps),
      "indique que l'utilisateur n'a pas modifié l'heure (P-2)",
    ).toBe(false);

    // ------------------------------------------------------------------
    // Essai 2 — Heure modifiée : choix 08h00, lancement à 07h15
    // ------------------------------------------------------------------
    cleanup();
    controle.recherches = [];
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));
    monterFormulaire();

    await remplirCriteresSansToucherHeure(user);
    await saisirHeure(user, champHeureDepart(), "08h00");

    // eslint-disable-next-line @typescript-eslint/require-await -- act async : vide les promesses en attente (React)
    await act(async () => {
      vi.setSystemTime(new Date(LANCEMENT_0715_UTC));
    });

    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.recherches.length,
        "une seule recherche envoyée (essai 2)",
      ).toBe(1);
    });

    const envoi2 = controle.recherches[0]!;
    expect(
      heureDepuisCorps(envoi2.corps),
      "heure envoyée = 08h00 (choix utilisateur conservé)",
    ).toBe("08h00");
    expect(
      indicationHeureModifiee(envoi2.corps),
      "indique que l'utilisateur a modifié l'heure (P-2)",
    ).toBe(true);

    // ------------------------------------------------------------------
    // Essai 3 — Date différente en UTC : ouverture 02h30 (veille UTC)
    // ------------------------------------------------------------------
    cleanup();
    controle.recherches = [];
    vi.setSystemTime(new Date(OUVERTURE_0230_UTC));
    monterFormulaire();

    const heure3 = champHeureDepart();
    expect(
      normaliserHeureHhMm(valeurHeureAffichee(heure3)),
      "heure pré-remplie à 02h30 (La Réunion)",
    ).toBe("02h30");
    expect(
      dateAfficheeContientJourAttendu(),
      `date affichée ${JOUR_AFFICHE} (pas le 14/01 UTC)`,
    ).toBe(true);
    expect(
      dateAfficheeEstVeilleUtc(),
      "échoue si la date affichée est volontairement calculée en UTC",
    ).toBe(false);
    assertAucunSelecteurDeDate();

    // Aucune recherche attendue pour ce troisième essai (affichage seul)
    expect(controle.recherches.length).toBe(0);
  });
});
