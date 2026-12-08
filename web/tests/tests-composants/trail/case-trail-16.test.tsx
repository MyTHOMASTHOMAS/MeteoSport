/**
 * CASE-TRAIL-16 — Sans VMA : niveau par défaut signalé et modifiable
 * (SPEC-TRAIL-04 AC-3 ; REQ-010, R-17 ; P-1).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée (`vi.setSystemTime`), fuseau processus UTC ;
 * réponse serveur simulée (recherche acceptée).
 *
 * Frontière : calcul du niveau par défaut → CALC-07 ; VMA renseignée →
 * TRAIL-66 ; trace suggérée → TRAIL-15 ; heure/type/filtres → TRAIL-67 ;
 * avertissement temps VMA défaut → CALC-03.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `RouteSuggestionForm` ← WEB-FT-011 (`signature-web-components.md`)
 * - `useRouteSuggestion` ← WEB-HK-008 ; `trail.api` ← WEB-API-003 ;
 *   `profile.store` ← WEB-STO-003 ; `useProfile` ← WEB-HK-004
 *   (`signature-web-etat.md`) — via le formulaire
 * - Page hôte éventuelle ← WEB-PG-007 (`signature-web-src.md`)
 * - Schéma critères suggestion ← SHD-SCH-005 (`signature-shared.md`)
 * - Chemins API ← SHD-CST-008 ; modes ← SHD-CST-004
 * - Route `POST /api/trail/suggestion` ← SRV-CTL-004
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

import { RouteSuggestionForm } from "../../../src/components/features/trail/route-suggestion-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE — fuseau métier La Réunion (UTC+4), tests en UTC. */
const FUSEAU_PROCESSUS = "UTC";
/** 15/01/2027 07h12 à La Réunion = 03h12 UTC. */
const HORLOGE_0712_UTC = "2027-01-15T03:12:00.000Z";

const DEPART = "La Possession";
const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_INTERMEDIAIRE = "intermediaire";
const NIVEAU_CONFIRME = "confirme";
const NIVEAUX_TEST = Object.freeze([
  NIVEAU_DEBUTANT,
  NIVEAU_INTERMEDIAIRE,
  NIVEAU_CONFIRME,
] as const);

/** VMA absente ; VMA par défaut 10 km/h → niveau « débutant » (Données). */
const VMA_PAR_DEFAUT_KM_H = 10;
const PROFIL_SANS_VMA = Object.freeze({ vma: null });

const CHEMIN_SUGGESTION = "/api/trail/suggestion";
const CHEMIN_PROFIL = "/api/moi/profil";

type RequeteCapturee = {
  url: string;
  method: string;
  corps: Record<string, unknown>;
};

