/**
 * CASE-AUTH-36 — Origine de chaque valeur indiquée dans le profil
 * (SPEC-AUTH-06 AC-4, R-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `ProfilePage` (WEB-PG-014) + `ProfileForm` (WEB-FT-007) ;
 * réponses `/api/moi/profil` simulées avec valeur + origine (WEB-API-002).
 * Choix serveur hors portée (`CASE-AUTH-35`) ; effacement en base (`CASE-AUTH-33`).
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

import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";
import { ROLE_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import {
  creerConsentement,
  creerProfil,
  creerSessionOuverte,
} from "../../helpers/compte.fixture.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE-AUTH-36. */
const IDENTIFIANT = "julien@exemple.re";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

/** Profil par défaut, fixé dans les paramètres du test (exemples). */
const DEFAUT = Object.freeze({
  age: 40,
  poids: 75,
  taille: 170,
  vma: 12,
} as const);

/** Données saisies au départ : 34 ans, VMA 12 (= défaut mais saisie). */
const AGE_SAISI = 34;
const VMA_SAISIE = 12;

type Origine = "saisie" | "par_defaut";

type ChampForme = "age" | "poids" | "taille" | "vma";

type EtatProfilSimule = {
  age: number;
  poids: number;
  taille: number;
  vma: number;
  origines: Record<ChampForme, Origine>;
};

const CHAMPS = Object.freeze([
  Object.freeze({
    name: "age" as const,
    libelle: /âge|age/i,
    indicationAttendueOuverture: "saisie" as const,
  }),
  Object.freeze({
    name: "poids" as const,
    libelle: /poids/i,
    indicationAttendueOuverture: "par défaut" as const,
  }),
  Object.freeze({
    name: "taille" as const,
    libelle: /taille/i,
    indicationAttendueOuverture: "par défaut" as const,
  }),
  Object.freeze({
    name: "vma" as const,
    libelle: /vma/i,
    indicationAttendueOuverture: "saisie" as const,
  }),
] as const);

/**
 * Corps `GET /api/moi/profil` conforme au contrat : seules les valeurs saisies
 * sont renvoyées ; les autres sont `null` et listées dans `defautsAppliques`
 * (origine fournie par le serveur, pas déduite par l'écran).
 */
function corpsProfilApi(etat: EtatProfilSimule): unknown {
  const saisie = (champ: ChampForme): number | null =>
    etat.origines[champ] === "saisie" ? etat[champ] : null;
  return creerProfil({
    consentementActif: true,
    age: saisie("age"),
    poids: saisie("poids"),
    taille: saisie("taille"),
    vma: saisie("vma"),
  });
}

function champParLibelle(libelle: RegExp): HTMLElement | null {
  return (
    screen.queryByLabelText(libelle) ??
    screen.queryByRole("spinbutton", { name: libelle }) ??
    screen.queryByRole("textbox", { name: libelle })
  );
}

/**
 * Conteneur associé à une donnée (groupe de formulaire / ligne du champ).
 * Permet d'associer l'indication à la bonne donnée, sans seulement compter les textes.
 */
function conteneurDuChamp(libelle: RegExp): HTMLElement {
  const champ = champParLibelle(libelle);
  expect(champ, `champ « ${libelle} » attendu`).toBeTruthy();
  const conteneur =
    champ!.closest("fieldset") ??
    champ!.closest("[data-champ]") ??
    champ!.closest("[data-field]") ??
    champ!.closest("label")?.parentElement ??
    champ!.closest("div");
  expect(
    conteneur,
    `conteneur du champ « ${libelle} » pour l'indication d'origine`,
  ).toBeTruthy();
  return conteneur as HTMLElement;
}

function lireIndication(
  conteneur: HTMLElement,
): "saisie" | "par défaut" | null {
  const zone = within(conteneur);
  const saisie =
    zone.queryByText(/^saisie$/i) ??
    zone.queryByText(/\bsaisie\b/i) ??
    zone.queryByLabelText(/origine.*saisie|saisie/i);
  const parDefaut =
    zone.queryByText(/^par défaut$/i) ??
    zone.queryByText(/par\s*défaut/i) ??
    zone.queryByLabelText(/origine.*défaut|par défaut/i);

  if (saisie && !parDefaut) {
    return "saisie";
  }
  if (parDefaut && !saisie) {
    return "par défaut";
  }
  if (saisie && parDefaut) {
    // Les deux motifs présents : priorité au libellé d'origine le plus spécifique
    const texte = conteneur.textContent ?? "";
    if (
      /par\s*défaut/i.test(texte) &&
      !/saisie/i.test(texte.replace(/par\s*défaut/gi, ""))
    ) {
      return "par défaut";
    }
    if (/\bsaisie\b/i.test(texte)) {
      return "saisie";
    }
  }
  return null;
}

