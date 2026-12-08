/**
 * CASE-AUTH-52 — Aucune donnée personnelle dans le navigateur après déconnexion
 * (SPEC-AUTH-02 AC-7, REQ-015 ; décision d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * E2E Playwright Chromium sur images Docker (ADR-011) — boîte noire,
 * pas d'import `web/src/`. Couches ciblées via signatures :
 * - `purgerDonneesLocales()` ← WEB-LIB-003 (`signature-web-infra.md`)
 * - déclenchée par la commande UI de déconnexion (WEB-HK-002 / WEB-PG-014),
 *   sans appel direct à la purge
 * - `POST /api/auth/deconnexion` ← SRV-CTL-001 + `Clear-Site-Data: "cache"`
 * - précache coquille `workbox-precache*` (ADR-006)
 */
import { expect, test, type BrowserContext, type Page } from "@playwright/test";

import { supprimerComptesTest } from "../_helpers/e2e-db.helper.js";

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const PROFIL = Object.freeze({
  age: 43,
  poids: 71.9,
  taille: 178,
  vma: 17.3,
});
const CLASSEMENT = Object.freeze(["peche", "trail"] as const);
const CONSENTEMENT = true;

/** Clé et contenu témoin (Données CASE) — prouve que la purge agit. */
const CLE_TEMOIN = "temoin-auth-52";
const CONTENU_TEMOIN = JSON.stringify(
  Object.freeze({
    identifiant: IDENTIFIANT,
    profil: PROFIL,
    classement: CLASSEMENT,
    consentement: CONSENTEMENT,
  }),
);

const PREFIXE_PRECACHE_COQUILLE = "workbox-precache";
const CHEMIN_CONNEXION_UI = "/connexion";
const CHEMIN_PROFIL_UI = "/profil";
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL_API = "/api/moi/profil";
const CHEMIN_CLASSEMENT_API = "/api/moi/classement";
const CHEMIN_DECONNEXION = "/api/auth/deconnexion";

/**
 * Marqueurs du compte (Données CASE) — identifiant, contenu témoin complet
 * (profil + classement + consentement) et formes distinctives.
 * Pas de « trail » / « peche » seuls : trop présents dans la coquille précache.
 */
const MARQUEURS_COMPTE = Object.freeze([
  IDENTIFIANT,
  CLE_TEMOIN,
  CONTENU_TEMOIN,
  `"age":${PROFIL.age}`,
  `"poids":${PROFIL.poids}`,
  `"taille":${PROFIL.taille}`,
  `"vma":${PROFIL.vma}`,
  JSON.stringify([...CLASSEMENT]),
  `"consentement":${CONSENTEMENT}`,
] as const);

type EtatTemoins = Readonly<{
  localStorage: boolean;
  sessionStorage: boolean;
  indexedDB: boolean;
  cookieScript: boolean;
  cacheTemoin: boolean;
}>;

type EtatStockages = Readonly<{
  localStorage: number;
  sessionStorage: number;
  indexedDB: number;
  cachesHorsPrecache: number;
  nomsCaches: string[];
  cookieDocument: string;
}>;

/**
 * Injecte la même donnée témoin dans les cinq emplacements (Données CASE).
 */
async function injecterTemoins(page: Page): Promise<void> {
  await page.evaluate(
    async ({ cle, contenu }) => {
      localStorage.setItem(cle, contenu);
      sessionStorage.setItem(cle, contenu);
      document.cookie = `${cle}=${encodeURIComponent(contenu)}; path=/`;

      await new Promise<void>((resolve, reject) => {
        const requete = indexedDB.open(cle, 1);
        requete.onupgradeneeded = () => {
          const base = requete.result;
          if (!base.objectStoreNames.contains("temoins")) {
            base.createObjectStore("temoins");
          }
        };
        requete.onsuccess = () => {
          const base = requete.result;
          const tx = base.transaction("temoins", "readwrite");
          tx.objectStore("temoins").put(contenu, cle);
          tx.oncomplete = () => {
            base.close();
            resolve();
          };
          tx.onerror = () => {
            reject(tx.error ?? new Error("indexedDB.put"));
          };
        };
        requete.onerror = () => {
          reject(requete.error ?? new Error("indexedDB.open"));
        };
      });

      const cache = await caches.open(cle);
      await cache.put(`/${cle}`, new Response(contenu));
    },
    { cle: CLE_TEMOIN, contenu: CONTENU_TEMOIN },
  );
}

