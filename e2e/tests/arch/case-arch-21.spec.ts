/**
 * CASE-ARCH-21 — Mode hors connexion (REQ-109) vs panne source externe
 * (SPEC-ARCH-06 AC-2, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Frontière : purge locale → CASE-ARCH-22 ; libellés détaillés R-07 → CASE-METEO-*.
 *
 * Couches ciblées (signatures, E2E boîte noire Docker — pas d'import `web/src/`) :
 * - `labels.constants.ts` (WEB-CST-002) — libellés écran hors connexion
 * - `connectivity.types.ts` (WEB-TYP-002)
 * - `network-status.lib.ts` (WEB-LIB-004), `fetch-transport.lib.ts` (WEB-LIB-002)
 * - `connectivity.service.ts` (WEB-SVC-002), `api-client.service.ts` (WEB-SVC-003)
 * - `use-connectivity.hook.ts` (WEB-HK-006)
 * - `offline-screen.tsx` (WEB-FT-036), `connectivity-layout.tsx` (WEB-LAY-001)
 * - Sonde `GET /api/sante` (ADR-006 / Données CASE)
 * - Messages sectoriels météo : `weather.schema.ts` (SHD-SCH-008) via
 *   `GET /api/meteo/zones/:id/previsions` (SRV-CTL-006), affichés sur
 *   `trail-result-page.tsx` (WEB-PG-008) après recherche (WEB-PG-007)
 */
import { expect, test, type Page } from "@playwright/test";

import {
  assurerReferentielsEtMeteoDemo,
  connecterCompteDemo,
} from "../_helpers/e2e-db.helper.js";

/** Simulation coupure réseau (Données CASE-ARCH-21 / ADR-011). */
const COUPURE_RESEAU = true;

/** Sonde serveur (Données CASE / ADR-006). */
const CHEMIN_SONDE_SANTE = "/api/sante";

/**
 * Chemins UI (miroir WEB-CST-001 / case-arch-20 / case-arch-35) —
 * pas de route inventée `/meteo/zones/…` (absente de signature-web-src.md).
 */
const CHEMINS = Object.freeze({
  connexion: "/connexion",
  rechercheTrail: "/trail/recherche",
  resultatTrail: "/trail/resultat",
});

/**
 * Libellés écran hors connexion (miroir WEB-CST-002 / ECR-TRANS-05 rattaché
 * à CASE-ARCH-21) — invitation à se reconnecter, sans données métier.
 */
const LIBELLES_HORS_CONNEXION = Object.freeze({
  titre: "Pas de connexion internet",
  informations: "Les informations ne sont pas disponibles hors connexion.",
  invitation: "Reconnectez-vous pour continuer.",
  action: "Réessayer",
});

/**
 * Zone météo générique pour la réponse API prévisions (SRV-CTL-006) lors de la
 * distinction panne source — identifiant technique de scénario.
 */
const ZONE_METEO_SCENARIO = "zone-arch21-source";

/** Résultat attendu calculé à la main (CASE-ARCH-21). */
const RESULTAT_ATTENDU = Object.freeze({
  ecranReq109EnModeAvion: true,
  ecranReq109EnPanneSourceSeule: false,
});

/**
 * Détecte l'écran dédié REQ-109 (WEB-FT-036 / WEB-LAY-001) via les libellés
 * d'invitation à se reconnecter.
 */
async function ecranHorsConnexionVisible(page: Page): Promise<boolean> {
  const invitation = page.getByText(LIBELLES_HORS_CONNEXION.invitation, {
    exact: false,
  });
  const titre = page.getByText(LIBELLES_HORS_CONNEXION.titre, {
    exact: false,
  });
  return (await invitation.count()) > 0 || (await titre.count()) > 0;
}

/**
 * Écarte une page blanche ou une erreur brute du navigateur (revue CASE).
 */
async function assertPasPageErreurNavigateur(page: Page): Promise<void> {
  const corps = (await page.locator("body").innerText()).trim();
  expect(corps.length, "page non blanche en mode avion").toBeGreaterThan(0);
  expect(corps, "pas d'erreur chrome ERR_*").not.toMatch(
    /ERR_INTERNET_DISCONNECTED|ERR_PROXY_CONNECTION_FAILED|This site can’t be reached|Impossible d’accéder à ce site/i,
  );
}

/**
 * Prérequis Gherkin : utilisateur authentifié — session seed / harnais Docker
 * (même approche que CASE-ARCH-35 / CASE-ARCH-22).
 */
async function assurerSessionAuthentifiee(page: Page): Promise<void> {
  await assurerReferentielsEtMeteoDemo();
  await connecterCompteDemo(
    page.context(),
    "julien@exemple.re",
    "Sentier-2026",
  );
  await page.goto(CHEMINS.rechercheTrail, { waitUntil: "networkidle" });
  expect(
    page.url(),
    "session authentifiée : pas de redirection durable vers /connexion",
  ).not.toMatch(/\/connexion(?:\?|$)/);
}

/**
 * Recherche trail → résultat (WEB-PG-007 → WEB-PG-008) pour afficher les
 * messages sectoriels SPEC-METEO-06 portés par les prévisions.
 */
