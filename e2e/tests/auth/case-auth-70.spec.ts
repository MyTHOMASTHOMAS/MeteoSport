/**
 * CASE-AUTH-70 — Réinitialisation complète, du courriel reçu à la connexion
 * (SPEC-AUTH-03 scénario « Réinitialisation réussie », REQ-015 ; ADR-011 §13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * E2E Playwright Chromium sur images Docker + Mailpit (ADR-011) — boîte noire,
 * pas d'import `web/src/`, pas de simulation d'API ni d'envoi SMTP.
 * Couches ciblées via signatures :
 * - WEB-PG-001 / WEB-PG-003 / WEB-PG-004 (`signature-web-src.md`)
 * - WEB-FT-003 / WEB-FT-004 (`signature-web-components.md`)
 * - SRV-CTL-001 / SRV-SVC-008 / SRV-LIB-024 (`signature-server-*.md`)
 */
import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Page,
} from "@playwright/test";

import { supprimerComptesTest } from "../_helpers/e2e-db.helper.js";

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const ANCIEN_MOT_DE_PASSE = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** UI — chemins écran (WEB-CST-001 / maquettes ECR-CPT-02 / ECR-CPT-03). */
const CHEMIN_CONNEXION_UI = "/connexion";
const CHEMIN_DEMANDE_REINIT_UI = "/mot-de-passe-oublie";

/** Préparation compte uniquement (hors parcours UI de réinitialisation). */
const CHEMIN_INSCRIPTION_API = "/api/auth/inscription";
const CHEMIN_SESSION_API = "/api/session";

/** Mailpit API HTTP (ADR-004 / docker-compose port 8025). */
const MAILPIT_BASE = process.env.E2E_MAILPIT_URL ?? "http://127.0.0.1:8025";
const MAILPIT_MESSAGES = `${MAILPIT_BASE}/api/v1/messages`;
const DELAI_MAX_COURRIEL_MS = 30_000;

type MessageMailpitResume = {
  ID?: string;
  id?: string;
  To?: ReadonlyArray<{ Address?: string; address?: string }>;
  to?: ReadonlyArray<{ Address?: string; address?: string }>;
};

type MessageMailpitDetail = {
  ID?: string;
  id?: string;
  Text?: string;
  text?: string;
  HTML?: string;
  html?: string;
  To?: ReadonlyArray<{ Address?: string; address?: string }>;
  to?: ReadonlyArray<{ Address?: string; address?: string }>;
};

function baseAppOrigin(): string {
  const brut = process.env.E2E_BASE_URL ?? "http://localhost:8080";
  return new URL(brut).origin;
}

function destinatairesMessage(
  message: MessageMailpitResume | MessageMailpitDetail,
): string[] {
  const destinataires = message.To ?? message.to ?? [];
  return destinataires
    .map((d) => (d.Address ?? d.address ?? "").toLowerCase())
    .filter((adresse) => adresse.length > 0);
}

async function viderMailpit(request: APIRequestContext): Promise<void> {
  const reponse = await request.delete(MAILPIT_MESSAGES);
  expect(reponse.ok(), "purge Mailpit").toBeTruthy();
}

async function listerMessagesMailpit(
  request: APIRequestContext,
): Promise<MessageMailpitResume[]> {
  const reponse = await request.get(MAILPIT_MESSAGES);
  expect(reponse.ok(), "liste Mailpit").toBeTruthy();
  const corps = (await reponse.json()) as {
    messages?: MessageMailpitResume[];
    Messages?: MessageMailpitResume[];
  };
  return corps.messages ?? corps.Messages ?? [];
}

async function messagesPourAdresse(
  request: APIRequestContext,
  adresse: string,
): Promise<MessageMailpitResume[]> {
  const cible = adresse.toLowerCase();
  const tous = await listerMessagesMailpit(request);
  return tous.filter((message) =>
    destinatairesMessage(message).includes(cible),
  );
}

async function lireMessageMailpit(
  request: APIRequestContext,
  id: string,
): Promise<MessageMailpitDetail> {
  const reponse = await request.get(`${MAILPIT_BASE}/api/v1/message/${id}`);
  expect(reponse.ok(), `lecture message Mailpit ${id}`).toBeTruthy();
  return (await reponse.json()) as MessageMailpitDetail;
}

