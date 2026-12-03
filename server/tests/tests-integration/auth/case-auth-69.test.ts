/**
 * CASE-AUTH-69 — Sessions conservées après un changement de mot de passe
 * (SPEC-AUTH-11, scénario « Changement réussi » et décision du 26/11/2026 ;
 * REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * deux clients = deux appareils (A et B) avec sessions ouvertes avant le
 * changement ; consultations du profil avant/après sans reconnexion.
 * Si le serveur renouvelle le cookie de A, `creerClientTest` le conserve.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4), fixe. */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE-AUTH-69. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE_ACTUEL = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const VMA_JULIEN = 17.3;
const SESSIONS_ATTENDUES = 2;
const CONSULTATIONS_ATTENDUES = 4;

const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE_ACTUEL,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

/**
 * Routes : SRV-CTL-001 (auth), SRV-CTL-002 (profil), SRV-CTL-003 (mot de passe) —
 * `signature-server-controllers.md` ; services SRV-SVC-009 / SRV-SVC-011 —
 * `signature-server-services.md`.
 */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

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

function lireIdentifiantSession(corps: unknown): string | null | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (estConnecte(corps) === false) {
    return null;
  }
  const brut = session.identifiant ?? session.identifiantNeutre;
  return typeof brut === "string" ? brut : brut === null ? null : undefined;
}

function lireVma(corps: unknown): number | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const profil =
    enregistre.profil !== null && typeof enregistre.profil === "object"
      ? (enregistre.profil as Record<string, unknown>)
      : enregistre;
  const brut = profil.vma ?? profil.VMA;
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    const n = Number(brut.replace(",", "."));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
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

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "PUT",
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

async function assurerConnexion(
  client: ClientTest,
  motDePasse: string,
): Promise<void> {
  let session = await getJson(client, CHEMIN_SESSION);
  if (!estConnecte(session.corps)) {
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);
    session = await getJson(client, CHEMIN_SESSION);
  }
  expect(estConnecte(session.corps)).toBe(true);
  expect(lireIdentifiantSession(session.corps)).toBe(IDENTIFIANT);
}

describe("CASE-AUTH-69 — sessions conservées après changement de mot de passe", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;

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
  });

  it("test_CASE_AUTH_69_sessions_conservees_apres_changement", async () => {
    // Données — Sentier-2026 (12 car.), Lagon-2027 (10 car.), VMA 17,3
    expect(MOT_DE_PASSE_ACTUEL.length).toBe(12);
    expect(NOUVEAU_MOT_DE_PASSE.length).toBe(10);

    const appareilA = creerClientTest(adresse);
    const appareilB = creerClientTest(adresse);

    // Étant donné — julien@exemple.re, avec une VMA de 17,3 km/h
    const inscription = await postJson(
      appareilA,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    await assurerConnexion(appareilA, MOT_DE_PASSE_ACTUEL);

    const majProfil = await putJson(appareilA, CHEMIN_PROFIL, {
      vma: VMA_JULIEN,
    });
    expect(majProfil.statut).toBeGreaterThanOrEqual(200);
    expect(majProfil.statut).toBeLessThan(300);

    // Et — Julien connecté sur les appareils A et B, avec deux sessions différentes
    await assurerConnexion(appareilB, MOT_DE_PASSE_ACTUEL);

    const sessionAAvant = await getJson(appareilA, CHEMIN_SESSION);
    const sessionBAvant = await getJson(appareilB, CHEMIN_SESSION);
    expect(estConnecte(sessionAAvant.corps)).toBe(true);
    expect(estConnecte(sessionBAvant.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionAAvant.corps)).toBe(IDENTIFIANT);
    expect(lireIdentifiantSession(sessionBAvant.corps)).toBe(IDENTIFIANT);

    const sessionsAvant = [
      estConnecte(sessionAAvant.corps),
      estConnecte(sessionBAvant.corps),
    ].filter(Boolean).length;
    expect(sessionsAvant).toBe(SESSIONS_ATTENDUES);

    // Et — son profil consulté sur A et sur B (avant le changement)
    const profilAAvant = await getJson(appareilA, CHEMIN_PROFIL);
    expect(profilAAvant.statut).toBeGreaterThanOrEqual(200);
    expect(profilAAvant.statut).toBeLessThan(300);
    expect(lireVma(profilAAvant.corps)).toBe(VMA_JULIEN);

    const profilBAvant = await getJson(appareilB, CHEMIN_PROFIL);
    expect(profilBAvant.statut).toBeGreaterThanOrEqual(200);
    expect(profilBAvant.statut).toBeLessThan(300);
    expect(lireVma(profilBAvant.corps)).toBe(VMA_JULIEN);

    // Quand — il change Sentier-2026 pour Lagon-2027 depuis A
    // (SRV-CTL-003 / SRV-SVC-009 — PUT /api/moi/mot-de-passe)
    const changement = await putJson(appareilA, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE_ACTUEL,
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    });

    // Alors — le changement est accepté
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    // Et — A peut encore consulter son profil sans nouvelle connexion
    // (échoue si le changement ferme volontairement la session de A)
    const sessionAApres = await getJson(appareilA, CHEMIN_SESSION);
    expect(estConnecte(sessionAApres.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionAApres.corps)).toBe(IDENTIFIANT);

    const profilAApres = await getJson(appareilA, CHEMIN_PROFIL);
    expect(profilAApres.statut).toBeGreaterThanOrEqual(200);
    expect(profilAApres.statut).toBeLessThan(300);
    expect(lireVma(profilAApres.corps)).toBe(VMA_JULIEN);

    // Et — B peut encore consulter son profil sans nouvelle connexion
    // (échoue si le changement ferme volontairement la session de B)
    const sessionBApres = await getJson(appareilB, CHEMIN_SESSION);
    expect(estConnecte(sessionBApres.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionBApres.corps)).toBe(IDENTIFIANT);

    const profilBApres = await getJson(appareilB, CHEMIN_PROFIL);
    expect(profilBApres.statut).toBeGreaterThanOrEqual(200);
    expect(profilBApres.statut).toBeLessThan(300);
    expect(lireVma(profilBApres.corps)).toBe(VMA_JULIEN);

    // Résultat attendu — 2 sessions après (2 − 0) ; 4/4 consultations ; VMA 17,3
    const sessionsApres = [
      estConnecte(sessionAApres.corps),
      estConnecte(sessionBApres.corps),
    ].filter(Boolean).length;
    expect(sessionsApres).toBe(SESSIONS_ATTENDUES);

    const consultationsAcceptees = [
      profilAAvant,
      profilBAvant,
      profilAApres,
      profilBApres,
    ].filter(
      (r) =>
        r.statut >= 200 &&
        r.statut < 300 &&
        lireVma(r.corps) === VMA_JULIEN,
    ).length;
    expect(consultationsAcceptees).toBe(CONSULTATIONS_ATTENDUES);
  });
});