function assertIndicationChamp(
  libelle: RegExp,
  attendu: "saisie" | "par défaut",
  contexte: string,
): void {
  const conteneur = conteneurDuChamp(libelle);
  const indication = lireIndication(conteneur);
  expect(
    indication,
    `${contexte} — indication pour « ${libelle} » attendue (« ${attendu} »)`,
  ).toBe(attendu);
}

describe("CASE-AUTH-36 — profil indique saisie ou par défaut", () => {
  let etat: EtatProfilSimule;
  let fetchOriginal: typeof fetch;

  beforeEach(() => {
    // Âge et VMA saisis ; poids et taille absents → valeurs effectives = défauts
    etat = {
      age: AGE_SAISI,
      poids: DEFAUT.poids,
      taille: DEFAUT.taille,
      vma: VMA_SAISIE,
      origines: {
        age: "saisie",
        poids: "par_defaut",
        taille: "par_defaut",
        vma: "saisie",
      },
    };

    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: [ROLE_UTILISATEUR],
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      (entree: RequestInfo | URL, init?: RequestInit) => {
        const url =
          typeof entree === "string"
            ? entree
            : entree instanceof URL
              ? entree.href
              : entree.url;
        const method = (init?.method ?? "GET").toUpperCase();
        const corpsBrut =
          typeof init?.body === "string"
            ? init.body
            : init?.body != null
              ? enTexte(init.body)
              : "";

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          return Promise.resolve(
            new Response(JSON.stringify(creerSessionOuverte(IDENTIFIANT)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_CONSENTEMENT)) {
          return Promise.resolve(
            new Response(JSON.stringify(creerConsentement("accorde")), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "GET") {
          return Promise.resolve(
            new Response(JSON.stringify(corpsProfilApi(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "PUT") {
          let parse: Record<string, unknown> = {};
          try {
            parse = JSON.parse(corpsBrut) as Record<string, unknown>;
          } catch {
            parse = {};
          }

          for (const cle of ["age", "poids", "taille", "vma"] as const) {
            if (!Object.hasOwn(parse, cle)) {
              continue;
            }
            const valeur = parse[cle];
            if (valeur === null || valeur === undefined || valeur === "") {
              // Effacement : valeur effective = défaut, origine « par défaut »
              etat[cle] = DEFAUT[cle];
              etat.origines[cle] = "par_defaut";
            } else {
              etat[cle] = Number(valeur);
              etat.origines[cle] = "saisie";
            }
          }

          return Promise.resolve(
            new Response(JSON.stringify(corpsProfilApi(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        if (url.includes("/api/moi/")) {
          return Promise.resolve(
            new Response(JSON.stringify(corpsProfilApi(etat)), {
              status: 200,
              headers: { "content-type": "application/json" },
            }),
          );
        }

        return Promise.resolve(
          new Response(JSON.stringify({}), {
            status: 200,
            headers: { "content-type": "application/json" },
          }),
        );
      },
    );
  });

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_36_profil_indique_valeur_saisie_ou_par_defaut", async () => {
    const user = userEvent.setup();

    // Étant donné / Quand — julien connecté, consentement en cours, ouvre son profil
    render(<ProfilePage />);

    await waitFor(() => {
      expect(champParLibelle(/âge|age/i)).toBeTruthy();
      expect(champParLibelle(/vma/i)).toBeTruthy();
    });

    // Alors — âge et VMA « saisie » ; poids et taille « par défaut » (4 indications)
    for (const champ of CHAMPS) {
      assertIndicationChamp(
        champ.libelle,
        champ.indicationAttendueOuverture,
        "à l'ouverture",
      );
    }

    // VMA 12 (= défaut) reste « saisie » (origine serveur, pas comparaison valeur/défaut)
    expect(etat.vma).toBe(DEFAUT.vma);
    expect(etat.origines.vma).toBe("saisie");
    assertIndicationChamp(/vma/i, "saisie", "VMA égale au défaut mais saisie");

    // Quand — il efface sa VMA depuis cet écran
    const champVma = champParLibelle(/vma/i);
    expect(champVma).toBeTruthy();
    await user.clear(champVma!);

    const boutonEnregistrer =
      screen.queryByRole("button", {
        name: /enregistrer|sauvegarder|valider|mettre à jour/i,
      }) ?? screen.queryByRole("button", { name: /sauver|effacer/i });
    expect(
      boutonEnregistrer,
      "action d'enregistrement / effacement depuis l'écran",
    ).toBeTruthy();
    await user.click(boutonEnregistrer!);

    await waitFor(() => {
      expect(etat.origines.vma).toBe("par_defaut");
    });

    // Alors — VMA « par défaut » ; les trois autres indications inchangées
    // (1 « saisie » + 3 « par défaut »)
    assertIndicationChamp(/vma/i, "par défaut", "après effacement VMA");
    assertIndicationChamp(/âge|age/i, "saisie", "après effacement VMA");
    assertIndicationChamp(/poids/i, "par défaut", "après effacement VMA");
    assertIndicationChamp(/taille/i, "par défaut", "après effacement VMA");
  });
});