type ControleFetch = {
  suggestions: RequeteCapturee[];
  modificationsProfil: RequeteCapturee[];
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

/**
 * Nouveau formulaire à chaque essai (revue CASE).
 * Profil sans VMA ; niveau par défaut fourni par les données du test
 * (calcul du palier → CASE-CALC-07, hors périmètre).
 */
function monterFormulaireSuggestion(): void {
  render(
    <RouteSuggestionForm
      profil={PROFIL_SANS_VMA}
      niveauParDefaut={NIVEAU_DEBUTANT}
      niveaux={NIVEAUX_TEST}
      vmaParDefautKmH={VMA_PAR_DEFAUT_KM_H}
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

function champNiveau(): HTMLElement {
  const champ =
    screen.queryByLabelText(/niveau\s+souhaité|niveau/i) ??
    screen.queryByRole("combobox", { name: /niveau/i }) ??
    screen.queryByRole("listbox", { name: /niveau/i }) ??
    document.querySelector(
      'select[name*="niveau" i], [data-testid*="niveau" i]',
    );
  expect(champ, "contrôle de niveau souhaité attendu").toBeTruthy();
  return champ as HTMLElement;
}

function niveauSelectionneAffiche(): string | null {
  const champ = champNiveau();
  if (champ instanceof HTMLSelectElement) {
    const option = champ.selectedOptions[0];
    return normaliserNiveau(option?.text ?? option?.value ?? champ.value);
  }
  if (champ instanceof HTMLInputElement) {
    return normaliserNiveau(champ.value);
  }
  const radioCoche = screen.queryByRole("radio", {
    name: /débutant|intermédiaire|confirmé/i,
    checked: true,
  } as never);
  if (radioCoche) {
    return normaliserNiveau(
      radioCoche.textContent ?? radioCoche.getAttribute("value"),
    );
  }
  const aria = champ.getAttribute("aria-valuetext") ?? champ.textContent;
  return normaliserNiveau(aria);
}

function avertissementVmaAbsente(): HTMLElement {
  const candidats = screen
    .queryAllByRole("alert")
    .concat(
      Array.from(
        document.querySelectorAll<HTMLElement>(
          '[role="status"], .avertissement, [data-testid*="avertissement" i], [data-testid*="warning" i]',
        ),
      ),
    );
  const trouve = candidats.find((el) => {
    const t = (el.textContent ?? "").toLowerCase();
    return (
      (t.includes("défaut") ||
        t.includes("defaut") ||
        t.includes("par défaut")) &&
      (t.includes("vma") ||
        t.includes("non renseign") ||
        t.includes("absente") ||
        t.includes("pas renseign"))
    );
  });
  // Repli : tout texte visible parlant de défaut + VMA
  if (!trouve) {
    const texte =
      screen.queryByText(
        /valeur\s+par\s+défaut.*vma|vma.*pas\s+renseign|vma.*absente|par\s+défaut.*vma\s+n['']est\s+pas/i,
      ) ?? screen.queryByText(/vma/i);
    expect(
      texte,
      "avertissement valeur par défaut / VMA absente attendu",
    ).toBeTruthy();
    return texte as HTMLElement;
  }
  expect(
    trouve,
    "avertissement valeur par défaut / VMA absente attendu",
  ).toBeTruthy();
  return trouve;
}

function niveauxProposes(): string[] {
  const champ = champNiveau();
  if (champ instanceof HTMLSelectElement) {
    return Array.from(champ.options)
      .map((o) => normaliserNiveau(o.text || o.value))
      .filter(
        (n): n is string =>
          n != null &&
          NIVEAUX_TEST.includes(n as (typeof NIVEAUX_TEST)[number]),
      );
  }
  const options = screen.queryAllByRole("option").concat(
    screen.queryAllByRole("radio", {
      name: /débutant|intermédiaire|confirmé/i,
    }),
  );
  const depuisOptions = options
    .map((o) => normaliserNiveau(o.textContent ?? o.getAttribute("value")))
    .filter((n): n is string => n != null);
  if (depuisOptions.length > 0) {
    return [...new Set(depuisOptions)];
  }
  // Liste déroulante custom : ouvrir via aria
  const items = within(champ).queryAllByText(
    /débutant|intermédiaire|confirmé/i,
  );
  return [
    ...new Set(
      items
        .map((el) => normaliserNiveau(el.textContent))
        .filter((n): n is string => n != null),
    ),
  ];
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

  const champ = champNiveau();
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

  await user.click(champ);
  const option =
    screen.queryByRole("option", { name: libelle }) ??
    screen.queryByText(libelle);
  expect(option, `choix niveau « ${niveau} » attendu`).toBeTruthy();
  await user.click(option!);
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

async function choisirAllerSimple(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const choix =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i) ??
    screen.queryByRole("button", { name: /aller\s*simple/i });
  if (choix) {
    await user.click(choix);
  }
  // Sinon : défaut déjà « aller simple » (Données)
}

/**
 * Autres champs sans modifier le niveau ni l'heure (Données :
 * heure non modifiée, aucun filtre facultatif).
 */
async function remplirAutresChampsSansModifierNiveau(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await saisirDepart(user);
  await choisirAllerSimple(user);
  // Heure : ne pas toucher (non modifiée)
  // Filtres facultatifs : ne pas saisir
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", {
      name: /suggérer\s+une\s+trace|lancer\s+la\s+recherche|rechercher|suggérer/i,
    }) ?? screen.queryByRole("button", { name: /suggestion|recherche|trace/i });
  expect(bouton, "bouton de lancement attendu").toBeTruthy();
  await user.click(bouton!);
}

describe("CASE-TRAIL-16 — niveau par défaut signalé et modifiable", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(
      process.env.TZ ?? FUSEAU_PROCESSUS,
      "les tests s'exécutent en UTC (ADR-011)",
    ).toBe(FUSEAU_PROCESSUS);

    controle = { suggestions: [], modificationsProfil: [] };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));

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

        if (url.includes(CHEMIN_PROFIL)) {
          if (method === "GET") {
            return reponseJson(
              Object.freeze({
                vma: null,
                profil: PROFIL_SANS_VMA,
              }),
            );
          }
          if (method === "PUT" || method === "PATCH" || method === "POST") {
            const corps = await lireCorpsJson(init);
            controle.modificationsProfil.push(
              Object.freeze({
                url,
                method,
                corps: Object.freeze({ ...corps }),
              }),
            );
            return reponseJson(Object.freeze({ ok: true }));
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

  it("test_CASE_TRAIL_16_niveau_par_defaut_signale_et_modifiable", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    // ------------------------------------------------------------------
    // Essai 1 — Niveau par défaut gardé (sans toucher au choix du niveau)
    // ------------------------------------------------------------------
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));
    monterFormulaireSuggestion();

    await choisirModeParNiveau(user);

    expect(
      niveauSelectionneAffiche(),
      "« débutant » sélectionné à l'ouverture",
    ).toBe(NIVEAU_DEBUTANT);

    const avertissement1 = avertissementVmaAbsente();
    expect(
      (avertissement1.textContent ?? "").length,
      "un avertissement affiché",
    ).toBeGreaterThan(0);

    const proposes1 = niveauxProposes();
    for (const n of NIVEAUX_TEST) {
      expect(proposes1, `niveau « ${n} » proposé`).toContain(n);
    }
    expect(proposes1.length).toBeGreaterThanOrEqual(3);

    // Ne pas interagir avec le choix du niveau (revue CASE)
    await remplirAutresChampsSansModifierNiveau(user);
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une seule recherche envoyée (essai 1)",
      ).toBe(1);
    });

    const envoi1 = controle.suggestions[0]!;
    expect(
      niveauDepuisCorps(envoi1.corps),
      "niveau « débutant » dans la recherche envoyée",
    ).toBe(NIVEAU_DEBUTANT);
    expect(controle.modificationsProfil.length).toBe(0);

    // ------------------------------------------------------------------
    // Essai 2 — Nouveau formulaire : autre niveau « confirmé » choisi
    // ------------------------------------------------------------------
    cleanup();
    controle.suggestions = [];
    controle.modificationsProfil = [];
    vi.setSystemTime(new Date(HORLOGE_0712_UTC));
    monterFormulaireSuggestion();

    await choisirModeParNiveau(user);

    expect(
      niveauSelectionneAffiche(),
      "« débutant » à nouveau sélectionné",
    ).toBe(NIVEAU_DEBUTANT);
    avertissementVmaAbsente();

    const proposes2 = niveauxProposes();
    expect(proposes2).toContain(NIVEAU_DEBUTANT);
    expect(proposes2).toContain(NIVEAU_INTERMEDIAIRE);
    expect(proposes2).toContain(NIVEAU_CONFIRME);

    // Utiliser réellement le choix (revue CASE)
    await choisirNiveau(user, NIVEAU_CONFIRME);
    expect(niveauSelectionneAffiche()).toBe(NIVEAU_CONFIRME);

    await remplirAutresChampsSansModifierNiveau(user);
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une seule recherche envoyée (essai 2)",
      ).toBe(1);
    });

    const envoi2 = controle.suggestions[0]!;
    expect(
      niveauDepuisCorps(envoi2.corps),
      "niveau « confirmé » envoyé (pas le défaut)",
    ).toBe(NIVEAU_CONFIRME);
    expect(niveauDepuisCorps(envoi2.corps)).not.toBe(NIVEAU_DEBUTANT);

    // Aucune demande de modification du profil (Résultat attendu : 0)
    expect(
      controle.modificationsProfil.length,
      "aucune modification de profil",
    ).toBe(0);

    // Total des recherches sur les deux formulaires
    // (déjà 1 + 1 ; compteur remis à zéro entre essais → 1 ici)
    expect(controle.suggestions).toHaveLength(1);
  });
});
