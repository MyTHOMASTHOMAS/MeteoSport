/**
 * CASE-AUTH-24 — Mot de passe de moins de 8 caractères : refusé
 * (SPEC-AUTH-04 AC-5 ; décision d'équipe, appui REQ-114).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : inscription et réinitialisation via
 * `creerApplication` ; longueur minimale 8 (Zod / SHD-SCH-002).
 * Ne couvre pas le changement depuis le profil (→ CASE-AUTH-57).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE-AUTH-24. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_TROP_COURT = "Court-7";
const MDP_LIMITE = "Sentier8";
const MDP_SARAH = "Mafate-2025";
const LONGUEUR_MINIMALE = 8;

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_REINIT = "/api/auth/reinitialisation";
const CHEMIN_REINIT_CONFIRMATION = "/api/auth/reinitialisation/confirmation";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type MessageCourriel = {
  destinataire?: string;
  to?: string | { address?: string };
  destinataires?: readonly string[];
  sujet?: string;
  subject?: string;
  texte?: string;
  text?: string;
  html?: string;
};

type TransportCourrielTest = {
  messages: MessageCourriel[];
  attendreEnvoi?: () => Promise<void>;
  synchroniser?: () => Promise<void>;
};

function corpsInscription(identifiant: string, motDePasse: string) {
  return Object.freeze({
    identifiant,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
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
  return false;
}

function lireMessage(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return typeof corps === "string" ? corps : "";
  }
  const enregistre = corps as Record<string, unknown>;
  const candidats = [
    enregistre.message,
    enregistre.motif,
    enregistre.erreur,
    enregistre.error,
  ];
  for (const candidat of candidats) {
    if (typeof candidat === "string" && candidat.length > 0) {
      return candidat;
    }
  }
  // Erreurs de champs éventuelles (Zod / validation)
  const details = enregistre.details ?? enregistre.erreurs ?? enregistre.errors;
  if (Array.isArray(details)) {
    return details
      .map((d) =>
        typeof d === "string"
          ? d
          : d !== null && typeof d === "object" && "message" in d
            ? String((d as { message: unknown }).message)
            : JSON.stringify(d),
      )
      .join(" ");
  }
  return JSON.stringify(corps);
}

/**
 * Vérifie que le motif indique la longueur minimale de 8 caractères
 * (formulation exacte hors portée — CASE « Ce que ce cas ne vérifie pas »).
 */
function assertMotifLongueurMinimale(corps: unknown): void {
  const message = lireMessage(corps).toLowerCase();
  expect(message.length).toBeGreaterThan(0);
  expect(message).toMatch(/8/);
  expect(message).toMatch(/caract/);
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, { method: "GET" });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

function contenuMessage(message: MessageCourriel): string {
  return [message.texte, message.text, message.html, message.sujet, message.subject]
    .filter((partie) => typeof partie === "string")
    .join("\n");
}

function extraireJetonReinitialisation(message: MessageCourriel): string {
  const contenu = contenuMessage(message);
  const motifs = [
    /\/api\/auth\/reinitialisation\/confirmation[^?\s"'<>]*\?[^?\s"'<>]*jeton=([A-Za-z0-9._~-]+)/i,
    /[?&](?:jeton|token)=([A-Za-z0-9._~-]+)/i,
    /reinitialisation\/([A-Za-z0-9._~-]{8,})/i,
  ];
  for (const motif of motifs) {
    const match = contenu.match(motif);
    if (match?.[1]) {
      return match[1];
    }
  }
  throw new Error("jeton de réinitialisation introuvable dans le courriel");
}

async function compterComptes(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total ?? 0);
}

async function demanderEtExtraireJeton(
  adresse: string,
  transportCourriel: TransportCourrielTest,
  identifiant: string,
): Promise<string> {
  transportCourriel.messages.length = 0;
  const demande = await postJson(creerClientTest(adresse), CHEMIN_REINIT, {
    identifiant,
  });
  expect(demande.statut).toBe(200);
  await transportCourriel.attendreEnvoi?.();
  await transportCourriel.synchroniser?.();
  expect(transportCourriel.messages.length).toBeGreaterThanOrEqual(1);
  return extraireJetonReinitialisation(
    transportCourriel.messages[transportCourriel.messages.length - 1]!,
  );
}