async function lirePresenceTemoins(page: Page): Promise<EtatTemoins> {
  return page.evaluate(async (cle) => {
    const bases =
      typeof indexedDB.databases === "function"
        ? await indexedDB.databases()
        : [];
    const indexedDBPresent = bases.some((base) => base.name === cle);
    const nomsCaches = await caches.keys();
    const cacheTemoin = nomsCaches.includes(cle);
    return {
      localStorage: localStorage.getItem(cle) !== null,
      sessionStorage: sessionStorage.getItem(cle) !== null,
      indexedDB: indexedDBPresent,
      cookieScript: document.cookie.split(";").some((partie) => {
        const nom = partie.trim().split("=")[0];
        return nom === cle;
      }),
      cacheTemoin,
    };
  }, CLE_TEMOIN);
}

async function inspecterStockages(page: Page): Promise<EtatStockages> {
  return page.evaluate(async (prefixePrecache) => {
    const bases =
      typeof indexedDB.databases === "function"
        ? await indexedDB.databases()
        : [];
    const nomsCaches = await caches.keys();
    const cachesHorsPrecache = nomsCaches.filter(
      (nom) => !nom.startsWith(prefixePrecache),
    );
    return {
      localStorage: localStorage.length,
      sessionStorage: sessionStorage.length,
      indexedDB: bases.length,
      cachesHorsPrecache: cachesHorsPrecache.length,
      nomsCaches,
      cookieDocument: document.cookie,
    };
  }, PREFIXE_PRECACHE_COQUILLE);
}

/**
 * Cherche des marqueurs du compte dans tous les caches restants
 * (précache coquille compris).
 */
async function cachesContiennentDonneesCompte(page: Page): Promise<boolean> {
  return page.evaluate(
    async (marqueurs) => {
      for (const nom of await caches.keys()) {
        const cache = await caches.open(nom);
        for (const requete of await cache.keys()) {
          const reponse = await cache.match(requete);
          const texte = (await reponse?.text()) ?? "";
          const url = requete.url;
          for (const marqueur of marqueurs) {
            if (texte.includes(marqueur) || url.includes(marqueur)) {
              return true;
            }
          }
        }
      }
      return false;
    },
    [...MARQUEURS_COMPTE],
  );
}

async function preparerCompteConnecte(
  context: BrowserContext,
  page: Page,
): Promise<void> {
  await supprimerComptesTest([IDENTIFIANT]);
  await page.goto("/", { waitUntil: "networkidle" });

  const inscription = await context.request.post(CHEMIN_INSCRIPTION, {
    data: {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: CONSENTEMENT,
      classementSports: [...CLASSEMENT],
    },
  });
  expect(inscription.ok(), "inscription Julien").toBeTruthy();

  const profil = await context.request.put(CHEMIN_PROFIL_API, {
    data: { ...PROFIL },
  });
  expect(profil.ok(), "profil Julien").toBeTruthy();

  const classement = await context.request.put(CHEMIN_CLASSEMENT_API, {
    data: { classementSports: [...CLASSEMENT] },
  });
  expect(classement.ok(), "classement Julien").toBeTruthy();

  await page.goto(CHEMIN_PROFIL_UI, { waitUntil: "networkidle" });
}

