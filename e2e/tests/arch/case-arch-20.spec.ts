/**
 * CASE-ARCH-20 — Ergonomie mobile-first sans défilement horizontal et
 * installabilité PWA connectée (SPEC-ARCH-06 AC-1, REQ-101, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : mode avion → CASE-ARCH-21 ; purge locale → CASE-ARCH-22 ;
 * essais iOS Safari / Firefox → fiche de recette ADR-011.
 *
 * Couches ciblées (signatures, sans import applicatif — E2E boîte noire Docker) :
 * - `web/src/constants/routes.constants.ts` (WEB-CST-001)
 * - `web/src/constants/layout.constants.ts` (WEB-CST-003)
 * - `web/src/libs/pwa/service-worker-registration.lib.ts` (WEB-LIB-007)
 * - `web/src/libs/pwa/install-prompt.lib.ts` (WEB-LIB-008)
 * - `web/src/services/installation.service.ts` (WEB-SVC-004)
 * - `web/src/app/sw.ts` (injectManifest, ADR-006 ; CASE / ADR-006 primer sur
 *   l'écart signature generateSW)
 * - pages WEB-PG-001, 007, 008, 011, 013, 014 + main.tsx (WEB-APP-003)
 */
import { expect, test, type Page } from "@playwright/test";

/** Largeur / hauteur mobile de référence (Données CASE-ARCH-20). */
const VIEWPORT_MOBILE = Object.freeze({ width: 375, height: 812 });

/**
 * Chemins des écrans principaux (Gherkin) — miroir attendu de WEB-CST-001
 * (`routes.constants.ts`, signature-web-fondations.md) et ADR-006 (`/connexion`).
 */
const ECRANS_PRINCIPAUX = Object.freeze([
  Object.freeze({ nom: "connexion", chemin: "/connexion" }),
  Object.freeze({ nom: "recherche trail", chemin: "/trail/recherche" }),
  Object.freeze({ nom: "verdict", chemin: "/trail/resultat" }),
  Object.freeze({ nom: "pêche", chemin: "/peche" }),
  Object.freeze({ nom: "comparateur", chemin: "/comparateur" }),
  Object.freeze({ nom: "profil", chemin: "/profil" }),
]);

/** Artefact manifeste PWA (Données CASE / ADR-006). */
const CHEMIN_MANIFESTE = "/manifest.webmanifest";

/** Résultat attendu calculé à la main (CASE-ARCH-20). */
const RESULTAT_ATTENDU = Object.freeze({
  ecransAvecDebordementHorizontal: 0,
  urlsApiDansCachesSw: 0,
});

type MesureDebordement = Readonly<{
  scrollWidth: number;
  innerWidth: number;
}>;

/**
 * Mesure DOM Playwright : `document.documentElement.scrollWidth` vs
 * `window.innerWidth` (revue CASE-ARCH-20).
 */
async function mesurerDebordementHorizontal(
  page: Page,
): Promise<MesureDebordement> {
  return page.evaluate(() => {
    const racine = document.documentElement;
    return {
      scrollWidth: racine.scrollWidth,
      innerWidth: window.innerWidth,
    };
  });
}

/**
 * Attend l'enregistrement du Service Worker (`web/src/app/sw.ts` /
 * WEB-LIB-007 / WEB-SVC-004 / WEB-APP-003) sans erreur.
 */
async function attendreEnregistrementServiceWorker(page: Page): Promise<string> {
  const scriptUrl = await page.waitForFunction(() => {
    return navigator.serviceWorker
      .getRegistration()
      .then((enregistrement) => {
        if (enregistrement === undefined) {
          return null;
        }
        const actif =
          enregistrement.active ??
          enregistrement.waiting ??
          enregistrement.installing;
        return actif?.scriptURL ?? null;
      });
  });
  const url = await scriptUrl.jsonValue();
  if (typeof url !== "string" || url.length === 0) {
    throw new Error("Service Worker non enregistré");
  }
  return url;
}

