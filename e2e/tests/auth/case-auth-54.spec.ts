/**
 * CASE-AUTH-54 — Navigateurs sans donnée personnelle après la suppression
 * (SPEC-AUTH-10 AC-5, REQ-019 ; décision d'équipe ; ADR-004, ADR-006, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * E2E Playwright Chromium sur images Docker — boîte noire, deux contextes
 * isolés A/B ; pas d'import `web/src/`. Couches ciblées via signatures :
 * - Suppression UI ← WEB-FT-009 / WEB-HK-005 / WEB-PG-014
 * - `POST /api/moi/suppression` + Clear-Site-Data ← SRV-CTL-003
 * - `purgerDonneesLocales()` ← WEB-LIB-003 (A à la suppression, B au 401)
 * - Client HTTP 401 ← WEB-SVC-003 (`signature-web-infra.md`)
 * Hors portée : base (45), perte d'accès seule (48), déconnexion (52),
 * mécanisme commun (ARCH-22), hors ligne, cache HTTP interne, hors Chromium.
 */
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

/** Données CASE-AUTH-54. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CONSENTEMENT = true;
const PROFIL = Object.freeze({
  age: 43,
  poids: 71.9,
  taille: 178,
  vma: 17.3,
});
const CLASSEMENT = Object.freeze(["peche", "trail"] as const);

/** Clé et contenu témoin (Données CASE). */
const CLE_TEMOIN = "temoin-auth-54";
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
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_PROFIL_API = "/api/moi/profil";
const CHEMIN_CLASSEMENT_API = "/api/moi/classement";
const CHEMIN_SUPPRESSION = "/api/moi/suppression";

