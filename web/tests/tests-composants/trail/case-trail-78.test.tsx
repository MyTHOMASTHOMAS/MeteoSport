/**
 * CASE-TRAIL-78 — Erreurs signalées dans le formulaire de suggestion
 * (SPEC-TRAIL-04 AC-5, AC-6 interface ; cas limites 2, 3, 6, 8 et 9 ;
 * REQ-001, REQ-010 ; contrainte 4 ; P-18).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée (`vi.setSystemTime`), fuseau processus UTC ;
 * fetch mocké (refus / acceptation).
 *
 * Frontière : contrôles serveur → TRAIL-33/41 ; distance+niveau serveur →
 * TRAIL-52 ; critères valides → TRAIL-67 ; formulaire départ→arrivée →
 * TRAIL-62 ; absence de trace valide → TRAIL-79.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `RouteSuggestionForm` ← WEB-FT-011 (`signature-web-components.md`)
 * - `useRouteSuggestion` ← WEB-HK-008 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`) — via le formulaire
 * - SHD-SCH-005 ; SHD-CST-004/008 (`signature-shared.md`)
 * - `POST /api/trail/suggestion` ← SRV-CTL-004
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

const FUSEAU_PROCESSUS = "UTC";
/** 15/01/2027 07h30 La Réunion = 03h30 UTC (Données). */
const HORLOGE_UTC = "2027-01-15T03:30:00.000Z";

const DEPART = "La Possession";
const DEPART_CILAOS = "Cilaos";
const HEURE_VALIDE = "08:00";
const DENIVELE_VALIDE = "500";
const DISTANCE_MIN_VALIDE = "40";
const DISTANCE_MAX_VALIDE = "50";
const NIVEAU_DEBUTANT = "debutant";
const NIVEAU_INTERMEDIAIRE = "intermediaire";
const NIVEAU_CONFIRME = "confirme";
const NIVEAUX_TEST = Object.freeze([
  NIVEAU_DEBUTANT,
  NIVEAU_INTERMEDIAIRE,
  NIVEAU_CONFIRME,
] as const);

/** Refus simulé (Données). */
const MSG_REFUS_SERVEUR = "Choisissez un départ situé à La Réunion";
const CHEMIN_SUGGESTION = "/api/trail/suggestion";

type ModeFetch = "accepte" | "refus_depart";

type RequeteCapturee = {
  url: string;
  method: string;
  corps: Record<string, unknown>;
};

