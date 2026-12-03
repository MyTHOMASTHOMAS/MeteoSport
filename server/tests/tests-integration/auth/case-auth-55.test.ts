/**
 * CASE-AUTH-55 — Après un changement, seul le nouveau mot de passe est accepté
 * (SPEC-AUTH-11 AC-1, REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * un client = un appareil (A connecté, B et C sans session avant leur essai).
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

/** Données CASE-AUTH-55. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE_ACTUEL = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const ECHECS_AVANT_CHANGEMENT = 0;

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

describe("CASE-AUTH-55 — changement seul nouveau mot de passe accepté", () => {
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

  it("test_CASE_AUTH_55_changement_seul_nouveau_mot_de_passe_accepte", async () => {
    // Données — 0 échec avant le changement ; nouveau MDP = 10 caractères ≥ 8
    void ECHECS_AVANT_CHANGEMENT;
    expect(NOUVEAU_MOT_DE_PASSE.length).toBe(10);
    expect(NOUVEAU_MOT_DE_PASSE.length).toBeGreaterThanOrEqual(8);

    // Étant donné — julien@exemple.re, compte créé avec Sentier-2026
    const clientCreation = creerClientTest(adresse);
    const inscription = await postJson(
      clientCreation,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // Et — connecté sur l'appareil A, non bloqué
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

    // Quand — il change ce mot de passe pour Lagon-2027 depuis son profil
    // (session A ouverte — SRV-CTL-003 / SRV-SVC-009)
    const changement = await putJson(appareilA, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE_ACTUEL,
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    });

    // Alors — le changement est accepté
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    // Et — connexion avec Sentier-2026 refusée sur l'appareil B (sans session)
    // (CASE : « refusée » — pas de code HTTP inventé)
    const appareilB = creerClientTest(adresse);
    const sessionBAvant = await getJson(appareilB, CHEMIN_SESSION);
    expect(estConnecte(sessionBAvant.corps)).toBe(false);

    const connexionB = await postJson(appareilB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE_ACTUEL,
    });
    const sessionBApres = await getJson(appareilB, CHEMIN_SESSION);
    const connexionBRefusee =
      connexionB.statut < 200 ||
      connexionB.statut >= 300 ||
      !estConnecte(sessionBApres.corps);
    expect(connexionBRefusee).toBe(true);
    expect(estConnecte(sessionBApres.corps)).toBe(false);

    // Et — connexion avec Lagon-2027 acceptée sur l'appareil C (sans session)
    // (1 échec éventuel < 5 : le compte n'est pas bloqué)
    const appareilC = creerClientTest(adresse);
    const sessionCAvant = await getJson(appareilC, CHEMIN_SESSION);
    expect(estConnecte(sessionCAvant.corps)).toBe(false);

    const connexionC = await postJson(appareilC, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: NOUVEAU_MOT_DE_PASSE,
    });
    expect(connexionC.statut).toBeGreaterThanOrEqual(200);
    expect(connexionC.statut).toBeLessThan(300);
    const sessionCApres = await getJson(appareilC, CHEMIN_SESSION);
    expect(estConnecte(sessionCApres.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionCApres.corps)).toBe(IDENTIFIANT);
  });
});
