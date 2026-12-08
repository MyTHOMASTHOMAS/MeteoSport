/**
 * CASE-ARCH-35 — Démonstration de bout en bout en local via Docker Compose
 * (SPEC-ARCH-11 AC-1, REQ-111, Contrainte 8, ADR-001, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Découpage CASE :
 * - smoke CI bloquant : `La Possession → Mafate` + export GPX 1.1 ;
 * - suite démo (nightly / complément) : Roche Écrite, Piton des Neiges,
 *   recommandation pêche, comparateur — sans les fusionner dans le smoke.
 *
 * Frontière : PWA mobile → CASE-ARCH-20 ; coût nul → CASE-ARCH-36 ;
 * quota runtime → CASE-ARCH-37.
 *
 * Couches ciblées (signatures, E2E boîte noire Docker — pas d'import `src/`) :
 * - `routes.constants.ts` (WEB-CST-001) — chemins `/connexion`, `/trail/…`,
 *   `/peche`, `/comparateur`
 * - pages WEB-PG-001, 007..009, 011, 013 (`signature-web-src.md`)
 * - formulaires / panneaux WEB-FT-010, 016, 017, 022, 025, 028, 029
 *   (`signature-web-components.md`)
 * - API front WEB-API-003..007 (`signature-web-etat.md`)
 * - contrôleurs SRV-CTL-004, 007, 008, 009 (`signature-server-controllers.md`)
 * - pile ADR-001 : nginx (`web`), api (`server`), db, mailpit — hors `db-test`
 *   et hors IA par défaut (`signature.md` § démonstration locale)
 */
import { expect, test, type Page, type Request } from "@playwright/test";

import {
  assurerReferentielsEtMeteoDemo,
  connecterCompteDemo,
} from "../_helpers/e2e-db.helper.js";

/** Pile locale par défaut (Données CASE / ADR-001). */
const PILE_LOCALE = Object.freeze({
  web: "nginx",
  api: "api",
  db: "db",
  mailpit: "mailpit",
});

/** Hosts localhost acceptés (Résultat attendu : 0 exposition publique). */
const HOSTS_LOCAUX = Object.freeze(["localhost", "127.0.0.1", "[::1]"]);

/** Chemins UI (miroir WEB-CST-001 / case-arch-20). */
const CHEMINS = Object.freeze({
  connexion: "/connexion",
  rechercheTrail: "/trail/recherche",
  trajetConseille: "/trail/trajet-conseille",
  peche: "/peche",
  comparateur: "/comparateur",
});

/** Parcours smoke CI obligatoire (Données CASE : 1 / 1). */
const PARCOURS_SMOKE = Object.freeze({
  depart: "La Possession",
  arrivee: "Mafate",
});

/** Parcours suite démo (Données CASE : 4 / 4). */
const PARCOURS_DEMO = Object.freeze({
  trails: Object.freeze([
    { nom: "Roche Écrite", depart: "Le Brûlé", arrivee: "Roche Écrite" },
    { nom: "Piton des Neiges", depart: "Cilaos", arrivee: "Piton des Neiges" },
  ] as const),
  peche: "recommandation pêche",
  comparateur: "comparateur trail/pêche",
});

/** Résultat attendu calculé à la main (CASE-ARCH-35). */
const RESULTAT_ATTENDU = Object.freeze({
  deploiementsPublicsOuCloud: 0,
  smokeReussis: 1,
  demoReussis: 4,
});

