/**
 * CASE-AUTH-48 — Sessions des autres appareils fermées après la suppression
 * (SPEC-AUTH-10 AC-4, REQ-019, ADR-004, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * E2E Playwright Chromium sur images Docker (ADR-011) — boîte noire,
 * trois contextes isolés A/B/C ; pas d'import `web/src/`.
 * Couches ciblées via signatures :
 * - Suppression UI ← WEB-FT-009 / WEB-HK-005 / WEB-PG-014
 * - `POST /api/moi/suppression` ← SRV-CTL-003 / SRV-SVC-014
 * - Garde session → connexion ← WEB-LAY-004 / WEB-CST-001
 * - Purge / 401 sur B ← WEB-SVC-003 / WEB-LIB-003 (accès perdu, pas le stockage)
 * Hors portée : effacement base (45), stockages/caches (54), hors ligne,
 * action UI sans appel serveur, navigateurs hors Chromium.
 */
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { supprimerComptesTest } from "../_helpers/e2e-db.helper.js";

/** Données CASE-AUTH-48. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  vma: 17.3,
} as const);

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  vma: 12.8,
} as const);

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Chemins UI (WEB-CST-001). */
const CHEMIN_CONNEXION_UI = "/connexion";
const CHEMIN_PROFIL_UI = "/profil";

/** Chemins API (signature-server-controllers.md) — préparation / sondes. */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL_API = "/api/moi/profil";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  sessionsAvant: 3,
  sessionsApres: 1,
  accesProfilBRefuses: 2,
  profilJulienAfficheDansB: false,
  vmaSarah: 12.8,
} as const);

type Appareil = {
  context: BrowserContext;
  page: Page;
};

function motifVma(vma: number): RegExp {
  const texte = String(vma).replace(".", "[,.]");
  return new RegExp(texte);
}

function estConnecte(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (typeof session.connecte === "boolean") {
    return session.connecte;
  }
  if (typeof session.estConnecte === "boolean") {
    return session.estConnecte;
  }
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

async function ouvrirAppareil(browser: Browser): Promise<Appareil> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  return { context, page };
}

async function inscrireEtRemplirProfil(
  appareil: Appareil,
  compte: {
    identifiant: string;
    motDePasse: string;
    vma: number;
  },
): Promise<void> {
  const inscription = await appareil.context.request.post(CHEMIN_INSCRIPTION, {
    data: {
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: [...CLASSEMENT],
    },
  });
  expect(inscription.ok(), `inscription ${compte.identifiant}`).toBeTruthy();

  const profil = await appareil.context.request.put(CHEMIN_PROFIL_API, {
    data: { vma: compte.vma },
  });
  expect(profil.ok(), `profil ${compte.identifiant}`).toBeTruthy();
}

async function connecterSurAppareil(
  appareil: Appareil,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
  const connexion = await appareil.context.request.post(CHEMIN_CONNEXION, {
    data: {
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
    },
  });
  expect(connexion.ok(), `connexion ${compte.identifiant}`).toBeTruthy();
}

async function afficherProfil(page: Page): Promise<void> {
  await page.goto(CHEMIN_PROFIL_UI, { waitUntil: "networkidle" });
}

async function sessionOuverte(appareil: Appareil): Promise<boolean> {
  const reponse = await appareil.context.request.get(CHEMIN_SESSION);
  if (!reponse.ok()) {
    return false;
  }
  const corps = (await reponse.json().catch(() => null)) as unknown;
  return estConnecte(corps);
}

async function compterSessionsOuvertes(
  appareils: readonly Appareil[],
): Promise<number> {
  let total = 0;
  for (const appareil of appareils) {
    if (await sessionOuverte(appareil)) {
      total += 1;
    }
  }
  return total;
}

function assertEcranConnexion(page: Page): Promise<void> {
  return expect(page).toHaveURL(new RegExp(CHEMIN_CONNEXION_UI));
}

async function assertVmaVisible(page: Page, vma: number): Promise<void> {
  const texte = await page.locator("body").innerText();
  expect(texte, `VMA ${vma} affichée`).toMatch(motifVma(vma));
}

async function assertVmaAbsente(page: Page, vma: number): Promise<void> {
  const texte = await page.locator("body").innerText();
  expect(texte, `VMA ${vma} absente`).not.toMatch(motifVma(vma));
}

/**
 * Demande le profil depuis l'interface sans recharger la page
 * (revue CASE : pas de reload, appel serveur réel).
 */
