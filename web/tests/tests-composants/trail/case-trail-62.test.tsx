/**
 * CASE-TRAIL-62 — Erreurs signalées dans le formulaire départ → arrivée
 * (SPEC-TRAIL-01 AC-4 interface, cas limites 1–4 et 6 ; P-14 ;
 * REQ-001, REQ-002, contrainte 4).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom ;
 * horloge simulée ; fetch mocké.
 *
 * Frontière : contrôles serveur → TRAIL-04 ; heure non modifiée → TRAIL-01 ;
 * suggestion → TRAIL-78 ; contraintes/parcours proche → TRAIL-65.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `TrailSearchForm` ← WEB-FT-010 (`signature-web-components.md`)
 * - `useTrailSearch` ← WEB-HK-007 ; `trail.api` ← WEB-API-003
 *   (`signature-web-etat.md`) — via le formulaire
 * - SHD-SCH-005 ; SHD-CST-004 (`signature-shared.md`)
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

import { TrailSearchForm } from "../../../src/components/features/trail/trail-search-form.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

const FUSEAU_PROCESSUS = "UTC";
/** 15/01/2027 07h30 La Réunion = 03h30 UTC. */
const HORLOGE_UTC = "2027-01-15T03:30:00.000Z";

const DEPART = "La Possession";
const ARRIVEE = "Mafate";
const HEURE_VALIDE = "08:00";
const DENIVELE_VALIDE = "500";
const MSG_REFUS_SERVEUR = "Choisissez une arrivée située à La Réunion";
const CHEMIN_RECHERCHE = "/api/trail/recherche";

type ControleFetch = {
  recherches: number;
  mode: "accepte" | "refus_lieu";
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

function monterFormulaire(): void {
  render(<TrailSearchForm />);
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

async function remplirFormulaireValide(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  await saisirChamp(user, [/^départ$/i, /départ/i], DEPART);
  await saisirChamp(user, [/^arrivée$/i, /arrivée/i], ARRIVEE);

  const allerSimple =
    screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
    screen.queryByLabelText(/aller\s*simple/i);
  if (allerSimple) await user.click(allerSimple);

  const heure =
    screen.queryByLabelText(/heure\s+de\s+départ/i) ??
    document.querySelector<HTMLElement>('input[type="time"]');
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

  await saisirChamp(user, [/dénivelé/i], DENIVELE_VALIDE);
}

async function lancerRecherche(
  user: ReturnType<typeof userEvent.setup>,
): Promise<void> {
  const bouton =
    screen.queryByRole("button", {
      name: /construire\s+l['']itinéraire|lancer\s+la\s+recherche|rechercher/i,
    }) ?? screen.queryByRole("button", { name: /itinéraire|recherche/i });
  expect(bouton, "bouton lancement").toBeTruthy();
  await user.click(bouton!);
}

function champParRole(
  role: "depart" | "arrivee" | "heure" | "denivele",
): HTMLElement {
  const map: Record<typeof role, RegExp[]> = {
    depart: [/^départ$/i, /départ/i],
    arrivee: [/^arrivée$/i, /arrivée/i],
    heure: [/heure\s+de\s+départ/i, /heure/i],
    denivele: [/dénivelé/i],
  };
  for (const libelle of map[role]) {
    const champ =
      screen.queryByLabelText(libelle) ??
      screen.queryByRole("textbox", { name: libelle }) ??
      screen.queryByRole("spinbutton", { name: libelle }) ??
      (role === "heure"
        ? document.querySelector<HTMLElement>('input[type="time"]')
        : null);
    if (champ) return champ;
  }
  throw new Error(`champ ${role} introuvable`);
}

/**
 * Message associé au champ (aria-describedby / aria-errormessage / conteneur).
 */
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
    const err =
      within(groupe as HTMLElement).queryByRole("alert") ??
      within(groupe as HTMLElement).queryByText(/./);
    // Messages d'erreur typiques près du champ
    const erreurs = (groupe as HTMLElement).querySelectorAll(
      "[role='alert'], .error, [data-testid*='error'], [class*='error']",
    );
    for (const e of erreurs) {
      if (e.textContent) parts.push(e.textContent);
    }
    void err;
  }

  // Fallback : alerte liée par aria-invalid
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
  if (
    champ.classList.contains("error") ||
    champ.classList.contains("invalid")
  ) {
    return true;
  }
  const msg = messageDuChamp(champ);
  return msg.trim().length > 0;
}