/**
 * Marqueurs du compte à chercher dans les caches restants
 * (précache compris) — revue CASE.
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

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  temoinsDepart: 10,
  temoinsApresSuppressionA: 5,
  temoinsApresActionB: 0,
  entreesStockageFin: 0,
  basesIndexedDbFin: 0,
  cookiesFin: 0,
  cachesHorsCoquilleFin: 0,
  donneesCompteDansPrecache: 0,
} as const);

type Appareil = {
  context: BrowserContext;
  page: Page;
};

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

function compterTemoinsPresents(etat: EtatTemoins): number {
  return [
    etat.localStorage,
    etat.sessionStorage,
    etat.indexedDB,
    etat.cookieScript,
    etat.cacheTemoin,
  ].filter(Boolean).length;
}

async function ouvrirAppareil(browser: Browser): Promise<Appareil> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/", { waitUntil: "networkidle" });
  return { context, page };
}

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
  return page.evaluate(async (marqueurs) => {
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
  }, [...MARQUEURS_COMPTE]);
}

async function preparerJulienSurA(appareil: Appareil): Promise<void> {
  const inscription = await appareil.context.request.post(CHEMIN_INSCRIPTION, {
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

  const profil = await appareil.context.request.put(CHEMIN_PROFIL_API, {
    data: { ...PROFIL },
  });
  expect(profil.ok(), "profil Julien").toBeTruthy();

  const classement = await appareil.context.request.put(CHEMIN_CLASSEMENT_API, {
    data: { classementSports: [...CLASSEMENT] },
  });
  expect(classement.ok(), "classement Julien").toBeTruthy();

  await appareil.page.goto(CHEMIN_PROFIL_UI, { waitUntil: "networkidle" });
}

async function connecterJulienSurB(appareil: Appareil): Promise<void> {
  const connexion = await appareil.context.request.post(CHEMIN_CONNEXION, {
    data: {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
    },
  });
  expect(connexion.ok(), "connexion Julien B").toBeTruthy();
  await appareil.page.goto(CHEMIN_PROFIL_UI, { waitUntil: "networkidle" });
}

async function assertProfilAffiche(page: Page): Promise<void> {
  const texte = await page.locator("body").innerText();
  expect(texte, "âge affiché").toMatch(/43/);
  expect(texte, "poids affiché").toMatch(/71[,.]9/);
  expect(texte, "taille affichée").toMatch(/178/);
  expect(texte, "VMA affichée").toMatch(/17[,.]3/);
}

function assertTemoinsComplets(etat: EtatTemoins, libelle: string): void {
  expect(etat.localStorage, `${libelle} localStorage`).toBe(true);
  expect(etat.sessionStorage, `${libelle} sessionStorage`).toBe(true);
  expect(etat.indexedDB, `${libelle} IndexedDB`).toBe(true);
  expect(etat.cookieScript, `${libelle} cookie script`).toBe(true);
  expect(etat.cacheTemoin, `${libelle} cache témoin`).toBe(true);
}

function assertTemoinsAbsents(etat: EtatTemoins, libelle: string): void {
  expect(etat.localStorage, `${libelle} localStorage`).toBe(false);
  expect(etat.sessionStorage, `${libelle} sessionStorage`).toBe(false);
  expect(etat.indexedDB, `${libelle} IndexedDB`).toBe(false);
  expect(etat.cookieScript, `${libelle} cookie script`).toBe(false);
  expect(etat.cacheTemoin, `${libelle} cache témoin`).toBe(false);
}

async function assertNavigateurVide(appareil: Appareil, libelle: string): Promise<void> {
  const stockages = await inspecterStockages(appareil.page);
  expect(stockages.localStorage, `${libelle} localStorage`).toBe(
    RESULTAT_ATTENDU.entreesStockageFin,
  );
  expect(stockages.sessionStorage, `${libelle} sessionStorage`).toBe(
    RESULTAT_ATTENDU.entreesStockageFin,
  );
  expect(stockages.indexedDB, `${libelle} IndexedDB`).toBe(
    RESULTAT_ATTENDU.basesIndexedDbFin,
  );
  expect(stockages.cachesHorsPrecache, `${libelle} caches hors coquille`).toBe(
    RESULTAT_ATTENDU.cachesHorsCoquilleFin,
  );
  expect(stockages.cookieDocument.trim(), `${libelle} document.cookie`).toBe(
    "",
  );

  for (const nom of stockages.nomsCaches) {
    expect(
      nom.startsWith(PREFIXE_PRECACHE_COQUILLE),
      `${libelle} cache résiduel autorisé uniquement : ${nom}`,
    ).toBe(true);
  }

  const cookies = await appareil.context.cookies();
  expect(cookies.length, `${libelle} cookies Playwright (HttpOnly inclus)`).toBe(
    RESULTAT_ATTENDU.cookiesFin,
  );

  expect(
    await cachesContiennentDonneesCompte(appareil.page),
    `${libelle} données compte dans précaches`,
  ).toBe(false);
}

/**
 * Suppression depuis l'interface de A (pas d'appel API ni purge directe).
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

  await page
    .getByRole("button", { name: /supprimer (mon )?compte/i })
    .click();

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

/**
 * Demande le profil depuis l'interface sans recharger la page
 * (revue : action = appel serveur).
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
      await page.evaluate((chemin) => {
        window.history.pushState({}, "", chemin);
        window.dispatchEvent(new PopStateEvent("popstate"));
      }, CHEMIN_PROFIL_UI);
    }
  }

  // Revue CASE : l'action doit bien envoyer une demande au serveur
  await attenteProfil;
}

test.describe("CASE-AUTH-54 — suppression sans donnée dans les navigateurs", () => {
  test("test_CASE_AUTH_54_suppression_sans_donnee_dans_les_navigateurs", async ({
    browser,
  }) => {
    const appareilA = await ouvrirAppareil(browser);
    const appareilB = await ouvrirAppareil(browser);

    try {
      // Étant donné Julien connecté dans A et B, profil affiché
      await preparerJulienSurA(appareilA);
      await assertProfilAffiche(appareilA.page);

      await connecterJulienSurB(appareilB);
      await assertProfilAffiche(appareilB.page);

      // Cookie de session présent sur chaque appareil (HttpOnly inclus)
      const cookiesAAvant = await appareilA.context.cookies();
      const cookiesBAvant = await appareilB.context.cookies();
      expect(
        cookiesAAvant.length,
        "cookie de session A présent",
      ).toBeGreaterThan(0);
      expect(
        cookiesBAvant.length,
        "cookie de session B présent",
      ).toBeGreaterThan(0);

      // Et la même donnée témoin dans cinq emplacements de A et de B
      await injecterTemoins(appareilA.page);
      await injecterTemoins(appareilB.page);

      const temoinsAAvant = await lirePresenceTemoins(appareilA.page);
      const temoinsBAvant = await lirePresenceTemoins(appareilB.page);
      assertTemoinsComplets(temoinsAAvant, "A départ");
      assertTemoinsComplets(temoinsBAvant, "B départ");

      const temoinsDepart =
        compterTemoinsPresents(temoinsAAvant) +
        compterTemoinsPresents(temoinsBAvant);
      expect(temoinsDepart).toBe(RESULTAT_ATTENDU.temoinsDepart);

      // Quand il supprime son compte depuis l'interface de A
      await supprimerCompteDepuisInterface(appareilA.page, MOT_DE_PASSE);

      // Et que l'écran de connexion est affiché dans A
      await expect(appareilA.page).toHaveURL(
        new RegExp(CHEMIN_CONNEXION_UI),
      );

      // Alors les cinq données témoins de A ont disparu
      await expect
        .poll(async () => lirePresenceTemoins(appareilA.page), {
          message: "témoins A absents après suppression",
        })
        .toMatchObject({
          localStorage: false,
          sessionStorage: false,
          indexedDB: false,
          cookieScript: false,
          cacheTemoin: false,
        });

      // Et les cinq données témoins de B sont encore présentes
      // (avant sa prochaine action — pas de reload)
      const temoinsBAvantAction = await lirePresenceTemoins(appareilB.page);
      assertTemoinsComplets(temoinsBAvantAction, "B avant action");

      const temoinsApresA =
        compterTemoinsPresents(await lirePresenceTemoins(appareilA.page)) +
        compterTemoinsPresents(temoinsBAvantAction);
      expect(temoinsApresA).toBe(RESULTAT_ATTENDU.temoinsApresSuppressionA);

      // Quand il demande de nouveau son profil dans B
      await demanderProfilDepuisInterface(appareilB.page);

      // Et que l'écran de connexion est affiché dans B
      await expect(appareilB.page).toHaveURL(
        new RegExp(CHEMIN_CONNEXION_UI),
      );

      // Alors les cinq données témoins de B ont disparu
      await expect
        .poll(async () => lirePresenceTemoins(appareilB.page), {
          message: "témoins B absents après action",
        })
        .toMatchObject({
          localStorage: false,
          sessionStorage: false,
          indexedDB: false,
          cookieScript: false,
          cacheTemoin: false,
        });

      const temoinsFin =
        compterTemoinsPresents(await lirePresenceTemoins(appareilA.page)) +
        compterTemoinsPresents(await lirePresenceTemoins(appareilB.page));
      expect(temoinsFin).toBe(RESULTAT_ATTENDU.temoinsApresActionB);

      // Et aucun cookie ni aucune donnée du compte dans A ou B ;
      // seul le précache coquille peut rester
      await assertNavigateurVide(appareilA, "A fin");
      await assertNavigateurVide(appareilB, "B fin");

      expect(RESULTAT_ATTENDU.donneesCompteDansPrecache).toBe(0);
    } finally {
      await appareilA.context.close();
      await appareilB.context.close();
    }
  });
});