/**
 * Extrait le lien de réinitialisation du courriel Mailpit (pas de la base).
 */
function extraireLienReinitialisation(
  message: MessageMailpitDetail,
  origineApp: string,
): string {
  const contenu = [message.HTML, message.html, message.Text, message.text]
    .filter((partie) => typeof partie === "string")
    .join("\n");

  const motifs = [
    new RegExp(
      `(${origineApp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[^\\s"'<>]*reinitialis[^\\s"'<>]*)`,
      "i",
    ),
    new RegExp(
      `(${origineApp.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}/[^\\s"'<>]*(?:mot-de-passe|password-reset|nouveau-mot-de-passe)[^\\s"'<>]*)`,
      "i",
    ),
    /(https?:\/\/[^\s"'<>]+(?:reinitialis|mot-de-passe|password-reset|jeton=|token=)[^\s"'<>]*)/i,
  ];

  for (const motif of motifs) {
    const match = contenu.match(motif);
    if (match?.[1]) {
      return match[1].replace(/[>,.);]+$/, "");
    }
  }
  throw new Error(
    "lien de réinitialisation introuvable dans le courriel Mailpit",
  );
}

async function preparerCompteSansSession(browser: Browser): Promise<void> {
  await supprimerComptesTest([IDENTIFIANT]);
  const context = await browser.newContext();
  const inscription = await context.request.post(CHEMIN_INSCRIPTION_API, {
    data: {
      identifiant: IDENTIFIANT,
      motDePasse: ANCIEN_MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: [...CLASSEMENT],
    },
  });
  expect(inscription.ok(), "inscription Julien (préparation)").toBeTruthy();
  await context.close();
}

async function contexteVierge(browser: Browser): Promise<{
  context: BrowserContext;
  page: Page;
}> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(CHEMIN_CONNEXION_UI, { waitUntil: "networkidle" });
  const cookies = await context.cookies();
  expect(cookies.length, "aucune session au démarrage").toBe(0);
  return { context, page };
}

async function seConnecterUi(
  page: Page,
  identifiant: string,
  motDePasse: string,
): Promise<void> {
  await page.goto(CHEMIN_CONNEXION_UI, { waitUntil: "networkidle" });
  await page.getByLabel(/identifiant|adresse|e-?mail/i).fill(identifiant);
  await page.getByLabel(/^mot de passe$/i).fill(motDePasse);
  await page.getByRole("button", { name: /se connecter|connexion/i }).click();
}

