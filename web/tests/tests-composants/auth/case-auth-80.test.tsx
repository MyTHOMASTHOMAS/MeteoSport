/**
 * CASE-AUTH-80 — Décimales saisies avec une virgule ou un point
 * (SPEC-AUTH-06 cas limite 3 ; P-19 du 01/12/2026).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau composant (ADR-011) : Vitest + Testing Library + jsdom.
 * `ProfilePage` (WEB-PG-014) + `ProfileForm` (WEB-FT-007) ;
 * réponses `/api/moi/profil` simulées (WEB-API-002).
 * Formats refusés serveur hors portée (`CASE-AUTH-66`) ; âge hors portée.
 */
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ProfilePage } from "../../../src/pages/profile-page.js";
import { sessionStore } from "../../../src/stores/session.store.js";

/** Données CASE-AUTH-80. */
const IDENTIFIANT = "julien@exemple.re";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

const PROFIL_DEPART = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

type ChampDecimal = "poids" | "taille" | "vma";

/** Six saisies du tableau Gherkin (virgule puis point). */
const SAISIES = Object.freeze([
  Object.freeze({
    champ: "poids" as const,
    libelle: /poids/i,
    texteSaisi: "70,5",
    nombreEnvoye: 70.5,
  }),
  Object.freeze({
    champ: "poids" as const,
    libelle: /poids/i,
    texteSaisi: "70.5",
    nombreEnvoye: 70.5,
  }),
  Object.freeze({
    champ: "taille" as const,
    libelle: /taille/i,
    texteSaisi: "175,5",
    nombreEnvoye: 175.5,
  }),
  Object.freeze({
    champ: "taille" as const,
    libelle: /taille/i,
    texteSaisi: "175.5",
    nombreEnvoye: 175.5,
  }),
  Object.freeze({
    champ: "vma" as const,
    libelle: /vma/i,
    texteSaisi: "13,5",
    nombreEnvoye: 13.5,
  }),
  Object.freeze({
    champ: "vma" as const,
    libelle: /vma/i,
    texteSaisi: "13.5",
    nombreEnvoye: 13.5,
  }),
] as const);

type DemandeProfil = {
  corps: Record<string, unknown>;
};

type EtatProfil = {
  age: number;
  poids: number;
  taille: number;
  vma: number;
};

function champParLibelle(libelle: RegExp): HTMLElement | null {
  return (
    screen.queryByLabelText(libelle) ??
    screen.queryByRole("spinbutton", { name: libelle }) ??
    screen.queryByRole("textbox", { name: libelle })
  );
}

function messageErreurAffiche(): boolean {
  const alertes = screen.queryAllByRole("alert");
  for (const alerte of alertes) {
    const texte = (alerte.textContent ?? "").toLocaleLowerCase("fr-FR");
    if (
      texte.length > 0 &&
      /(erreur|invalide|refus|incorrect|format|nombre|décimal|decimal)/i.test(
        texte,
      )
    ) {
      return true;
    }
  }
  const motif =
    screen.queryByText(/erreur|invalide|refus|format incorrect/i) ??
    screen.queryByText(/valeur.*(invalide|refusée)/i);
  return motif !== null;
}