/** Marqueurs GPX 1.1 (REQ-110 / ADR-010 — validation structurelle du fichier remis). */
const GPX_11 = Object.freeze({
  version: /<gpx\b[^>]*\bversion\s*=\s*["']1\.1["']/i,
  xmlns: /http:\/\/www\.topografix\.com\/GPX\/1\/1/i,
});

/**
 * True si l'URL pointe exclusivement vers localhost / loopback
 * (Résultat attendu : 100 % localhost).
 */
/** Hôtes de fonds de carte publics (tuiles IGN / OSM autorisées par ADR-006, hors hébergement applicatif). */
const HOTES_TUILES_CARTO = Object.freeze([
  "data.geopf.fr",
  "tile.openstreetmap.org",
]);

function estUrlLocale(urlBrute: string): boolean {
  let url: URL;
  try {
    url = new URL(urlBrute);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return true;
  }
  return (
    HOSTS_LOCAUX.includes(url.hostname) ||
    HOTES_TUILES_CARTO.includes(url.hostname)
  );
}

/**
 * Collecte les URL de requêtes réseau pour prouver l'absence d'exposition
 * publique (Gherkin Alors smoke).
 */
function installerObservateurLocalhost(page: Page): {
  urls: string[];
  dispose: () => void;
} {
  const urls: string[] = [];
  const surRequete = (requete: Request): void => {
    urls.push(requete.url());
  };
  page.on("request", surRequete);
  return {
    urls,
    dispose: () => {
      page.off("request", surRequete);
    },
  };
}

function assertZeroExpositionPublique(urls: readonly string[]): void {
  const horsLocal = urls.filter((u) => !estUrlLocale(u));
  expect(
    horsLocal,
    `URLs hors localhost (pile ${PILE_LOCALE.web}/${PILE_LOCALE.api}) : ${horsLocal.join(", ")}`,
  ).toEqual([]);
  expect(
    horsLocal.length,
    "déploiements public/cloud requis (résultat attendu = 0)",
  ).toBe(RESULTAT_ATTENDU.deploiementsPublicsOuCloud);
}

/**
 * Prérequis Gherkin : utilisateur authentifié — session seed / harnais Docker
 * (aucun compte inventé hors Données CASE ; même approche que CASE-ARCH-22).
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
 * Recherche trail départ → arrivée (WEB-FT-010 / WEB-PG-007 → WEB-PG-008).
 */
async function executerRechercheTrail(
  page: Page,
  depart: string,
  arrivee: string,
): Promise<void> {
  await page.goto(CHEMINS.rechercheTrail, { waitUntil: "networkidle" });
  await page.getByLabel("Départ", { exact: true }).fill(depart);
  await page.getByLabel("Arrivée", { exact: true }).fill(arrivee);
  await page.getByLabel(/dénivelé/i).fill("2000");
  await page.getByRole("button", { name: /rechercher/i }).click();
  await page.waitForURL(/\/trail\/resultat/, { waitUntil: "networkidle" });
}

/**
 * Affichage météo + verdict (WEB-FT-017, WEB-FT-022 / WEB-PG-008).
 */
async function assertMeteoEtVerdictVisibles(page: Page): Promise<void> {
  await expect(
    page.getByText(/verdict/i).first(),
    "affichage verdict (WEB-FT-017)",
  ).toBeVisible();
  await expect(
    page.getByText(/météo|prévisions|température/i).first(),
    "affichage météo (WEB-FT-022)",
  ).toBeVisible();
}

/**
 * Export GPX 1.1 via panneau WEB-FT-029 → GET `/api/gpx/telechargement`
 * (SRV-CTL-009 / WEB-API-007).
 */
async function exporterEtValiderGpx11(page: Page): Promise<void> {
  await page.getByRole("button", { name: /valider le tracé|valider/i }).click();
  const confirmer = page.getByRole("button", {
    name: /confirmer et valider|confirmer/i,
  });
  if (await confirmer.isVisible().catch(() => false)) {
    await confirmer.click();
  }
  const boutonTelecharger = page.getByRole("button", {
    name: /télécharger le fichier \.gpx|télécharger.*\.gpx/i,
  });
  await expect(boutonTelecharger).toBeVisible();
  const reponsePromise = page.waitForResponse(
    (reponse) =>
      reponse.url().includes("/api/gpx/telechargement") && reponse.ok(),
  );
  await boutonTelecharger.click();
  const reponse = await reponsePromise;
  const contenu = await reponse.text();
  expect(contenu, "contenu GPX non vide").toMatch(/<gpx\b/i);
  expect(contenu, "version GPX 1.1").toMatch(GPX_11.version);
  expect(contenu, "xmlns GPX 1.1 Topografix").toMatch(GPX_11.xmlns);
}

/**
 * Parcours panel « Roche Écrite » / « Piton des Neiges » (WEB-PG-007/008)
 * — affichage météo/verdict + GPX applicable.
 */
async function executerParcoursPanel(
  page: Page,
  parcours: {
    readonly nom: string;
    readonly depart: string;
    readonly arrivee: string;
  },
): Promise<void> {
  await executerRechercheTrail(page, parcours.depart, parcours.arrivee);
  await assertMeteoEtVerdictVisibles(page);
  await exporterEtValiderGpx11(page);
}

/**
 * Recommandation pêche (WEB-PG-011 / WEB-FT-025 / WEB-API-005 / SRV-CTL-007)
 * — affichage classement / spots (REQ-024/025).
 */
async function executerRecommandationPeche(page: Page): Promise<void> {
  await page.goto(CHEMINS.peche, { waitUntil: "networkidle" });
  await page
    .getByRole("button", { name: /recommander|rechercher|lancer/i })
    .click();
  await expect(
    page.getByText(/spot|classement|recommand/i).first(),
    "affichage classement / spots pêche",
  ).toBeVisible();
}

/**
 * Comparateur trail/pêche (WEB-PG-013 / WEB-FT-028 / WEB-API-006 / SRV-CTL-008)
 * — affichage score (REQ-028 / R-12).
 */
async function executerComparateur(page: Page): Promise<void> {
  await page.goto(CHEMINS.comparateur, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /comparer|lancer|calculer/i }).click();
  await expect(
    page.getByText(/score|comparatif|recommand/i).first(),
    "affichage score comparateur",
  ).toBeVisible();
}