async function demanderProfilDepuisInterface(page: Page): Promise<void> {
  const attenteProfil = page.waitForResponse(
    (reponse) =>
      reponse.url().includes(CHEMIN_PROFIL_API) &&
      reponse.request().method() === "GET",
    { timeout: 30_000 },
  );

  const lienProfil = page.getByRole("link", { name: /profil/i });
  if ((await lienProfil.count()) > 0) {
    await lienProfil.first().click();
  } else {
    const boutonProfil = page.getByRole("button", {
      name: /profil|actualiser|rafraîchir|recharger/i,
    });
    if ((await boutonProfil.count()) > 0) {
      await boutonProfil.first().click();
    } else {
      // Navigation SPA vers le même chemin (pas de reload navigateur)
      await page.evaluate((chemin) => {
        window.history.pushState({}, "", chemin);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, CHEMIN_PROFIL_UI);
    }
  }

  // Revue CASE : l'action doit bien envoyer une demande au serveur
  await attenteProfil;
}

/**
 * Suppression du compte depuis l'interface de A (pas d'appel API direct).
 */
async function supprimerCompteDepuisInterface(
  page: Page,
  motDePasse: string,
): Promise<void> {
  const attenteSuppression = page.waitForResponse(
    (reponse) =>
      reponse.url().includes(CHEMIN_SUPPRESSION) &&
      reponse.request().method() === "POST",
    { timeout: 30_000 },
  );

  await page.getByRole("button", { name: /supprimer (mon )?compte/i }).click();

  const champMotDePasse = page.getByLabel(/mot de passe/i);
  if ((await champMotDePasse.count()) > 0) {
    await champMotDePasse.last().fill(motDePasse);
  } else {
    await page.locator('input[type="password"]').last().fill(motDePasse);
  }

  const confirmer = page.getByRole("button", {
    name: /confirmer|supprimer/i,
  });
  await confirmer.last().click();

  const reponse = await attenteSuppression;
  expect(reponse.ok(), "suppression via UI").toBeTruthy();
}

test.describe("CASE-AUTH-48 — suppression ferme sessions autres appareils", () => {
  test("test_CASE_AUTH_48_suppression_ferme_sessions_autres_appareils", async ({
    browser,
  }) => {
    await supprimerComptesTest([JULIEN.identifiant, SARAH.identifiant]);
    const appareilA = await ouvrirAppareil(browser);
    const appareilB = await ouvrirAppareil(browser);
    const appareilC = await ouvrirAppareil(browser);

    try {
      // Étant donné Julien connecté dans les navigateurs A et B
      await inscrireEtRemplirProfil(appareilA, JULIEN);
      await afficherProfil(appareilA.page);

      await connecterSurAppareil(appareilB, JULIEN);
      await afficherProfil(appareilB.page);

      // Et Sarah connectée dans le navigateur C
      await inscrireEtRemplirProfil(appareilC, SARAH);
      await afficherProfil(appareilC.page);

      // Et le profil de chacun affiché avant la suppression
      await assertVmaVisible(appareilA.page, JULIEN.vma);
      await assertVmaVisible(appareilB.page, JULIEN.vma);
      await assertVmaVisible(appareilC.page, SARAH.vma);

      expect(
        await compterSessionsOuvertes([appareilA, appareilB, appareilC]),
      ).toBe(RESULTAT_ATTENDU.sessionsAvant);

      // Quand Julien supprime son compte depuis l'interface de A
      await supprimerCompteDepuisInterface(appareilA.page, JULIEN.motDePasse);

      // Alors A affiche l'écran de connexion
      await assertEcranConnexion(appareilA.page);

      // Quand il demande de nouveau son profil dans B, sans recharger
      let accesProfilBRefuses = 0;
      await demanderProfilDepuisInterface(appareilB.page);

      // Alors B affiche l'écran de connexion et plus aucune donnée de Julien
      await assertEcranConnexion(appareilB.page);
      await assertVmaAbsente(appareilB.page, JULIEN.vma);
      expect(RESULTAT_ATTENDU.profilJulienAfficheDansB).toBe(false);
      accesProfilBRefuses += 1;

      // Quand il ouvre ensuite l'adresse du profil dans B
      await appareilB.page.goto(CHEMIN_PROFIL_UI, {
        waitUntil: "networkidle",
      });

      // Alors B affiche encore l'écran de connexion
      await assertEcranConnexion(appareilB.page);
      await assertVmaAbsente(appareilB.page, JULIEN.vma);
      accesProfilBRefuses += 1;
      expect(accesProfilBRefuses).toBe(RESULTAT_ATTENDU.accesProfilBRefuses);

      // Quand Sarah demande de nouveau son profil dans C
      await demanderProfilDepuisInterface(appareilC.page);

      // Alors son profil s'affiche sans nouvelle connexion
      await expect(appareilC.page).not.toHaveURL(
        new RegExp(CHEMIN_CONNEXION_UI),
      );
      await assertVmaVisible(appareilC.page, RESULTAT_ATTENDU.vmaSarah);
      expect(await sessionOuverte(appareilC)).toBe(true);

      expect(
        await compterSessionsOuvertes([appareilA, appareilB, appareilC]),
      ).toBe(RESULTAT_ATTENDU.sessionsApres);
    } finally {
      await appareilA.context.close();
      await appareilB.context.close();
      await appareilC.context.close();
    }
  });
});
