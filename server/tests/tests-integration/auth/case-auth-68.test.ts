/**
 * CASE-AUTH-68 — Nouveau mot de passe identique à l'actuel : accepté
 * (SPEC-AUTH-11 cas limite 2, REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * `PUT /api/moi/mot-de-passe` avec nouveau = actuel (conforme ≥ 8).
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

/** Données CASE-AUTH-68. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE_ACTUEL = "Sentier-2026";
/** Identique à l'actuel (cas limite 2 — aucune règle d'historique). */
const NOUVEAU_MOT_DE_PASSE = "Sentier-2026";
const LONGUEUR_MINIMALE = 8;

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
 * Routes : SRV-CTL-001 (auth), SRV-CTL-003 (moi) —
 * `signature-server-controllers.md`.
 */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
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

describe("CASE-AUTH-68 — nouveau mot de passe identique accepté", () => {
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

  it("test_CASE_AUTH_68_nouveau_mot_de_passe_identique_accepte", async () => {
    // Données — Sentier-2026 conforme (12 ≥ 8) et identique à l'actuel
    expect(NOUVEAU_MOT_DE_PASSE.length).toBe(12);
    expect(NOUVEAU_MOT_DE_PASSE.length).toBeGreaterThanOrEqual(LONGUEUR_MINIMALE);
    expect(NOUVEAU_MOT_DE_PASSE).toBe(MOT_DE_PASSE_ACTUEL);

    // Étant donné — julien@exemple.re, connecté et non bloqué
    const inscription = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    const appareilA = creerClientTest(adresse);
    const connexionA = await postJson(appareilA, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE_ACTUEL,
    });
    expect(connexionA.statut).toBeGreaterThanOrEqual(200);
    expect(connexionA.statut).toBeLessThan(300);
    const sessionA = await getJson(appareilA, CHEMIN_SESSION);
    expect(estConnecte(sessionA.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionA.corps)).toBe(IDENTIFIANT);

    // Quand — il demande Sentier-2026 comme nouveau, avec le bon actuel
    // (actuel et nouveau exactement les mêmes — SRV-CTL-003 / SRV-SVC-009)
    const changement = await putJson(appareilA, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE_ACTUEL,
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    });

    // Alors — le changement est accepté (pas seulement la connexion ensuite)
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    // Et — connexion avec Sentier-2026 acceptée sur un autre appareil
    // (sans session avant la connexion)
    const appareilB = creerClientTest(adresse);
    const sessionBAvant = await getJson(appareilB, CHEMIN_SESSION);
    expect(estConnecte(sessionBAvant.corps)).toBe(false);

    const connexionB = await postJson(appareilB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: NOUVEAU_MOT_DE_PASSE,
    });
    expect(connexionB.statut).toBeGreaterThanOrEqual(200);
    expect(connexionB.statut).toBeLessThan(300);
    const sessionB = await getJson(appareilB, CHEMIN_SESSION);
    expect(estConnecte(sessionB.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionB.corps)).toBe(IDENTIFIANT);
  });
});