test.describe("CASE-ARCH-35 — démo locale Docker Compose (REQ-111)", () => {
  test.describe("smoke CI (bloquant)", () => {
    test("test_CASE_ARCH_35_local_e2e_smoke_possession_mafate", async ({
      page,
      baseURL,
    }) => {
      expect(
        baseURL ?? "",
        "baseURL Playwright = localhost (playwright.config / ADR-001)",
      ).toMatch(/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/);

      const observateur = installerObservateurLocalhost(page);
      let smokeReussis = 0;

      try {
        await assurerSessionAuthentifiee(page);

        await executerRechercheTrail(
          page,
          PARCOURS_SMOKE.depart,
          PARCOURS_SMOKE.arrivee,
        );
        await assertMeteoEtVerdictVisibles(page);
        await exporterEtValiderGpx11(page);
        smokeReussis += 1;

        expect(
          page.url(),
          "parcours smoke abouti sur localhost / Nginx",
        ).toMatch(/^https?:\/\/(localhost|127\.0\.0\.1)/);
        assertZeroExpositionPublique([
          ...observateur.urls,
          page.url(),
          baseURL ?? "",
        ]);

        expect(
          smokeReussis,
          "Smoke CI 1 / 1 (La Possession → Mafate + GPX 1.1)",
        ).toBe(RESULTAT_ATTENDU.smokeReussis);
      } finally {
        observateur.dispose();
      }
    });
  });

  test.describe("suite démo complète (nightly / complément REQ-111)", () => {
    test("test_CASE_ARCH_35_local_e2e_demo_suite_remaining_parcours", async ({
      page,
      baseURL,
    }) => {
      expect(baseURL ?? "", "baseURL Playwright = localhost").toMatch(
        /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?\/?$/,
      );

      const observateur = installerObservateurLocalhost(page);
      let parcoursReussis = 0;

      try {
        await assurerSessionAuthentifiee(page);

        for (const parcours of PARCOURS_DEMO.trails) {
          await executerParcoursPanel(page, parcours);
          parcoursReussis += 1;
        }

        await executerRecommandationPeche(page);
        parcoursReussis += 1;

        await executerComparateur(page);
        parcoursReussis += 1;

        assertZeroExpositionPublique([
          ...observateur.urls,
          page.url(),
          baseURL ?? "",
        ]);

        expect(
          parcoursReussis,
          `suite démo ${PARCOURS_DEMO.trails.map((p) => p.nom).join(", ")}, ${PARCOURS_DEMO.peche}, ${PARCOURS_DEMO.comparateur}`,
        ).toBe(RESULTAT_ATTENDU.demoReussis);
      } finally {
        observateur.dispose();
      }
    });
  });
});