type ControleFetch = {
  suggestions: RequeteCapturee[];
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

async function lireCorpsJson(
  init?: RequestInit,
): Promise<Record<string, unknown>> {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  if (init.body instanceof FormData) {
    const objet: Record<string, unknown> = {};
    init.body.forEach((valeur, cle) => {
      objet[cle] = valeur;
    });
    return objet;
  }
  return {};
}

function monterFormulaire(): void {
  render(
    <RouteSuggestionForm
      profil={Object.freeze({ vma: null as null })}
      niveauParDefaut={NIVEAU_DEBUTANT}
      niveaux={NIVEAUX_TEST}
    />,
  );
}

async function saisirChamp(
  user: ReturnType<typeof userEvent.setup>,
  libelles: readonly RegExp[],
  valeur: string,
): Promise<HTMLElement> {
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
  if (valeur !== "") {
    await user.type(champ!, valeur);
  }
  return champ!;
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

async function saisirHeure08h(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const heure =
    screen.queryByLabelText(/heure\s+de\s+départ/i) ??
    (document.querySelector('input[type="time"]') as HTMLElement | null);
  expect(heure, "champ heure").toBeTruthy();
  await user.clear(heure!);
  if (heure instanceof HTMLInputElement && heure.type === "time") {
    await user.type(heure, HEURE_VALIDE);
    if (heure.value !== HEURE_VALIDE) {
      heure.value = HEURE_VALIDE;
      heure.dispatchEvent(new Event("input", { bubbles: true }));
      heure.dispatchEvent(new Event("change", { bubbles: true }));
    }
  } else {
    await user.type(heure!, "08h00");
  }
}

async function saisirPlageDistance(
  user: ReturnType<typeof userEvent.setup>,
  minKm: string,
  maxKm: string,
): Promise<void> {
  const min =
    screen.queryByLabelText(/distance\s+minimale|minimum/i) ??
    document.querySelector(
      'input[name*="distanceMin" i], [data-testid*="distance-min" i]',
    );
  const max =
    screen.queryByLabelText(/distance\s+maximale|maximum/i) ??
    document.querySelector(
      'input[name*="distanceMax" i], [data-testid*="distance-max" i]',
    );
  expect(min, "distance min").toBeTruthy();
  expect(max, "distance max").toBeTruthy();
  await user.clear(min as HTMLElement);
  if (minKm !== "") await user.type(min as HTMLElement, minKm);
  await user.clear(max as HTMLElement);
  if (maxKm !== "") await user.type(max as HTMLElement, maxKm);
}

async function choisirNiveauIntermediaire(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const champ =
    screen.queryByLabelText(/niveau\s+souhaité|niveau/i) ??
    screen.queryByRole("combobox", { name: /niveau/i }) ??
    document.querySelector('select[name*="niveau" i]');
  expect(champ, "niveau").toBeTruthy();
  if (champ instanceof HTMLSelectElement) {
    const option = Array.from(champ.options).find((o) =>
      /intermédiaire/i.test(o.text + o.value),
    );
    expect(option, "option intermédiaire").toBeTruthy();
    await user.selectOptions(champ, option!.value);
    return;
  }
  const radio =
    screen.queryByRole("radio", { name: /intermédiaire/i }) ??
    screen.queryByLabelText(/intermédiaire/i);
  if (radio) {
    await user.click(radio);
    return;
  }
  await user.click(champ as HTMLElement);
  const option =
    screen.queryByRole("option", { name: /intermédiaire/i }) ??
    screen.queryByText(/intermédiaire/i);
  expect(option).toBeTruthy();
  await user.click(option!);
}

/**
 * Options repliées : déplier si nécessaire pour rendre le dénivelé visible
 * (revue CASE).
 */
async function deplierOptionsSiBesoin(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const denivele =
    screen.queryByLabelText(/dénivelé/i) ??
    screen.queryByRole("spinbutton", { name: /dénivelé/i });
  if (denivele && (denivele as HTMLElement).offsetParent !== null) return;

  const bouton =
    screen.queryByRole("button", {
      name: /options|filtres|plus\s+d['']options|afficher\s+les\s+filtres/i,
    }) ??
    screen.queryByRole("button", { name: /dénivelé|difficulté/i });
  if (bouton) await user.click(bouton);
}

async function saisirDeniveleVisible(
  user: ReturnType<typeof userEvent.setup>,
  valeur: string,
): Promise<HTMLElement> {
  await deplierOptionsSiBesoin(user);
  return saisirChamp(user, [/dénivelé/i], valeur);
}

/** Formulaire valide en mode distance (Données). */
async function remplirFormulaireValideDistance(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await choisirModeParDistance(user);
  await saisirChamp(user, [/^départ$/i, /départ/i], DEPART);

  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);

  await saisirHeure08h(user);
  await saisirPlageDistance(user, DISTANCE_MIN_VALIDE, DISTANCE_MAX_VALIDE);
  await saisirDeniveleVisible(user, DENIVELE_VALIDE);
}

/** Formulaire valide en mode niveau (Données). */
async function remplirFormulaireValideNiveau(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await choisirModeParNiveau(user);
  await saisirChamp(user, [/^départ$/i, /départ/i], DEPART);

  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);

  await saisirHeure08h(user);
  await choisirNiveauIntermediaire(user);
  await saisirDeniveleVisible(user, DENIVELE_VALIDE);
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", {
      name: /suggérer\s+une\s+trace|lancer\s+la\s+recherche|rechercher|suggérer/i,
    }) ??
    screen.queryByRole("button", { name: /suggestion|recherche|trace/i });
  expect(bouton, "bouton lancement").toBeTruthy();
  await user.click(bouton!);
}

type RoleChamp =
  | "depart"
  | "heure"
  | "denivele"
  | "distanceMin"
  | "distanceMax"
  | "plage";