async function ouvrirResultatTrailAvecMeteo(page: Page): Promise<void> {
  await page.goto(CHEMINS.rechercheTrail, { waitUntil: "networkidle" });
  await page.getByLabel("Départ", { exact: true }).fill("La Possession");
  await page.getByLabel("Arrivée", { exact: true }).fill("Mafate");
  await page.getByLabel(/dénivelé/i).fill("1500");
  await page.getByRole("button", { name: /rechercher/i }).click();
  await page.waitForURL(/\/trail\/resultat/, { waitUntil: "networkidle" });
  expect(page.url()).toMatch(
    new RegExp(`${CHEMINS.resultatTrail.replace("/", "\\/")}(?:\\?|$)`),
  );
}

test.describe("CASE-ARCH-21 — hors connexion vs panne source externe", () => {
  test("test_CASE_ARCH_21_offline_screen_vs_external_source_outage", async ({
    page,
    context,
  }) => {
    // Étant donné un utilisateur authentifié naviguant dans l'application
    await assurerSessionAuthentifiee(page);

    // --- Mode avion : context.setOffline(true) → écran REQ-109 ---
    await context.setOffline(COUPURE_RESEAU);
    await page
      .getByRole("link")
      .first()
      .click({ trial: true, timeout: 1_500 })
      .catch(() => undefined);
    await page
      .reload({ waitUntil: "domcontentloaded", timeout: 5_000 })
      .catch(() => undefined);
    // Tente une action / navigation pour forcer la sonde transport (ADR-006).
    await page
      .goto(CHEMINS.rechercheTrail, {
        waitUntil: "domcontentloaded",
        timeout: 5_000,
      })
      .catch(() => undefined);

    await assertPasPageErreurNavigateur(page);

    const horsConnexionEnAvion = await ecranHorsConnexionVisible(page);
    expect(
      horsConnexionEnAvion,
      "écran REQ-109 affiché en mode avion (résultat attendu = OUI)",
    ).toBe(RESULTAT_ATTENDU.ecranReq109EnModeAvion);

    await expect(
      page.getByText(LIBELLES_HORS_CONNEXION.informations, { exact: false }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: LIBELLES_HORS_CONNEXION.action }),
    ).toBeVisible();

    // Aucune donnée métier simulée / calculée hors ligne (pas de verdict affiché).
    await expect(page.getByText(/verdict/i)).toHaveCount(0);

    // --- Rétablissement : setOffline(false) + GET /api/sante → 200 ---
    const attenteSante = page.waitForResponse(
      (reponse) =>
        reponse.url().includes(CHEMIN_SONDE_SANTE) &&
        reponse.request().method() === "GET",
      { timeout: 30_000 },
    );

    await context.setOffline(false);
    // Relance explicite (bouton Réessayer / évènement online — WEB-SVC-002).
    const boutonReessayer = page.getByRole("button", {
      name: LIBELLES_HORS_CONNEXION.action,
    });
    if (await boutonReessayer.isVisible().catch(() => false)) {
      await boutonReessayer.click({ timeout: 3_000 }).catch(() => undefined);
    }

    const reponseSante = await attenteSante;
    expect(reponseSante.status(), "GET /api/sante répond 200").toBe(200);

    await expect
      .poll(async () => ecranHorsConnexionVisible(page), {
        message: "écran hors connexion disparaît après rétablissement",
      })
      .toBe(false);

    // Application accessible (navigation possible hors écran REQ-109).
    await page.goto(CHEMINS.rechercheTrail, { waitUntil: "networkidle" });
    expect(await ecranHorsConnexionVisible(page)).toBe(false);

    // --- Panne source externe seule (réseau client OK, sonde 200) ---
    // Simulation côté réponses API applicatives (SRV-CTL-006 / SHD-SCH-008) :
    // le transport réussit ; seul un message sectoriel SPEC-METEO-06 est porté.
    // Affichage sur WEB-PG-008 (pas de route UI `/meteo/zones/…`).
    await page.route("**/api/meteo/zones/*/previsions", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          zoneId: ZONE_METEO_SCENARIO,
          indisponibilites: [
            Object.freeze({
              secteur: ZONE_METEO_SCENARIO,
              nature: "source_indisponible",
              message:
                "Prévision indisponible pour la zone — source indisponible.",
            }),
          ],
        }),
      });
    });

    await ouvrirResultatTrailAvecMeteo(page);

    const santeToujours = await page.request.get(CHEMIN_SONDE_SANTE);
    expect(santeToujours.status(), "sonde sante toujours 200").toBe(200);

    const horsConnexionEnPanneSource = await ecranHorsConnexionVisible(page);
    expect(
      horsConnexionEnPanneSource,
      "écran REQ-109 en panne source seule (résultat attendu = NON)",
    ).toBe(RESULTAT_ATTENDU.ecranReq109EnPanneSourceSeule);

    // Message sectoriel SPEC-METEO-06 présent dans la page (pas le plein écran
    // REQ-109) — sans figer les libellés détaillés R-07 (→ CASE-METEO-*).
    await expect(page.getByText(/indisponible/i).first()).toBeVisible();
  });
});
