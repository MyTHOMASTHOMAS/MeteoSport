/**
 * CASE-GPX-13 — Sans connexion, aucun fichier et invitation à se reconnecter
 * (SPEC-GPX-02 AC-7, REQ-109, Contrainte 6, ADR-010, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * E2E Playwright Chromium sur images Docker Compose (ADR-011 pts 1, 2) —
 * boîte noire, pas d'import `web/src/`. Couches ciblées via signatures :
 * - `gpx-export-panel.tsx` (WEB-FT-029) — validation + téléchargement
 * - `use-gpx-export.hook.ts` (WEB-HK-015), `gpx.api.ts` (WEB-API-007)
 * - `file-download.lib.ts` (WEB-LIB-005) — remise Blob
 * - `network-status.lib.ts` / `connectivity` (WEB-LIB-004, WEB-LAY-001) — REQ-109
 * - `GET /api/gpx/telechargement` (SRV-CTL-009)
 *
 * Hors portée : écran général hors connexion (`CASE-ARCH-21`), coupure
 * mi-réponse serveur (`CASE-GPX-20`), session expirée (`CASE-GPX-21`),
 * texte exact REQ-109.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { expect, test, type Download, type Page } from "@playwright/test";

import {
  assurerReferentielsEtMeteoDemo,
  reinitialiserEtInscrireCompte,
} from "../_helpers/e2e-db.helper.js";

/** Données CASE. */
const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const DEPART = "La Possession";
const ARRIVEE = "Mafate";

/** Résultat attendu — nom du fichier après retour de connexion (date courante La Réunion). */
const DATE_REUNION = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Indian/Reunion",
}).format(new Date());
const NOM_FICHIER_ATTENDU = `meteosport_la-possession_mafate_${DATE_REUNION}.gpx`;

/** Données CASE — attente sans téléchargement hors connexion. */
const ATTENTE_TELECHARGEMENT_MS = 5_000;

const CHEMINS = Object.freeze({
  connexion: "/connexion",
  rechercheTrail: "/trail/recherche",
  resultatTrail: "/trail/resultat",
});

/**
 * Libellés REQ-109 (miroir WEB-CST-002 / CASE-ARCH-21) — invitation à se
 * reconnecter, sans assert du texte exact complet.
 */
const LIBELLES_REQ_109 = Object.freeze({
  invitation: /reconnect/i,
  horsConnexion: /pas de connexion|hors connexion|connexion internet/i,
});

const BOUTON_TELECHARGER = /télécharger le fichier\s*\.gpx|télécharger.*\.gpx/i;
const BOUTON_VALIDER = /valider le tracé|valider/i;

/**
 * Connexion Julien via l'UI (Données CASE) — session pour validation GPX.
 */
async function connecterJulien(page: Page): Promise<void> {
  await assurerReferentielsEtMeteoDemo();
  const prep = await page.context().browser()!.newContext();
  await reinitialiserEtInscrireCompte(
    prep,
    COMPTE_JULIEN.identifiant,
    COMPTE_JULIEN.motDePasse,
  );
  await prep.close();
  await page.goto(CHEMINS.connexion, { waitUntil: "networkidle" });
  await page
    .getByLabel(/identifiant|adresse|e-?mail|courriel/i)
    .fill(COMPTE_JULIEN.identifiant);
  await page.getByLabel(/mot de passe/i).fill(COMPTE_JULIEN.motDePasse);
  await page.getByRole("button", { name: /connexion|se connecter/i }).click();
  await page.waitForURL((url) => !url.pathname.includes("/connexion"), {
    timeout: 15_000,
  });
}

/**
 * Recherche + validation du tracé « La Possession → Mafate » (WEB-PG-007/008,
 * WEB-FT-029) — avant toute coupure réseau.
 */
async function rechercherEtValiderTrace(page: Page): Promise<void> {
  await page.goto(CHEMINS.rechercheTrail, { waitUntil: "networkidle" });
  await page.getByLabel("Départ", { exact: true }).fill(DEPART);
  await page.getByLabel("Arrivée", { exact: true }).fill(ARRIVEE);
  await page.getByLabel(/dénivelé/i).fill("1500");
  await page.getByRole("button", { name: /rechercher/i }).click();
  await page.waitForURL(/\/trail\/resultat/, { waitUntil: "networkidle" });

  await page.getByRole("button", { name: BOUTON_VALIDER }).click();
  // Confirmation éventuelle (sentier / verdict) — hors portée stricte, tolérée.
  const confirmer = page.getByRole("button", {
    name: /je confirme|confirmer|oui|valider quand même/i,
  });
  if (await confirmer.isVisible().catch(() => false)) {
    await confirmer.click();
  }
  await expect(
    page.getByRole("button", { name: BOUTON_TELECHARGER }),
  ).toBeVisible();
}