test.describe("CASE-AUTH-70 — réinitialisation complète par courriel", () => {
  test("test_CASE_AUTH_70_reinitialisation_complete_par_courriel", async ({
    browser,
    request,
  }) => {
    const origineApp = baseAppOrigin();

    // Étant donné — application + Mailpit démarrés ; aucun courriel pour Julien
    await viderMailpit(request);
    expect(await messagesPourAdresse(request, IDENTIFIANT)).toHaveLength(0);

    // Et — compte non bloqué préparé avant le parcours UI
    await preparerCompteSansSession(browser);

    // Et — navigateurs A et B isolés, sans session ni donnée enregistrée
    const { context: contextA, page: pageA } = await contexteVierge(browser);
    const { context: contextB, page: pageB } = await contexteVierge(browser);

    // Quand — « Mot de passe oublié » depuis l'écran de connexion de A (UI seule)
    await pageA.goto(CHEMIN_CONNEXION_UI, { waitUntil: "networkidle" });
    await pageA.getByRole("link", { name: /mot de passe oublié/i }).click();
    await expect(pageA).toHaveURL(
      new RegExp(`${CHEMIN_DEMANDE_REINIT_UI}|oublie|reinitialis`, "i"),
    );

    // L'adresse change avant le rendu : sans cette attente, la saisie peut
    // tomber dans le champ de même nom de l'écran de connexion.
    await expect(
      pageA.getByRole("heading", { name: /mot de passe oublié/i }),
    ).toBeVisible();

    await pageA.getByLabel(/adresse|identifiant|e-?mail/i).fill(IDENTIFIANT);
    await pageA.getByRole("button", { name: /envoyer|demander|lien/i }).click();

    // Alors — confirmation de la demande sur A (formulation exacte hors périmètre)
    await expect(pageA.getByText(/compte|lien|envoy/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // Et — Mailpit reçoit un seul courriel pour julien@exemple.re
    // (attente bornée, sans pause fixe — ADR-011 §13)
    await expect
      .poll(
        async () => (await messagesPourAdresse(request, IDENTIFIANT)).length,
        {
          message: "1 courriel Mailpit pour Julien",
          timeout: DELAI_MAX_COURRIEL_MS,
        },
      )
      .toBe(1);

    const resumes = await messagesPourAdresse(request, IDENTIFIANT);
    expect(resumes).toHaveLength(1);
    const idMessage = resumes[0]!.ID ?? resumes[0]!.id;
    expect(idMessage, "id message Mailpit").toBeTruthy();

    const detail = await lireMessageMailpit(request, String(idMessage));
    const lien = extraireLienReinitialisation(detail, origineApp);

    // Lien vers l'application testée (pas une autre adresse)
    const urlLien = new URL(lien);
    expect(urlLien.origin).toBe(origineApp);
    expect(lien).toMatch(
      /reinitialis|mot-de-passe|password-reset|jeton|token/i,
    );

    // Quand — ouverture du lien dans B (sans donnée de A)
    const cookiesBAvant = await contextB.cookies();
    expect(cookiesBAvant.length).toBe(0);
    await pageB.goto(lien, { waitUntil: "networkidle" });

    // Alors — page du nouveau mot de passe
    await expect(
      pageB.getByRole("heading", {
        name: /nouveau mot de passe|réinitialis/i,
      }),
    ).toBeVisible({ timeout: 15_000 });
    await expect(
      pageB.getByLabel(/nouveau mot de passe|mot de passe/i).first(),
    ).toBeVisible();

    // Quand — enregistre Lagon-2027 sur cette page
    await pageB
      .getByLabel(/nouveau mot de passe|mot de passe/i)
      .first()
      .fill(NOUVEAU_MOT_DE_PASSE);
    const champConfirmation = pageB.getByLabel(/confirmer|confirmation/i);
    if ((await champConfirmation.count()) > 0) {
      await champConfirmation.fill(NOUVEAU_MOT_DE_PASSE);
    }
    await pageB
      .getByRole("button", { name: /enregistrer|valider|confirmer/i })
      .click();

    // Alors — réussite indiquée
    await expect(
      pageB.getByText(/modifi|succès|réussi|connectez-vous|connexion/i).first(),
    ).toBeVisible({ timeout: 15_000 });

    // Quand — connexion avec Lagon-2027 depuis l'écran de connexion de B
    await seConnecterUi(pageB, IDENTIFIANT, NOUVEAU_MOT_DE_PASSE);

    // Alors — accès à l'application avec le compte julien@exemple.re
    await expect
      .poll(
        async () => {
          const session = await contextB.request.get(CHEMIN_SESSION_API);
          if (!session.ok()) {
            return null;
          }
          const corps = (await session.json()) as Record<string, unknown>;
          const bloc =
            corps.session !== null && typeof corps.session === "object"
              ? (corps.session as Record<string, unknown>)
              : corps;
          const connecte =
            bloc.connecte === true ||
            bloc.estConnecte === true ||
            bloc.authentifie === true;
          const identifiant =
            typeof bloc.identifiant === "string"
              ? bloc.identifiant
              : typeof bloc.identifiantNeutre === "string"
                ? bloc.identifiantNeutre
                : null;
          return connecte ? identifiant : null;
        },
        {
          message: "session B = julien@exemple.re",
          timeout: 15_000,
        },
      )
      .toBe(IDENTIFIANT);

    // Données partagées A → B = 0 : contextes isolés + lien issu de Mailpit
    // uniquement (déjà prouvé ci-dessus : cookies B vides avant le lien,
    // origin du lien = app, pas de stockage de A).

    await contextA.close();
    await contextB.close();
  });
});