describe("CASE-AUTH-24 — mot de passe trop court refusé", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let transportCourriel: TransportCourrielTest;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    transportCourriel =
      (
        dependances as {
          transportCourriel?: TransportCourrielTest;
          mailer?: TransportCourrielTest;
        }
      ).transportCourriel ??
      (dependances as { mailer: TransportCourrielTest }).mailer;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    transportCourriel.messages.length = 0;
  });

  it("test_CASE_AUTH_24_mot_de_passe_trop_court_refuse", async () => {
    // Données — longueurs calculées à la main
    expect(MDP_TROP_COURT.length).toBe(7);
    expect(MDP_LIMITE.length).toBe(LONGUEUR_MINIMALE);
    expect(MDP_TROP_COURT.length).toBeLessThan(LONGUEUR_MINIMALE);
    expect(MDP_LIMITE.length).toBeGreaterThanOrEqual(LONGUEUR_MINIMALE);

    // Étant donné — aucun compte julien@exemple.re
    expect(await compterComptes(accesBdd, IDENTIFIANT_JULIEN)).toBe(0);

    // Et — compte sarah@exemple.re / Mafate-2025
    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // ——— Inscription ———

    // Quand — Julien envoie une inscription valide, sauf Court-7
    const inscriptionCourte = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_TROP_COURT),
    );
    // Alors — inscription refusée
    expect(inscriptionCourte.statut).toBe(400);
    // Et — motif indique au moins 8 caractères
    assertMotifLongueurMinimale(inscriptionCourte.corps);
    // Et — aucun compte créé pour Julien
    expect(await compterComptes(accesBdd, IDENTIFIANT_JULIEN)).toBe(0);

    // Quand — même inscription avec Sentier8
    const inscriptionLimite = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_LIMITE),
    );
    // Alors — compte créé
    expect(inscriptionLimite.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionLimite.statut).toBeLessThan(300);
    expect(await compterComptes(accesBdd, IDENTIFIANT_JULIEN)).toBe(1);

    // ——— Réinitialisation ———

    // Quand — Sarah choisit Court-7 avec un lien valable
    const jetonCourt = await demanderEtExtraireJeton(
      adresse,
      transportCourriel,
      IDENTIFIANT_SARAH,
    );
    const reinitCourte = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton: jetonCourt,
        motDePasse: MDP_TROP_COURT,
        nouveauMotDePasse: MDP_TROP_COURT,
      },
    );
    // Alors — réinitialisation refusée
    expect(reinitCourte.statut).toBe(400);
    // Et — motif indique au moins 8 caractères
    assertMotifLongueurMinimale(reinitCourte.corps);

    // Et — connexion avec Mafate-2025 acceptée (mot de passe inchangé)
    const clientMafate = creerClientTest(adresse);
    const connexionMafate = await postJson(clientMafate, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_SARAH,
      motDePasse: MDP_SARAH,
    });
    expect(connexionMafate.statut).toBeGreaterThanOrEqual(200);
    expect(connexionMafate.statut).toBeLessThan(300);
    const sessionMafate = await getJson(clientMafate, CHEMIN_SESSION);
    expect(estConnecte(sessionMafate.corps)).toBe(true);

    // Quand — Sarah choisit Sentier8 avec un nouveau lien valable
    const jetonLimite = await demanderEtExtraireJeton(
      adresse,
      transportCourriel,
      IDENTIFIANT_SARAH,
    );
    expect(jetonLimite).not.toBe(jetonCourt);

    const reinitLimite = await postJson(
      creerClientTest(adresse),
      CHEMIN_REINIT_CONFIRMATION,
      {
        jeton: jetonLimite,
        motDePasse: MDP_LIMITE,
        nouveauMotDePasse: MDP_LIMITE,
      },
    );
    // Alors — réinitialisation acceptée
    expect(reinitLimite.statut).toBeGreaterThanOrEqual(200);
    expect(reinitLimite.statut).toBeLessThan(300);
  });
});