test.describe("CASE-AUTH-52 — déconnexion sans donnée dans le navigateur", () => {
  test("test_CASE_AUTH_52_deconnexion_sans_donnee_dans_le_navigateur", async ({
    browser,
  }) => {
    const context = await browser.newContext();
    const page = await context.newPage();

    // Étant donné — Julien connecté, profil affiché
    await preparerCompteConnecte(context, page);

    const texteProfil = await page.locator("body").innerText();
    expect(texteProfil, "âge affiché").toMatch(/43/);
    expect(texteProfil, "poids affiché").toMatch(/71[,.]9/);
    expect(texteProfil, "taille affichée").toMatch(/178/);
    expect(texteProfil, "VMA affichée").toMatch(/17[,.]3/);

    // Cookie de session présent avant témoins (HttpOnly inclus, contexte Playwright)
    const cookiesSessionAvant = await context.cookies();
    expect(
      cookiesSessionAvant.length,
      "cookie de session présent avant déconnexion",
    ).toBeGreaterThan(0);

    // Et — même donnée témoin dans les cinq emplacements
    await injecterTemoins(page);
    const temoinsAvant = await lirePresenceTemoins(page);
    expect(temoinsAvant.localStorage).toBe(true);
    expect(temoinsAvant.sessionStorage).toBe(true);
    expect(temoinsAvant.indexedDB).toBe(true);
    expect(temoinsAvant.cookieScript).toBe(true);
    expect(temoinsAvant.cacheTemoin).toBe(true);

    const cookiesAvant = await context.cookies();
    expect(
      cookiesAvant.some((cookie) => cookie.name === CLE_TEMOIN),
      "cookie témoin lisible par script présent",
    ).toBe(true);
    expect(
      cookiesAvant.some((cookie) => cookie.name !== CLE_TEMOIN),
      "cookie de session encore présent avec le témoin",
    ).toBe(true);

    // Quand — déconnexion via la commande de l'application (pas d'appel direct à la purge)
    const attenteDeconnexion = page.waitForResponse(
      (reponse) =>
        reponse.url().includes(CHEMIN_DECONNEXION) &&
        reponse.request().method() === "POST",
      { timeout: 30_000 },
    );

    const attenteLoadConnexion = page.waitForEvent("load", { timeout: 30_000 });

    await page
      .getByRole("button", { name: /se déconnecter|déconnexion/i })
      .click();
    await attenteDeconnexion;
    await attenteLoadConnexion;

    // Et — écran de connexion affiché avant inspection
    await expect(page).toHaveURL(new RegExp(`${CHEMIN_CONNEXION_UI}`));
    await page.waitForLoadState("networkidle");

    // Alors — les cinq témoins ont disparu ; stockages / caches hors coquille vides
    await expect
      .poll(async () => lirePresenceTemoins(page), {
        message: "témoins absents après déconnexion",
      })
      .toMatchObject({
        localStorage: false,
        sessionStorage: false,
        indexedDB: false,
        cookieScript: false,
        cacheTemoin: false,
      });

    const stockages = await inspecterStockages(page);
    expect(stockages.localStorage).toBe(0);
    expect(stockages.sessionStorage).toBe(0);
    expect(stockages.indexedDB).toBe(0);
    expect(stockages.cachesHorsPrecache).toBe(0);
    expect(stockages.cookieDocument.trim()).toBe("");

    for (const nom of stockages.nomsCaches) {
      expect(
        nom.startsWith(PREFIXE_PRECACHE_COQUILLE),
        `cache résiduel autorisé uniquement : ${nom}`,
      ).toBe(true);
    }

    // Et — aucun cookie ne reste (session HttpOnly inclus, contexte Playwright)
    const cookiesApres = await context.cookies();
    expect(cookiesApres.length, "aucun cookie résiduel").toBe(0);

    // Et — aucune donnée du compte dans les caches restants (précache compris)
    expect(await cachesContiennentDonneesCompte(page)).toBe(false);

    await context.close();
  });
});