async function retablirValidePuisErreur(
  user: ReturnType<typeof userEvent.setup>,
  appliquerErreur: () => Promise<void>,
): Promise<void> {
  cleanup();
  monterFormulaire();
  await remplirFormulaireValide(user);
  await appliquerErreur();
}

describe("CASE-TRAIL-62 — erreurs signalées dans le formulaire", () => {
  let fetchOriginal: typeof fetch;
  let controle: ControleFetch;

  beforeEach(() => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    controle = { recherches: 0, mode: "accepte" };
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(new Date(HORLOGE_UTC));

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (entree: RequestInfo | URL, init?: RequestInit) => {
        const url = urlDepuisEntree(entree);
        const method = (init?.method ?? "GET").toUpperCase();

        if (url.includes("/api/session") && method === "GET") {
          return Promise.resolve(
            reponseJson(
              Object.freeze({
                connecte: true,
                identifiant: "utilisateur-test@exemple.re",
                roles: [ROLE_UTILISATEUR],
              }),
            ),
          );
        }

        if (url.includes(CHEMIN_RECHERCHE) && method === "POST") {
          controle.recherches += 1;
          if (controle.mode === "refus_lieu") {
            return Promise.resolve(
              reponseJson(Object.freeze({ message: MSG_REFUS_SERVEUR }), 400),
            );
          }
          return Promise.resolve(
            reponseJson(
              Object.freeze({
                acceptee: true,
                itineraires: Object.freeze([]),
              }),
            ),
          );
        }

        if (method === "GET")
          return Promise.resolve(reponseJson(Object.freeze({})));
        return Promise.resolve(
          reponseJson(Object.freeze({ message: "non prévu" }), 404),
        );
      },
    );
  });

  afterEach(() => {
    cleanup();
    globalThis.fetch = fetchOriginal;
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("test_CASE_TRAIL_62_erreurs_signalees_dans_le_formulaire", async () => {
    const user = userEvent.setup({
      advanceTimers: vi.advanceTimersByTime.bind(vi),
    });

    const recherchesAvantEssais = () => controle.recherches;

    // ------------------------------------------------------------------
    // 10 essais — une erreur à la fois, aucune recherche envoyée
    // ------------------------------------------------------------------
    type Essai = {
      n: number;
      champ: "depart" | "arrivee" | "heure" | "denivele";
      appliquer: () => Promise<void>;
      messageExtra?: RegExp[];
    };

    const essais: Essai[] = [
      {
        n: 1,
        champ: "depart",
        appliquer: async () => {
          await user.clear(champParRole("depart"));
        },
      },
      {
        n: 2,
        champ: "arrivee",
        appliquer: async () => {
          await user.clear(champParRole("arrivee"));
        },
      },
      {
        n: 3,
        champ: "arrivee",
        appliquer: async () => {
          await saisirChamp(user, [/^arrivée$/i, /arrivée/i], DEPART);
          const allerSimple =
            screen.queryByRole("radio", { name: /aller\s*simple/i }) ??
            screen.queryByLabelText(/aller\s*simple/i);
          if (allerSimple) await user.click(allerSimple);
        },
        messageExtra: [/aller\s*[- ]?retour/i, /arriv/i],
      },
      {
        n: 4,
        champ: "arrivee",
        appliquer: async () => {
          await saisirChamp(user, [/^arrivée$/i, /arrivée/i], DEPART);
          const ar =
            screen.queryByRole("radio", { name: /aller\s*[- ]?retour/i }) ??
            screen.queryByLabelText(/aller\s*[- ]?retour/i);
          expect(ar, "choix aller-retour").toBeTruthy();
          await user.click(ar!);
        },
        messageExtra: [/arriv/i, /suggestion|trace/i],
      },
      {
        n: 5,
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
        n: 6,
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
        n: 7,
        champ: "denivele",
        appliquer: async () => {
          await user.clear(champParRole("denivele"));
        },
      },
      {
        n: 8,
        champ: "denivele",
        appliquer: async () => {
          await saisirChamp(user, [/dénivelé/i], "0");
        },
      },
      {
        n: 9,
        champ: "denivele",
        appliquer: async () => {
          await saisirChamp(user, [/dénivelé/i], "-100");
        },
      },
      {
        n: 10,
        champ: "denivele",
        appliquer: async () => {
          const champ = champParRole("denivele");
          await user.clear(champ);
          await user.type(champ, "beaucoup");
          // Si input number empêche « beaucoup », rester vide = invalide
          if (champ instanceof HTMLInputElement) {
            if (champ.type === "number" && champ.value === "") {
              // vide + signalé attendu
              return;
            }
            if (champ.value !== "beaucoup" && champ.type === "number") {
              expect(
                champ.value === "" || Number.isNaN(champ.valueAsNumber),
              ).toBe(true);
            }
          }
        },
      },
    ];

    expect(essais).toHaveLength(10);

    for (const essai of essais) {
      const avant = recherchesAvantEssais();
      await retablirValidePuisErreur(user, essai.appliquer);
      await lancerRecherche(user);

      expect(
        controle.recherches,
        `essai ${essai.n} : aucune recherche envoyée`,
      ).toBe(avant);

      const champ = champParRole(essai.champ);
      expect(
        champEstSignale(champ),
        `essai ${essai.n} : champ ${essai.champ} signalé`,
      ).toBe(true);

      const message = messageDuChamp(champ);
      expect(
        message.trim().length,
        `essai ${essai.n} : message non vide lié au champ`,
      ).toBeGreaterThan(0);

      if (essai.messageExtra) {
        for (const re of essai.messageExtra) {
          expect(
            re.test(message),
            `essai ${essai.n} : message contient ${re}`,
          ).toBe(true);
        }
      }
    }

    // ------------------------------------------------------------------
    // Correction après le dernier essai (« beaucoup » → 500)
    // ------------------------------------------------------------------
    // Le formulaire est encore sur l'essai 10
    const denivele = champParRole("denivele");
    await user.clear(denivele);
    await user.type(denivele, DENIVELE_VALIDE);

    const avantCorrection = controle.recherches;
    await lancerRecherche(user);

    await waitFor(() => {
      expect(controle.recherches).toBe(avantCorrection + 1);
    });
    expect(
      champEstSignale(champParRole("denivele")),
      "dénivelé plus signalé après correction",
    ).toBe(false);

    // ------------------------------------------------------------------
    // Lieu refusé par le serveur — nouveau formulaire valide
    // ------------------------------------------------------------------
    cleanup();
    controle.mode = "refus_lieu";
    const recherchesAvantRefus = controle.recherches;
    monterFormulaire();
    await remplirFormulaireValide(user);

    // Conserver les valeurs affichées avant envoi
    const valeursAvant = {
      depart: (champParRole("depart") as HTMLInputElement).value,
      arrivee: (champParRole("arrivee") as HTMLInputElement).value,
      denivele: (champParRole("denivele") as HTMLInputElement).value,
    };

    await lancerRecherche(user);

    await waitFor(() => {
      expect(controle.recherches).toBe(recherchesAvantRefus + 1);
    });

    expect(
      screen.getByText(
        new RegExp(
          MSG_REFUS_SERVEUR.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
          "i",
        ),
      ),
    ).toBeTruthy();

    expect((champParRole("depart") as HTMLInputElement).value).toBe(
      valeursAvant.depart || DEPART,
    );
    expect((champParRole("arrivee") as HTMLInputElement).value).toBe(
      valeursAvant.arrivee || ARRIVEE,
    );
    expect((champParRole("denivele") as HTMLInputElement).value).toContain(
      "500",
    );

    expect(
      screen.queryByTestId("itineraire") ??
        screen.queryByRole("region", { name: /itinéraire|trajet/i }),
      "aucun itinéraire affiché",
    ).toBeNull();
    expect(screen.queryByText(/trajet choisi|itinéraire trouvé/i)).toBeNull();
  });
});