function champParRole(role: RoleChamp): HTMLElement {
  if (role === "plage") {
    const groupe =
      screen.queryByRole("group", { name: /distance|plage/i }) ??
      document.querySelector(
        '[data-testid*="distance" i], [data-testid*="plage" i], fieldset',
      );
    const min =
      screen.queryByLabelText(/distance\s+minimale|minimum/i) ??
      document.querySelector('input[name*="distanceMin" i]');
    expect(min ?? groupe, "plage / distance").toBeTruthy();
    return (groupe as HTMLElement) ?? (min as HTMLElement);
  }

  const map: Record<Exclude<RoleChamp, "plage">, RegExp[]> = {
    depart: [/^départ$/i, /départ/i],
    heure: [/heure\s+de\s+départ/i, /heure/i],
    denivele: [/dénivelé/i],
    distanceMin: [/distance\s+minimale|minimum/i],
    distanceMax: [/distance\s+maximale|maximum/i],
  };

  for (const libelle of map[role]) {
    const champ =
      screen.queryByLabelText(libelle) ??
      screen.queryByRole("textbox", { name: libelle }) ??
      screen.queryByRole("spinbutton", { name: libelle }) ??
      (role === "heure"
        ? (document.querySelector('input[type="time"]') as HTMLElement | null)
        : role === "distanceMin"
          ? (document.querySelector(
              'input[name*="distanceMin" i]',
            ) as HTMLElement | null)
          : role === "distanceMax"
            ? (document.querySelector(
                'input[name*="distanceMax" i]',
              ) as HTMLElement | null)
            : null);
    if (champ) return champ;
  }
  throw new Error(`champ ${role} introuvable`);
}

function messageDuChamp(champ: HTMLElement): string {
  const ids = [
    champ.getAttribute("aria-describedby"),
    champ.getAttribute("aria-errormessage"),
  ]
    .filter(Boolean)
    .join(" ")
    .split(/\s+/)
    .filter(Boolean);

  const parts: string[] = [];
  for (const id of ids) {
    const el = document.getElementById(id);
    if (el?.textContent) parts.push(el.textContent);
  }

  const groupe =
    champ.closest("[role='group']") ??
    champ.closest("fieldset") ??
    champ.parentElement;
  if (groupe) {
    const erreurs = (groupe as HTMLElement).querySelectorAll(
      "[role='alert'], .error, [data-testid*='error'], [class*='error']",
    );
    for (const e of erreurs) {
      if (e.textContent) parts.push(e.textContent);
    }
  }

  if (champ.getAttribute("aria-invalid") === "true") {
    const alertes = screen.queryAllByRole("alert");
    for (const a of alertes) {
      if (a.textContent) parts.push(a.textContent);
    }
  }

  return parts.join(" \n ");
}

function champEstSignale(champ: HTMLElement): boolean {
  if (champ.getAttribute("aria-invalid") === "true") return true;
  if (champ.classList.contains("error") || champ.classList.contains("invalid")) {
    return true;
  }
  const msg = messageDuChamp(champ);
  return msg.trim().length > 0;
}

function plageEstSignalee(): boolean {
  const min = champParRole("distanceMin");
  const max = champParRole("distanceMax");
  if (champEstSignale(min) || champEstSignale(max)) return true;
  try {
    const plage = champParRole("plage");
    if (champEstSignale(plage)) return true;
    const msg = messageDuChamp(plage);
    if (msg.trim().length > 0) return true;
  } catch {
    // pas de groupe plage
  }
  const alertes = screen.queryAllByRole("alert");
  return alertes.some((a) =>
    /distance|plage|minimum|maximum|min|max/i.test(a.textContent ?? ""),
  );
}

function messagePlage(): string {
  const parts = [
    messageDuChamp(champParRole("distanceMin")),
    messageDuChamp(champParRole("distanceMax")),
  ];
  try {
    parts.push(messageDuChamp(champParRole("plage")));
  } catch {
    /* ignore */
  }
  for (const a of screen.queryAllByRole("alert")) {
    if (/distance|plage|minimum|maximum/i.test(a.textContent ?? "")) {
      parts.push(a.textContent ?? "");
    }
  }
  return parts.join(" \n ");
}