function dossierTelechargementsTemporaire(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "gpx13-downloads-"));
}

function listerFichiers(dossier: string): string[] {
  if (!fs.existsSync(dossier)) {
    return [];
  }
  return fs.readdirSync(dossier).filter((nom) => !nom.startsWith("."));
}

test.describe("CASE-GPX-13 — sans connexion aucun fichier GPX", () => {
  test("test_CASE_GPX_13_sans_connexion_aucun_fichier", async ({ browser }) => {
    const dossierTelechargements = dossierTelechargementsTemporaire();
    expect(listerFichiers(dossierTelechargements)).toEqual([]);

    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();

    const telechargementsCaptures: Download[] = [];
    page.on("download", (download) => {
      telechargementsCaptures.push(download);
    });

    // Étant donné Julien connecté + tracé validé + dossier vide
    await connecterJulien(page);
    await rechercherEtValiderTrace(page);
    expect(listerFichiers(dossierTelechargements)).toEqual([]);
    expect(telechargementsCaptures.length).toBe(0);

    // Quand le navigateur passe hors connexion (après validation)
    await context.setOffline(true);

    // Et Julien appuie sur « Télécharger le fichier .gpx » (si encore affiché avant l'écran REQ-109)
    const downloadHorsLigne = page
      .waitForEvent("download", { timeout: ATTENTE_TELECHARGEMENT_MS })
      .then((d) => d)
      .catch(() => null);
    const boutonTelecharger = page.getByRole("button", {
      name: BOUTON_TELECHARGER,
    });
    if (await boutonTelecharger.isVisible().catch(() => false)) {
      await boutonTelecharger.click({ timeout: 2_000 }).catch(() => undefined);
    }

    // Alors aucun téléchargement pendant 5 s ; dossier vide ; message REQ-109
    const eventHorsLigne = await downloadHorsLigne;
    expect(
      eventHorsLigne,
      "aucun événement download hors connexion",
    ).toBeNull();
    expect(telechargementsCaptures.length).toBe(0);
    expect(listerFichiers(dossierTelechargements)).toEqual([]);

    const invitation = page.getByText(LIBELLES_REQ_109.invitation);
    const horsConnexion = page.getByText(LIBELLES_REQ_109.horsConnexion);
    const messageVisible =
      (await invitation.count()) > 0 || (await horsConnexion.count()) > 0;
    expect(messageVisible, "message REQ-109 invitant à se reconnecter").toBe(
      true,
    );

    // Quand le navigateur retrouve la connexion
    await context.setOffline(false);
    // Laisser le transport / sonde santé se rétablir (ADR-006).
    const boutonReessayer = page.getByRole("button", {
      name: /réessayer|reconnect/i,
    });
    if (await boutonReessayer.isVisible().catch(() => false)) {
      await boutonReessayer.click({ timeout: 3_000 }).catch(() => undefined);
    }
    await expect(boutonTelecharger).toBeVisible({ timeout: 15_000 });

    // Et nouvel appui → fichier attendu téléchargé (témoin session intacte)
    const downloadPromise = page.waitForEvent("download", { timeout: 30_000 });
    await boutonTelecharger.click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toBe(NOM_FICHIER_ATTENDU);
    const cheminLocal = path.join(
      dossierTelechargements,
      download.suggestedFilename(),
    );
    await download.saveAs(cheminLocal);

    expect(fs.existsSync(cheminLocal)).toBe(true);
    expect(fs.statSync(cheminLocal).size).toBeGreaterThan(0);
    expect(listerFichiers(dossierTelechargements)).toContain(
      NOM_FICHIER_ATTENDU,
    );
    // Un seul fichier remis après retour réseau (pas un ancien hors connexion).
    expect(telechargementsCaptures.length).toBe(1);

    await context.close();
    fs.rmSync(dossierTelechargements, { recursive: true, force: true });
  });
});
