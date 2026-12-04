/**
 * CASE-TRAIL-67 — Critères envoyés par le formulaire de suggestion
 * (SPEC-TRAIL-04 AC-5, AC-9 interface ; cas limites 4 et 6 ;
 * REQ-001, REQ-002, REQ-010).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée (`vi.setSystemTime`), fuseau processus UTC ;
 * réponse serveur simulée (recherche acceptée).
 *
 * Frontière : formulaire départ→arrivée → TRAIL-01/02 ; serveur →
 * TRAIL-33/41/52 ; niveau pré-rempli → TRAIL-16/66 ; erreurs → TRAIL-78.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `RouteSuggestionForm` ← WEB-FT-011 (`signature-web-components.md`)
 * - `useRouteSuggestion` ← WEB-HK-008 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`) — via le formulaire
 * - Schéma critères ← SHD-SCH-005 ; types ← SHD-TYP-005
 *   (`signature-shared.md`)
 * - Modes / types sortie ← SHD-CST-004 ; fuseau ← SHD-CST-007 ;
 *   chemins API ← SHD-CST-008
 * - Route `POST /api/trail/suggestion` ← SRV-CTL-004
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

import { RouteSuggestionForm } from "../../../src/components/features/trail/route-suggestion-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE — fuseau métier La Réunion (UTC+4), tests en UTC. */
const FUSEAU_PROCESSUS = "UTC";
/** 15/01/2027 07h12 à La Réunion = 03h12 UTC. */
const OUVERTURE_0712_UTC = "2027-01-15T03:12:00.000Z";
/** 15/01/2027 07h15 à La Réunion = 03h15 UTC. */
const LANCEMENT_0715_UTC = "2027-01-15T03:15:00.000Z";

const DEPART = "La Possession";
const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_INTERMEDIAIRE = "intermediaire";
const NIVEAU_CONFIRME = "confirme";
const NIVEAUX_TEST = Object.freeze([
  NIVEAU_DEBUTANT,
  NIVEAU_INTERMEDIAIRE,
  NIVEAU_CONFIRME,
] as const);

const DIFFICULTE_MOYEN = "moyen";
const DENIVELE_1800 = 1800;

const CHEMIN_SUGGESTION = "/api/trail/suggestion";

type RequeteCapturee = {
  url: string;
  method: string;
  corps: Record<string, unknown>;
};