async function retablirValideDistancePuisErreur(
  user: ReturnType<typeof userEvent.setup>,
  appliquerErreur: () => Promise<void>,
): Promise<void> {
  cleanup();
  monterFormulaire();
  await remplirFormulaireValideDistance(user);
  await appliquerErreur();
}

async function retablirValideNiveauPuisErreur(
  user: ReturnType<typeof userEvent.setup>,
  appliquerErreur: () => Promise<void>,
): Promise<void> {
  cleanup();
  monterFormulaire();
  await remplirFormulaireValideNiveau(user);
  await appliquerErreur();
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
  return corps;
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

function contientDistance(corps: Record<string, unknown>): boolean {
  return champPresent(corps, [
    "distanceMinKm",
    "distanceMaxKm",
    "distanceMinM",
    "distanceMaxM",
    "distanceMin",
    "distanceMax",
  ]);
}

function contientNiveau(corps: Record<string, unknown>): boolean {
  return champPresent(corps, [
    "niveauSouhaite",
    "niveau_souhaite",
    "niveauChoisi",
    "niveau",
  ]);
}

function aucuneTraceAffichee(): boolean {
  const region =
    screen.queryByTestId("trace") ??
    screen.queryByTestId("itineraire") ??
    screen.queryByRole("region", { name: /trace|itinéraire|suggestion/i });
  if (region) return false;
  return (
    screen.queryByText(/trace suggérée|itinéraire trouvé|trajet choisi/i) ==
    null
  );
}

describe("CASE-TRAIL-78 — erreurs du formulaire de suggestion", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    controle = { suggestions: [], mode: "accepte" };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(HORLOGE_UTC));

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
          if (controle.mode === "refus_depart") {
            return reponseJson(
              Object.freeze({ message: MSG_REFUS_SERVEUR }),
              400,
            );
          }
          return reponseJson(
            Object.freeze({
              acceptee: true,
              message: "recherche acceptée",
              trace: Object.freeze({}),
            }),
          );
        }

        if (method === "GET") return reponseJson(Object.freeze({}));
        return reponseJson(Object.freeze({ message: "non prévu" }), 404);
      },
    ) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_78_erreurs_du_formulaire_de_suggestion", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    // ------------------------------------------------------------------
    // Précondition : formulaire valide distance et niveau envoyables
    // ------------------------------------------------------------------
    monterFormulaire();
    await remplirFormulaireValideDistance(user);
    await lancerRecherche(user);
    await waitFor(() => {
      expect(controle.suggestions.length).toBe(1);
    });
    expect(contientDistance(controle.suggestions[0]!.corps)).toBe(true);

    cleanup();
    controle.suggestions = [];
    monterFormulaire();
    await remplirFormulaireValideNiveau(user);
    await lancerRecherche(user);
    await waitFor(() => {
      expect(controle.suggestions.length).toBe(1);
    });
    expect(contientNiveau(controle.suggestions[0]!.corps)).toBe(true);
    expect(contientDistance(controle.suggestions[0]!.corps)).toBe(false);

    // ------------------------------------------------------------------
    // Erreurs communes en mode distance (essais 1–6)
    // ------------------------------------------------------------------
    type EssaiCommun = {
      n: number;
      champ: RoleChamp;
      appliquer: () => Promise<void>;
    };

    const essaisCommunsDistance: EssaiCommun[] = [
      {
        n: 1,
        champ: "depart",
        appliquer: async () => {
          await user.clear(champParRole("depart"));
        },
      },
      {
        n: 2,
        champ: "heure",
        appliquer: async () => {
          const h = champParRole("heure");
          await user.clear(h);
          if (h instanceof HTMLInputElement) {
            h.value = "";
            h.dispatchEvent(new Event("input", { bubbles: true }));
            h.dispatchEvent(new Event("change", { bubbles: true }));
          }
        },
      },
      {
        n: 3,
        champ: "heure",
        appliquer: async () => {
          const h = champParRole("heure");
          await user.clear(h);
          if (h instanceof HTMLInputElement && h.type === "time") {
            await user.type(h, "07:29");
            if (h.value !== "07:29") {
              h.value = "07:29";
              h.dispatchEvent(new Event("input", { bubbles: true }));
              h.dispatchEvent(new Event("change", { bubbles: true }));
            }
          } else {
            await user.type(h, "07h29");
          }
        },
      },
      {
        n: 4,
        champ: "denivele",
        appliquer: async () => {
          await deplierOptionsSiBesoin(user);
          await saisirChamp(user, [/dénivelé/i], "0");
        },
      },
      {
        n: 5,
        champ: "denivele",
        appliquer: async () => {
          await deplierOptionsSiBesoin(user);
          await saisirChamp(user, [/dénivelé/i], "-100");
        },
      },
      {
        n: 6,
        champ: "denivele",
        appliquer: async () => {
          await deplierOptionsSiBesoin(user);
          const champ = champParRole("denivele");
          await user.clear(champ);
          await user.type(champ, "beaucoup");
          if (champ instanceof HTMLInputElement && champ.type === "number") {
            if (champ.value !== "beaucoup") {
              expect(
                champ.value === "" || Number.isNaN(champ.valueAsNumber),
              ).toBe(true);
            }
          }
        },
      },
    ];

    expect(essaisCommunsDistance).toHaveLength(6);

    for (const essai of essaisCommunsDistance) {
      const avant = controle.suggestions.length;
      await retablirValideDistancePuisErreur(user, essai.appliquer);
      await lancerRecherche(user);

      expect(
        controle.suggestions.length,
        `essai ${essai.n} distance : aucune recherche`,
      ).toBe(avant);

      if (essai.champ === "denivele") {
        await deplierOptionsSiBesoin(user);
      }
      const champ = champParRole(essai.champ);
      expect(
        champEstSignale(champ),
        `essai ${essai.n} : champ ${essai.champ} signalé / visible`,
      ).toBe(true);
      expect(
        messageDuChamp(champ).trim().length,
        `essai ${essai.n} : message lié au champ`,
      ).toBeGreaterThan(0);
    }

    // ------------------------------------------------------------------
    // Plages de distance invalides (essais 7–15)
    // ------------------------------------------------------------------
    type EssaiPlage = {
      n: number;
      min: string;
      max: string;
    };

    const essaisPlage: EssaiPlage[] = [
      { n: 7, min: "", max: "50" },
      { n: 8, min: "40", max: "" },
      { n: 9, min: "0", max: "50" },
      { n: 10, min: "40", max: "0" },
      { n: 11, min: "-1", max: "50" },
      { n: 12, min: "40", max: "-1" },
      { n: 13, min: "long", max: "50" },
      { n: 14, min: "40", max: "long" },
      { n: 15, min: "50", max: "40" },
    ];

    expect(essaisPlage).toHaveLength(9);

    for (const essai of essaisPlage) {
      const avant = controle.suggestions.length;
      await retablirValideDistancePuisErreur(user, async () => {
        await saisirPlageDistance(user, essai.min, essai.max);
        // Si input number refuse « long », rester vide/NaN = invalide
        if (essai.min === "long" || essai.max === "long") {
          const cible =
            essai.min === "long"
              ? champParRole("distanceMin")
              : champParRole("distanceMax");
          if (
            cible instanceof HTMLInputElement &&
            cible.type === "number" &&
            cible.value !== "long"
          ) {
            expect(
              cible.value === "" || Number.isNaN(cible.valueAsNumber),
            ).toBe(true);
          }
        }
      });
      await lancerRecherche(user);

      expect(
        controle.suggestions.length,
        `essai ${essai.n} plage : aucune recherche`,
      ).toBe(avant);
      expect(
        plageEstSignalee(),
        `essai ${essai.n} : plage signalée`,
      ).toBe(true);
      expect(
        messagePlage().trim().length,
        `essai ${essai.n} : message plage`,
      ).toBeGreaterThan(0);
    }

    // ------------------------------------------------------------------
    // Erreurs communes en mode niveau (essais 1, 3, 4)
    // ------------------------------------------------------------------
    const essaisNiveau: EssaiCommun[] = [
      essaisCommunsDistance[0]!, // départ vide
      essaisCommunsDistance[2]!, // heure 07h29
      essaisCommunsDistance[3]!, // dénivelé 0
    ];

    for (const essai of essaisNiveau) {
      const avant = controle.suggestions.length;
      await retablirValideNiveauPuisErreur(user, essai.appliquer);
      await lancerRecherche(user);

      expect(
        controle.suggestions.length,
        `essai ${essai.n} niveau : aucune recherche`,
      ).toBe(avant);

      if (essai.champ === "denivele") {
        await deplierOptionsSiBesoin(user);
      }
      const champ = champParRole(essai.champ);
      expect(
        champEstSignale(champ),
        `essai ${essai.n} niveau : champ signalé`,
      ).toBe(true);
      expect(messageDuChamp(champ).trim().length).toBeGreaterThan(0);
    }

    // ------------------------------------------------------------------
    // Distance invalide masquée → mode niveau : envoi OK, sans distance
    // ------------------------------------------------------------------
    cleanup();
    controle.suggestions = [];
    monterFormulaire();
    await remplirFormulaireValideDistance(user);
    // Remplir vraiment la distance invalide avant de changer (revue CASE)
    await saisirPlageDistance(user, "50", "40");
    await choisirModeParNiveau(user);
    await choisirNiveauIntermediaire(user);
    await lancerRecherche(user);

    await waitFor(() => {
      expect(
        controle.suggestions.length,
        "une recherche envoyée (distance masquée)",
      ).toBe(1);
    });
    const envoiMasque = controle.suggestions[0]!;
    expect(contientNiveau(envoiMasque.corps)).toBe(true);
    expect(contientDistance(envoiMasque.corps)).toBe(false);
    expect(
      plageEstSignalee() &&
        screen.queryAllByRole("alert").some((a) =>
          /distance|plage/i.test(a.textContent ?? ""),
        ),
      "aucune erreur de distance affichée",
    ).toBe(false);

    // ------------------------------------------------------------------
    // Refus serveur puis correction
    // ------------------------------------------------------------------
    cleanup();
    controle.mode = "refus_depart";
    controle.suggestions = [];
    monterFormulaire();
    await remplirFormulaireValideDistance(user);

    const valeursAvant = {
      depart: (champParRole("depart") as HTMLInputElement).value,
      heure: (champParRole("heure") as HTMLInputElement).value,
      denivele: (champParRole("denivele") as HTMLInputElement).value,
      distanceMin: (champParRole("distanceMin") as HTMLInputElement).value,
      distanceMax: (champParRole("distanceMax") as HTMLInputElement).value,
    };

    await lancerRecherche(user);

    await waitFor(() => {
      expect(controle.suggestions.length).toBe(1);
    });

    expect(
      screen.getByText(
        new RegExp(
          MSG_REFUS_SERVEUR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "i",
        ),
      ),
    ).toBeTruthy();
    expect(aucuneTraceAffichee(), "aucune trace après refus").toBe(true);

    // Saisies conservées
    expect((champParRole("depart") as HTMLInputElement).value).toBe(
      valeursAvant.depart || DEPART,
    );
    expect(
      (champParRole("heure") as HTMLInputElement).value,
    ).toContain("08");
    expect((champParRole("denivele") as HTMLInputElement).value).toContain(
      "500",
    );
    expect(
      (champParRole("distanceMin") as HTMLInputElement).value,
    ).toContain("40");
    expect(
      (champParRole("distanceMax") as HTMLInputElement).value,
    ).toContain("50");

    // Correction : autre départ, recherche acceptée
    controle.mode = "accepte";
    await saisirChamp(user, [/^départ$/i, /départ/i], DEPART_CILAOS);
    await lancerRecherche(user);

    await waitFor(() => {
      expect(controle.suggestions.length).toBe(2);
    });

    expect(
      screen.queryByText(
        new RegExp(
          MSG_REFUS_SERVEUR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "i",
        ),
      ),
      "message de refus disparu",
    ).toBeNull();
  });
});