describe("CASE-AUTH-80 — décimales virgule ou point", () => {
  let etat: EtatProfil;
  let demandesProfilPut: DemandeProfil[];
  let fetchOriginal: typeof fetch;

  function retablirEtatDepart(): void {
    etat = {
      age: PROFIL_DEPART.age,
      poids: PROFIL_DEPART.poids,
      taille: PROFIL_DEPART.taille,
      vma: PROFIL_DEPART.vma,
    };
  }

  beforeEach(() => {
    demandesProfilPut = [];
    retablirEtatDepart();

    sessionStore.definirSession({
      connecte: true,
      identifiant: IDENTIFIANT,
      roles: Object.freeze(["utilisateur"]),
    });

    fetchOriginal = globalThis.fetch;
    globalThis.fetch = vi.fn(
      async (entree: RequestInfo | URL, init?: RequestInit) => {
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
              ? String(init.body)
              : "";

        if (url.includes("/api/session") || url.includes("/api/auth/session")) {
          return new Response(
            JSON.stringify({
              connecte: true,
              identifiant: IDENTIFIANT,
              roles: Object.freeze(["utilisateur"]),
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        if (url.includes(CHEMIN_CONSENTEMENT)) {
          return new Response(
            JSON.stringify({ consentement: true, accorde: true }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "GET") {
          return new Response(
            JSON.stringify({
              consentement: true,
              age: etat.age,
              poids: etat.poids,
              taille: etat.taille,
              vma: etat.vma,
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        if (url.includes(CHEMIN_PROFIL) && method === "PUT") {
          let parse: Record<string, unknown> = {};
          try {
            parse = JSON.parse(corpsBrut) as Record<string, unknown>;
          } catch {
            parse = {};
          }
          demandesProfilPut.push({ corps: parse });

          for (const cle of ["age", "poids", "taille", "vma"] as const) {
            if (Object.hasOwn(parse, cle) && typeof parse[cle] === "number") {
              etat[cle] = parse[cle] as number;
            }
          }

          return new Response(
            JSON.stringify({
              consentement: true,
              age: etat.age,
              poids: etat.poids,
              taille: etat.taille,
              vma: etat.vma,
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        if (url.includes("/api/moi/")) {
          return new Response(
            JSON.stringify({
              consentement: true,
              age: etat.age,
              poids: etat.poids,
              taille: etat.taille,
              vma: etat.vma,
            }),
            {
              status: 200,
              headers: { "content-type": "application/json" },
            },
          );
        }

        return new Response(JSON.stringify({}), {
          status: 200,
          headers: { "content-type": "application/json" },
        });
      },
    ) as typeof fetch;
  });

  afterEach(() => {
    cleanup();
    sessionStore.reinitialiser?.();
    globalThis.fetch = fetchOriginal;
    vi.restoreAllMocks();
  });

  it("test_CASE_AUTH_80_decimales_avec_virgule_ou_point", async () => {
    const user = userEvent.setup();

    render(<ProfilePage />);

    await waitFor(() => {
      expect(champParLibelle(/poids/i)).toBeTruthy();
      expect(champParLibelle(/taille/i)).toBeTruthy();
      expect(champParLibelle(/vma/i)).toBeTruthy();
    });

    const nombresDistincts = new Set<number>();

    for (const saisie of SAISIES) {
      // Avant chaque saisie — profil de départ
      retablirEtatDepart();
      demandesProfilPut.length = 0;

      // Remplir les champs au départ (âge / poids / taille / VMA)
      const champAge = champParLibelle(/âge|age/i);
      const champPoids = champParLibelle(/poids/i);
      const champTaille = champParLibelle(/taille/i);
      const champVma = champParLibelle(/vma/i);
      expect(champAge).toBeTruthy();
      expect(champPoids).toBeTruthy();
      expect(champTaille).toBeTruthy();
      expect(champVma).toBeTruthy();

      await user.clear(champAge!);
      await user.type(champAge!, String(PROFIL_DEPART.age));
      await user.clear(champPoids!);
      await user.type(champPoids!, String(PROFIL_DEPART.poids));
      await user.clear(champTaille!);
      await user.type(champTaille!, String(PROFIL_DEPART.taille));
      await user.clear(champVma!);
      await user.type(champVma!, String(PROFIL_DEPART.vma));

      // Quand — saisie utilisateur (virgule ou point) dans le champ concerné
      const champCible = champParLibelle(saisie.libelle);
      expect(champCible, `champ « ${saisie.champ} »`).toBeTruthy();
      await user.clear(champCible!);
      await user.type(champCible!, saisie.texteSaisi);

      const boutonEnregistrer =
        screen.queryByRole("button", {
          name: /enregistrer|sauvegarder|valider|mettre à jour/i,
        }) ?? screen.queryByRole("button", { name: /sauver/i });
      expect(boutonEnregistrer, "bouton d'enregistrement").toBeTruthy();
      await user.click(boutonEnregistrer!);

      await waitFor(() => {
        expect(
          demandesProfilPut.length,
          `une demande pour ${saisie.champ} « ${saisie.texteSaisi} »`,
        ).toBe(1);
      });

      // Alors — aucune erreur affichée
      expect(
        messageErreurAffiche(),
        `pas d'erreur pour « ${saisie.texteSaisi} »`,
      ).toBe(false);

      const corps = demandesProfilPut[0]!.corps;
      const valeurEnvoyee = corps[saisie.champ];

      // Nombre exact (pas un texte), pas arrondi ni mal compris (ex. 135)
      expect(typeof valeurEnvoyee).toBe("number");
      expect(valeurEnvoyee).toBe(saisie.nombreEnvoye);
      nombresDistincts.add(saisie.nombreEnvoye);

      // Autres données inchangées dans la demande (absentes ou égales au départ)
      const autres: ChampDecimal[] = (["poids", "taille", "vma"] as const).filter(
        (c) => c !== saisie.champ,
      );
      for (const autre of autres) {
        if (Object.hasOwn(corps, autre)) {
          expect(
            corps[autre],
            `« ${autre} » inchangé lors de la saisie « ${saisie.champ} »`,
          ).toBe(PROFIL_DEPART[autre]);
        }
      }
      if (Object.hasOwn(corps, "age")) {
        expect(corps.age).toBe(PROFIL_DEPART.age);
      }

      // État simulé : seule la donnée saisie a changé
      expect(etat[saisie.champ]).toBe(saisie.nombreEnvoye);
      for (const cle of ["age", "poids", "taille", "vma"] as const) {
        if (cle === saisie.champ) {
          continue;
        }
        expect(etat[cle]).toBe(PROFIL_DEPART[cle]);
      }
    }

    // 6 saisies × 1 demande ; 3 nombres distincts (virgule = point)
    expect(SAISIES).toHaveLength(6);
    expect(nombresDistincts.size).toBe(3);
    expect([...nombresDistincts].sort((a, b) => a - b)).toEqual([
      13.5, 70.5, 175.5,
    ]);
  });
});