/**
 * Inspecte `caches.keys()` / `cache.keys()` : compte les URL contenant `/api/`
 * (politique précache ADR-006 — coquille statique uniquement).
 */
async function compterUrlsApiDansCaches(page: Page): Promise<number> {
  return page.evaluate(async () => {
    const nomsCaches = await caches.keys();
    let compteur = 0;
    for (const nom of nomsCaches) {
      const cache = await caches.open(nom);
      const requetes = await cache.keys();
      for (const requete of requetes) {
        if (requete.url.includes("/api/")) {
          compteur += 1;
        }
      }
    }
    return compteur;
  });
}

test.describe("CASE-ARCH-20 — mobile-first et PWA connectée", () => {
  test.use({
    viewport: VIEWPORT_MOBILE,
    isMobile: true,
    hasTouch: true,
  });

  test("test_CASE_ARCH_20_mobile_responsive_and_pwa_installability", async ({
    page,
  }) => {
    // --- Parcours écrans principaux : 0 défilement horizontal parasite ---
    let ecransAvecDebordement = 0;

    for (const ecran of ECRANS_PRINCIPAUX) {
      await page.goto(ecran.chemin, { waitUntil: "networkidle" });

      const viewport = page.viewportSize();
      expect(
        viewport?.width,
        `viewport largeur pour « ${ecran.nom} »`,
      ).toBe(VIEWPORT_MOBILE.width);

      const mesure = await mesurerDebordementHorizontal(page);
      if (mesure.scrollWidth > mesure.innerWidth) {
        ecransAvecDebordement += 1;
      }
    }

    expect(
      ecransAvecDebordement,
      "écrans avec scrollWidth > innerWidth (résultat attendu = 0)",
    ).toBe(RESULTAT_ATTENDU.ecransAvecDebordementHorizontal);

    // --- Manifeste Web App servi avec icônes et métadonnées d'installation ---
    const reponseManifeste = await page.request.get(CHEMIN_MANIFESTE);
    expect(
      reponseManifeste.ok(),
      "manifest.webmanifest HTTP OK",
    ).toBe(true);

    const typeContenu = reponseManifeste.headers()["content-type"] ?? "";
    expect(
      typeContenu.includes("json") || typeContenu.includes("manifest"),
      "Content-Type manifeste (application/manifest+json, ADR-006)",
    ).toBe(true);

    const manifeste = (await reponseManifeste.json()) as Record<
      string,
      unknown
    >;
    expect(
      typeof manifeste.name === "string" && manifeste.name.length > 0,
      "métadonnée name",
    ).toBe(true);
    expect(
      typeof manifeste.short_name === "string" &&
        manifeste.short_name.length > 0,
      "métadonnée short_name",
    ).toBe(true);
    expect(manifeste.start_url, "métadonnée start_url").toBe("/");
    expect(manifeste.scope, "métadonnée scope").toBe("/");
    expect(manifeste.display, "métadonnée display").toBe("standalone");

    const icones = manifeste.icons;
    expect(Array.isArray(icones), "icônes présentes").toBe(true);
    expect(
      (icones as unknown[]).length,
      "au moins une icône d'installation",
    ).toBeGreaterThan(0);

    // --- Service Worker enregistré ; précache sans aucune URL /api/ ---
    await page.goto("/", { waitUntil: "networkidle" });
    const scriptSw = await attendreEnregistrementServiceWorker(page);
    expect(scriptSw.length, "SW enregistré sans erreur (scriptURL)").toBeGreaterThan(
      0,
    );

    await page.waitForFunction(async () => {
      const noms = await caches.keys();
      return noms.length > 0;
    });

    const urlsApiDansCaches = await compterUrlsApiDansCaches(page);
    expect(
      urlsApiDansCaches,
      "URLs /api/ dans les caches SW (résultat attendu = 0)",
    ).toBe(RESULTAT_ATTENDU.urlsApiDansCachesSw);
  });
});
