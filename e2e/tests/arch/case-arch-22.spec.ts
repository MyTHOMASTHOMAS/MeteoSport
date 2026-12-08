/**
 * CASE-ARCH-22 — Purge locale complète (déconnexion, suppression, 401)
 * (SPEC-ARCH-06 AC-3, ADR-004, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : révocation/suppression en base → CASE-AUTH-52 / 54 ;
 * mode avion → CASE-ARCH-21.
 *
 * Couches ciblées (signatures, E2E boîte noire — pas d'import `web/src/`) :
 * - `local-data-purge.lib.ts` → `purgerDonneesLocales()` (WEB-LIB-003)
 * - `api-client.service.ts` intercepteur 401 hors POST connexion (WEB-SVC-003)
 * - Routes `POST /api/auth/deconnexion`, `POST /api/moi/suppression`
 *   (SRV-CTL-001, SRV-CTL-003) + `Clear-Site-Data: "cache"` (ADR-006)
 * - Redirection connexion : WEB-CST-001 / WEB-CST-002
 */
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import {
  connecterCompteDemo,
  reinitialiserEtInscrireCompte,
  revoquerSessionsCompte,
} from "../_helpers/e2e-db.helper.js";

/** Préfixe du précache coquille autorisé à rester (WEB-LIB-003 / ADR-006). */
const PREFIXE_PRECACHE_COQUILLE = "workbox-precache";

/**
 * Clé d'entrée témoin (Gherkin « entrées témoins ») — infrastructure de test
 * pour prouver la purge (même logique que CASE-AUTH-52, hors Données nominatives).
 */
const CLE_TEMOIN = "temoin-arch-22";

/** En-tête attendu (Données / résultat CASE-ARCH-22). */
const CLEAR_SITE_DATA_ATTENDU = '"cache"';

/** Chemins API (signature-server-controllers.md). */
const CHEMIN_DECONNEXION = "/api/auth/deconnexion";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";
const CHEMIN_CONNEXION_UI = "/connexion";

/** Résultat attendu calculé à la main (CASE-ARCH-22). */
const RESULTAT_ATTENDU = Object.freeze({
  clesResiduelles: 0,
  clearSiteData: CLEAR_SITE_DATA_ATTENDU,
});

type EtatStockages = Readonly<{
  localStorage: number;
  sessionStorage: number;
  indexedDB: number;
  cachesHorsPrecache: number;
  cookieDocument: string;
}>;

type DeclencheurPurge = "deconnexion" | "suppression";

const SCENARIOS = Object.freeze([
  Object.freeze({
    id: "deconnexion" as const satisfies DeclencheurPurge,
    libelleBouton: /se déconnecter/i,
    urlReponse: CHEMIN_DECONNEXION,
  }),
  Object.freeze({
    id: "suppression" as const satisfies DeclencheurPurge,
    libelleBouton: /supprimer (mon )?compte/i,
    urlReponse: CHEMIN_SUPPRESSION,
  }),
]);

/**
 * Injecte des témoins dans les emplacements inspectés (Données CASE) afin
 * que le test échoue si `purgerDonneesLocales()` est retiré.
 */
async function injecterTemoins(page: Page): Promise<void> {
  await page.evaluate(async (cle) => {
    localStorage.setItem(cle, "temoin");
    sessionStorage.setItem(cle, "temoin");
    document.cookie = `${cle}=temoin; path=/`;

    await new Promise<void>((resolve, reject) => {
      const requete = indexedDB.open(cle, 1);
      requete.onupgradeneeded = () => {
        requete.result.createObjectStore("temoins");
      };
      requete.onsuccess = () => {
        requete.result.close();
        resolve();
      };
      requete.onerror = () => {
        reject(requete.error ?? new Error("indexedDB.open"));
      };
    });

    const cache = await caches.open(cle);
    await cache.put(`/${cle}`, new Response("temoin"));
  }, CLE_TEMOIN);
}

/**
 * Inspection `page.evaluate` (Données) : localStorage, sessionStorage,
 * indexedDB.databases(), caches.keys(), document.cookie.
 */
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
      cookieDocument: document.cookie,
    };
  }, PREFIXE_PRECACHE_COQUILLE);
}

function assertStockagesVides(etat: EtatStockages, appareil: string): void {
  expect(etat.localStorage, `${appareil} localStorage`).toBe(
    RESULTAT_ATTENDU.clesResiduelles,
  );
  expect(etat.sessionStorage, `${appareil} sessionStorage`).toBe(
    RESULTAT_ATTENDU.clesResiduelles,
  );
  expect(etat.indexedDB, `${appareil} indexedDB`).toBe(
    RESULTAT_ATTENDU.clesResiduelles,
  );
  expect(etat.cachesHorsPrecache, `${appareil} caches hors précache`).toBe(
    RESULTAT_ATTENDU.clesResiduelles,
  );
  expect(
    etat.cookieDocument.trim(),
    `${appareil} document.cookie sans donnée personnelle`,
  ).toBe("");
}

const IDENTIFIANT_E2E = "julien@exemple.re";
const MOT_DE_PASSE_E2E = "Sentier-2026";

async function ouvrirAppareil(
  browser: Browser,
  shouldInscrire: boolean,
): Promise<{ context: BrowserContext; page: Page }> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  if (shouldInscrire) {
    await reinitialiserEtInscrireCompte(
      context,
      IDENTIFIANT_E2E,
      MOT_DE_PASSE_E2E,
    );
  } else {
    await connecterCompteDemo(context, IDENTIFIANT_E2E, MOT_DE_PASSE_E2E);
  }
  await page.goto("/profil", { waitUntil: "networkidle" });
  await injecterTemoins(page);
  const avant = await inspecterStockages(page);
  expect(
    avant.localStorage +
      avant.sessionStorage +
      avant.indexedDB +
      avant.cachesHorsPrecache,
    "témoins présents avant purge",
  ).toBeGreaterThan(0);
  return { context, page };
}