type ControleFetch = {
  suggestions: RequeteCapturee[];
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

/** Réponse simulée « recherche acceptée » (Données CASE). */
function reponseSuggestionAcceptee(): Response {
  return reponseJson(
    Object.freeze({
      acceptee: true,
      message: "recherche acceptée",
      trace: Object.freeze({}),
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

/**
 * Nouveau formulaire à chaque essai (revue CASE).
 * Niveau par défaut « débutant » (Données) — pré-remplissage hors scope.
 */
function monterFormulaireSuggestion(): void {
  render(
    <RouteSuggestionForm
      profil={Object.freeze({ vma: null })}
      niveauParDefaut={NIVEAU_DEBUTANT}
      niveaux={NIVEAUX_TEST}
    />,
  );
}

function racineCriteres(
  corps: Record<string, unknown>,
): Record<string, unknown> {
  if (corps.criteres && typeof corps.criteres === "object") {
    return corps.criteres as Record<string, unknown>;
  }
  if (corps.suggestion && typeof corps.suggestion === "object") {
    return corps.suggestion as Record<string, unknown>;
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

function champPresent(
  corps: Record<string, unknown>,
  cles: readonly string[],
): boolean {
  const racines = [corps, racineCriteres(corps)];
  for (const racine of racines) {
    for (const cle of cles) {
      if (cle in racine) {
        const v = racine[cle];
        if (v != null && v !== "" && v !== false) return true;
      }
    }
  }
  return false;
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
    texte === "one_way"
  ) {
    return "aller_simple";
  }
  if (
    texte === "aller_retour" ||
    texte === "retour" ||
    texte === "round_trip"
  ) {
    return "aller_retour";
  }
  return null;
}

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

function indicationHeureModifiee(
  corps: Record<string, unknown>,
): boolean | null {
  const sources: unknown[] = [
    corps,
    corps.criteres,
    corps.suggestion,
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

function normaliserNiveau(valeur: unknown): string | null {
  if (valeur == null) return null;
  const texte = enTexte(valeur)
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[\s-]+/g, "_");
  if (texte.includes("debutant")) return NIVEAU_DEBUTANT;
  if (texte.includes("intermediaire")) return NIVEAU_INTERMEDIAIRE;
  if (texte.includes("confirme")) return NIVEAU_CONFIRME;
  return texte;
}

function niveauDepuisCorps(corps: Record<string, unknown>): string | null {
  if (
    !champPresent(corps, [
      "niveauSouhaite",
      "niveau_souhaite",
      "niveauChoisi",
      "niveau",
      "level",
    ])
  ) {
    return null;
  }
  return normaliserNiveau(
    lireChamp(corps, [
      "niveauSouhaite",
      "niveau_souhaite",
      "niveauChoisi",
      "niveau",
      "level",
    ]),
  );
}

function distanceMinDepuisCorps(corps: Record<string, unknown>): unknown {
  return lireChamp(corps, [
    "distanceMinKm",
    "distance_min_km",
    "distanceMin",
    "distanceMinM",
    "distance_min_m",
  ]);
}

function distanceMaxDepuisCorps(corps: Record<string, unknown>): unknown {
  return lireChamp(corps, [
    "distanceMaxKm",
    "distance_max_km",
    "distanceMax",
    "distanceMaxM",
    "distance_max_m",
  ]);
}

/** Convertit une borne distance en km (nombre), si présente. */
function enKm(valeur: unknown): number | null {
  if (typeof valeur !== "number" || !Number.isFinite(valeur)) return null;
  // Si ≥ 1000, probablement en mètres
  if (valeur >= 1000) return valeur / 1000;
  return valeur;
}

function plageDistancePresente(corps: Record<string, unknown>): boolean {
  return (
    champPresent(corps, [
      "distanceMinKm",
      "distance_min_km",
      "distanceMin",
      "distanceMinM",
      "distance_min_m",
      "distanceMaxKm",
      "distance_max_km",
      "distanceMax",
      "distanceMaxM",
      "distance_max_m",
    ])
  );
}

function deniveleDepuisCorps(corps: Record<string, unknown>): unknown {
  return lireChamp(corps, [
    "deniveleAccepte",
    "denivele_accepte",
    "deniveleAccepteM",
    "denivele",
    "denivelePositif",
    "deniveleMax",
    "dPlus",
  ]);
}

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
  if (champ instanceof HTMLInputElement) return champ.value;
  return (champ.textContent ?? "").trim();
}

function dateAfficheeContientJourAttendu(): boolean {
  const texte = document.body.textContent ?? "";
  return (
    texte.includes("15/01/2027") ||
    texte.includes("15/01/27") ||
    /15\s*[/.-]\s*01\s*[/.-]\s*2027/.test(texte) ||
    /15\s+janvier\s+2027/i.test(texte)
  );
}

function assertAucunSelecteurDeDate(): void {
  const inputsDate = document.querySelectorAll('input[type="date"]');
  expect(
    inputsDate.length,
    "aucun input[type=date] (date du jour non modifiable)",
  ).toBe(0);
  const selecteurs = screen.queryAllByRole("button", {
    name: /choisir.*date|autre\s+date|calendrier|date\s+de\s+sortie|demain/i,
  });
  expect(selecteurs.length, "aucun bouton pour choisir une autre date").toBe(
    0,
  );
}

async function saisirDepart(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const champ =
    screen.queryByLabelText(/^départ$/i) ??
    screen.queryByRole("textbox", {
      name: /point\s+de\s+départ|lieu\s+de\s+départ|départ/i,
    }) ??
    screen.queryByRole("combobox", { name: /départ/i });
  expect(champ, "champ départ attendu").toBeTruthy();
  await user.clear(champ!);
  await user.type(champ!, DEPART);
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
  expect(choix, "choix du mode par distance attendu").toBeTruthy();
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
  expect(choix, "choix du mode par niveau attendu").toBeTruthy();
  await user.click(choix!);
}

async function saisirPlageDistance(
  user: ReturnType<typeof userEvent.setup>,
  minKm: number,
  maxKm: number,
): Promise<void> {
  const min =
    screen.queryByLabelText(/distance\s+minimale|minimum|de\s+\(/i) ??
    screen.queryByRole("spinbutton", { name: /min/i }) ??
    document.querySelector(
      'input[name*="distanceMin" i], input[name*="distance_min" i], [data-testid*="distance-min" i]',
    );
  const max =
    screen.queryByLabelText(/distance\s+maximale|maximum|à\s+\)/i) ??
    screen.queryByRole("spinbutton", { name: /max/i }) ??
    document.querySelector(
      'input[name*="distanceMax" i], input[name*="distance_max" i], [data-testid*="distance-max" i]',
    );
  expect(min, "champ distance minimale attendu").toBeTruthy();
  expect(max, "champ distance maximale attendu").toBeTruthy();
  await user.clear(min as HTMLElement);
  await user.type(min as HTMLElement, String(minKm));
  await user.clear(max as HTMLElement);
  await user.type(max as HTMLElement, String(maxKm));
}

async function choisirNiveau(
  user: ReturnType<typeof userEvent.setup>,
  niveau: string,
): Promise<void> {
  const libelle =
    niveau === NIVEAU_DEBUTANT
      ? /débutant/i
      : niveau === NIVEAU_INTERMEDIAIRE
        ? /intermédiaire/i
        : /confirmé/i;

  const champ =
    screen.queryByLabelText(/niveau\s+souhaité|niveau/i) ??
    screen.queryByRole("combobox", { name: /niveau/i }) ??
    document.querySelector(
      'select[name*="niveau" i], [data-testid*="niveau" i]',
    );
  expect(champ, "contrôle de niveau attendu").toBeTruthy();

  if (champ instanceof HTMLSelectElement) {
    const option = Array.from(champ.options).find(
      (o) => libelle.test(o.text) || libelle.test(o.value),
    );
    expect(option, `option niveau « ${niveau} » attendue`).toBeTruthy();
    await user.selectOptions(champ, option!.value);
    return;
  }

  const radio =
    screen.queryByRole("radio", { name: libelle }) ??
    screen.queryByLabelText(libelle);
  if (radio) {
    await user.click(radio);
    return;
  }

  await user.click(champ as HTMLElement);
  const option =
    screen.queryByRole("option", { name: libelle }) ??
    screen.queryByText(libelle);
  expect(option, `choix niveau « ${niveau} » attendu`).toBeTruthy();
  await user.click(option!);
}

async function saisirHeure(
  user: ReturnType<typeof userEvent.setup>,
  heure: string,
): Promise<void> {
  const champ = champHeureDepart();
  const valeurInput = heure.replace("h", ":");
  if (champ instanceof HTMLInputElement && champ.type === "time") {
    await user.clear(champ);
    await user.type(champ, valeurInput);
    return;
  }
  await user.clear(champ);
  await user.type(champ, heure);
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
      name: /suggérer\s+une\s+trace|lancer\s+la\s+recherche|rechercher|suggérer/i,
    }) ??
    screen.queryByRole("button", { name: /suggestion|recherche|trace/i });
  expect(bouton, "bouton de lancement attendu").toBeTruthy();
  await user.click(bouton!);
}

function assertPasDistanceEtNiveauEnsemble(
  corps: Record<string, unknown>,
  libelle: string,
): void {
  const aDistance = plageDistancePresente(corps);
  const aNiveau = niveauDepuisCorps(corps) != null;
  expect(
    !(aDistance && aNiveau),
    `${libelle} : distance et niveau jamais ensemble`,
  ).toBe(true);
}

describe("CASE-TRAIL-67 — critères envoyés par la suggestion", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "les tests s'exécutent en UTC (ADR-011)",
    ).toBe(FUSEAU_PROCESSUS);

    controle = { suggestions: [] };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      async (entree: RequestInfo | URL, init?: RequestInit) => {
        const url = urlDepuisEntree(entree);
        const method = (init?.method ?? "GET").toUpperCase();

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          if (method === "GET") {
            return reponseJson(
              Object.freeze({
                connecte: true,
                identifiant: "utilisateur-test@exemple.re",
                roles: [ROLE_UTILISATEUR],
              }),
            );
          }
        }

        if (url.includes(CHEMIN_SUGGESTION) && method === "POST") {
          const corps = await lireCorpsJson(init);
          controle.suggestions.push(
            Object.freeze({
              url,
              method,
              corps: Object.freeze({ ...corps }),
            }),
          );
          return reponseSuggestionAcceptee();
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

  it("test_CASE_TRAIL_67_criteres_envoyes_par_la_suggestion", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    // ------------------------------------------------------------------
    // Essai 1 — Distance 40–50, aller-retour, sans filtre ; heure non modifiée
    // ------------------------------------------------------------------
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));
    monterFormulaireSuggestion();
    await saisirDepart(user);

    expect(
      normaliserHeureHhMm(valeurHeureAffichee(champHeureDepart())),
      "heure affichée à l'ouverture = 07h12",
    ).toBe("07h12");
    expect(dateAfficheeContientJourAttendu(), "date 15/01/2027").toBe(true);
    assertAucunSelecteurDeDate();

    await choisirModeParDistance(user);
    await choisirTypeSortie(user, /aller\s*[- ]?retour/i);
    await saisirPlageDistance(user, 40, 50);
    // Filtres : ne pas remplir

    vi.setSystemTime(new Date(LANCEMENT_0715_UTC));
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une seule recherche (essai 1)",
      ).toBe(1);
    });

    const envoi1 = controle.suggestions[0]!;
    expect(departDepuisCorps(envoi1.corps)).toBe(DEPART);
    expect(typeSortieDepuisCorps(envoi1.corps)).toBe("aller_retour");
    expect(heureDepuisCorps(envoi1.corps)).toBe("07h15");
    expect(heureDepuisCorps(envoi1.corps)).not.toBe("07h12");
    expect(indicationHeureModifiee(envoi1.corps)).toBe(false);

    const min1 = enKm(distanceMinDepuisCorps(envoi1.corps));
    const max1 = enKm(distanceMaxDepuisCorps(envoi1.corps));
    expect(typeof distanceMinDepuisCorps(envoi1.corps)).toBe("number");
    expect(typeof distanceMaxDepuisCorps(envoi1.corps)).toBe("number");
    expect(min1).toBe(40);
    expect(max1).toBe(50);

    expect(niveauDepuisCorps(envoi1.corps)).toBeNull();
    expect(
      deniveleDepuisCorps(envoi1.corps) == null ||
        deniveleDepuisCorps(envoi1.corps) === "",
      "aucun dénivelé accepté",
    ).toBe(true);
    const diff1 = difficulteMaximaleDepuisCorps(envoi1.corps);
    expect(diff1 === undefined || diff1 === null).toBe(true);
    assertPasDistanceEtNiveauEnsemble(envoi1.corps, "essai 1");

    // ------------------------------------------------------------------
    // Essai 2 — Distance puis mode niveau + filtres ; heure 08h00 modifiée
    // ------------------------------------------------------------------
    cleanup();
    controle.suggestions = [];
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));
    monterFormulaireSuggestion();
    await saisirDepart(user);

    // Remplir vraiment le premier mode avant d'en changer (revue CASE)
    await choisirModeParDistance(user);
    await saisirPlageDistance(user, 40, 50);

    await choisirModeParNiveau(user);
    await choisirNiveau(user, NIVEAU_INTERMEDIAIRE);
    await choisirTypeSortie(user, /aller\s*simple/i);
    await saisirHeure(user, "08h00");
    await saisirDenivele(user, DENIVELE_1800);
    await choisirDifficulteMoyen(user);

    vi.setSystemTime(new Date(LANCEMENT_0715_UTC));
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une seule recherche (essai 2)",
      ).toBe(1);
    });

    const envoi2 = controle.suggestions[0]!;
    expect(departDepuisCorps(envoi2.corps)).toBe(DEPART);
    expect(typeSortieDepuisCorps(envoi2.corps)).toBe("aller_simple");
    expect(heureDepuisCorps(envoi2.corps)).toBe("08h00");
    expect(heureDepuisCorps(envoi2.corps)).not.toBe("07h15");
    expect(heureDepuisCorps(envoi2.corps)).not.toBe("07h12");
    expect(indicationHeureModifiee(envoi2.corps)).toBe(true);

    expect(niveauDepuisCorps(envoi2.corps)).toBe(NIVEAU_INTERMEDIAIRE);
    expect(
      plageDistancePresente(envoi2.corps),
      "aucune distance (ancien mode effacé)",
    ).toBe(false);
    expect(niveauDepuisCorps(envoi2.corps)).not.toBeNull();

    const denivele2 = deniveleDepuisCorps(envoi2.corps);
    expect(typeof denivele2, "dénivelé envoyé est un nombre").toBe("number");
    expect(denivele2).toBe(DENIVELE_1800);
    expect(difficulteMaximaleDepuisCorps(envoi2.corps)).toBe(DIFFICULTE_MOYEN);
    assertPasDistanceEtNiveauEnsemble(envoi2.corps, "essai 2");

    // ------------------------------------------------------------------
    // Essai 3 — Niveau puis mode distance 10–15 ; heure non modifiée
    // ------------------------------------------------------------------
    cleanup();
    controle.suggestions = [];
    vi.setSystemTime(new Date(OUVERTURE_0712_UTC));
    monterFormulaireSuggestion();
    await saisirDepart(user);

    // Remplir vraiment le premier mode avant d'en changer
    await choisirModeParNiveau(user);
    await choisirNiveau(user, NIVEAU_INTERMEDIAIRE);

    await choisirModeParDistance(user);
    await saisirPlageDistance(user, 10, 15);
    await choisirTypeSortie(user, /aller\s*simple/i);
    // Heure non modifiée ; filtres non remplis (Données)

    vi.setSystemTime(new Date(LANCEMENT_0715_UTC));
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une seule recherche (essai 3)",
      ).toBe(1);
    });

    const envoi3 = controle.suggestions[0]!;
    expect(departDepuisCorps(envoi3.corps)).toBe(DEPART);
    expect(typeSortieDepuisCorps(envoi3.corps)).toBe("aller_simple");
    expect(heureDepuisCorps(envoi3.corps)).toBe("07h15");
    expect(heureDepuisCorps(envoi3.corps)).not.toBe("07h12");
    expect(indicationHeureModifiee(envoi3.corps)).toBe(false);

    const min3 = enKm(distanceMinDepuisCorps(envoi3.corps));
    const max3 = enKm(distanceMaxDepuisCorps(envoi3.corps));
    expect(typeof distanceMinDepuisCorps(envoi3.corps)).toBe("number");
    expect(typeof distanceMaxDepuisCorps(envoi3.corps)).toBe("number");
    expect(min3).toBe(10);
    expect(max3).toBe(15);
    // Pas l'ancienne plage 40–50
    expect(min3).not.toBe(40);
    expect(max3).not.toBe(50);

    expect(
      niveauDepuisCorps(envoi3.corps),
      "aucun niveau (ancien mode effacé)",
    ).toBeNull();
    expect(
      deniveleDepuisCorps(envoi3.corps) == null ||
        deniveleDepuisCorps(envoi3.corps) === "",
      "filtres non remplis → pas de dénivelé par défaut",
    ).toBe(true);
    const diff3 = difficulteMaximaleDepuisCorps(envoi3.corps);
    expect(diff3 === undefined || diff3 === null).toBe(true);
    assertPasDistanceEtNiveauEnsemble(envoi3.corps, "essai 3");
  });
});