function assertEnTeteClearSiteData(valeur: string | undefined): void {
  expect(valeur, "en-tête Clear-Site-Data présent").toBeTruthy();
  // Résultat attendu CASE / ADR-006 : valeur exacte `"cache"` (guillemets inclus),
  // sans directives "cookies" (Playwright) ni "storage" (coquille SW conservée).
  const normalise = (valeur ?? "").toLowerCase().replace(/\s+/gu, "");
  expect(normalise, `Clear-Site-Data = ${RESULTAT_ATTENDU.clearSiteData}`).toBe(
    RESULTAT_ATTENDU.clearSiteData,
  );
  expect(normalise.includes("cookies"), 'sans directive "cookies"').toBe(false);
  expect(normalise.includes("storage"), 'sans directive "storage"').toBe(false);
}

test.describe("CASE-ARCH-22 — purge locale multi-appareils", () => {
  for (const scenario of SCENARIOS) {
    test(`test_CASE_ARCH_22_local_storage_and_cache_purge_on_logout_delete_401_${scenario.id}`, async ({
      browser,
    }) => {
      const appareilA = await ouvrirAppareil(browser, true);
      const appareilB = await ouvrirAppareil(browser, false);

      // --- Appareil A : déconnexion ou suppression ---
      await appareilA.page.goto("/profil", { waitUntil: "networkidle" });

      const attenteReponse = appareilA.page.waitForResponse(
        (reponse) =>
          reponse.url().includes(scenario.urlReponse) &&
          reponse.request().method() === "POST",
        { timeout: 30_000 },
      );
      const attenteLoadA = appareilA.page.waitForEvent("load", {
        timeout: 30_000,
      });

      const declencheur = appareilA.page.getByRole("button", {
        name: scenario.libelleBouton,
      });
      await declencheur.click();

      // Suppression : confirmation par mot de passe dans la modale (UI profil).
      if (scenario.id === "suppression") {
        await appareilA.page
          .getByRole("dialog")
          .getByLabel(/mot de passe/i)
          .fill(MOT_DE_PASSE_E2E);
        const confirmer = appareilA.page.getByRole("button", {
          name: /confirmer|supprimer/i,
        });
        if ((await confirmer.count()) > 0) {
          await confirmer.last().click();
        }
      }

      const reponsePurge = await attenteReponse;
      await attenteLoadA;
      await expect(appareilA.page).toHaveURL(
        new RegExp(`${CHEMIN_CONNEXION_UI}`),
      );
      await appareilA.page.waitForLoadState("networkidle");
      const entetesPurge = await reponsePurge.allHeaders();
      assertEnTeteClearSiteData(
        entetesPurge["clear-site-data"] ??
          (await reponsePurge.headerValue("clear-site-data")) ??
          undefined,
      );

      // Appareil A : purgerDonneesLocales() — stockages / caches vides.
      await expect
        .poll(async () => inspecterStockages(appareilA.page), {
          message: "Appareil A vidé après déclencheur",
        })
        .toMatchObject({
          localStorage: 0,
          sessionStorage: 0,
          indexedDB: 0,
          cachesHorsPrecache: 0,
          cookieDocument: "",
        });

      const cookiesA = await appareilA.context.cookies();
      expect(
        cookiesA.length,
        "Appareil A : aucun cookie résiduel (contextes Playwright)",
      ).toBe(RESULTAT_ATTENDU.clesResiduelles);

      await expect(appareilA.page).toHaveURL(
        new RegExp(`${CHEMIN_CONNEXION_UI}`),
      );

      // --- Appareil B : action suivante → HTTP 401 → purge + écran connexion ---
      if (scenario.id === "deconnexion") {
        // Révocation / expiration de session côté serveur pour déclencher 401 sur B
        // sans violer CASE-AUTH-12 (la déconnexion de A seule ne ferme pas B).
        await revoquerSessionsCompte(IDENTIFIANT_E2E);
      }

      const attente401 = appareilB.page.waitForResponse(
        (reponse) =>
          reponse.status() === 401 &&
          !reponse.url().includes("/api/auth/connexion"),
        { timeout: 30_000 },
      );
      const attenteLoadB = appareilB.page.waitForEvent("load", {
        timeout: 30_000,
      });

      await appareilB.page
        .getByRole("link", { name: /profil/i })
        .first()
        .click();

      const reponse401 = await attente401;
      await attenteLoadB;
      await expect(appareilB.page).toHaveURL(
        new RegExp(`${CHEMIN_CONNEXION_UI}`),
      );
      await appareilB.page.waitForLoadState("networkidle");
      expect(reponse401.status()).toBe(401);
      const entetes401 = await reponse401.allHeaders();
      assertEnTeteClearSiteData(
        entetes401["clear-site-data"] ??
          (await reponse401.headerValue("clear-site-data")) ??
          undefined,
      );

      const etatB = await inspecterStockages(appareilB.page);
      assertStockagesVides(etatB, "Appareil B");

      const cookiesB = await appareilB.context.cookies();
      expect(
        cookiesB.length,
        "Appareil B : aucun cookie résiduel après 401",
      ).toBe(RESULTAT_ATTENDU.clesResiduelles);

      await expect(appareilB.page).toHaveURL(
        new RegExp(`${CHEMIN_CONNEXION_UI}`),
      );

      await appareilA.context.close();
      await appareilB.context.close();
    });
  }
});
