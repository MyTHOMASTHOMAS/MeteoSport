/**
 * CASE-AUTH-57 — Changement vers un mot de passe non conforme : refusé
 * (SPEC-AUTH-11 AC-3, REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * `PUT /api/moi/mot-de-passe` avec longueur minimale 8 (SHD-SCH-002).
 * Ne couvre pas inscription / réinitialisation (→ CASE-AUTH-24).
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

/** Données CASE-AUTH-57. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE_ACTUEL = "Sentier-2026";
const MDP_TROP_COURT = "Court-7";
const MDP_LIMITE = "Sentier8";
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
 * Motif indique la longueur minimale de 8 caractères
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

describe("CASE-AUTH-57 — changement mot de passe trop court refusé", () => {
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

  it("test_CASE_AUTH_57_changement_mot_de_passe_trop_court_refuse", async () => {
    // Données — longueurs calculées à la main
    expect(MDP_TROP_COURT.length).toBe(7);
    expect(MDP_LIMITE.length).toBe(LONGUEUR_MINIMALE);
    expect(MDP_TROP_COURT.length).toBeLessThan(LONGUEUR_MINIMALE);
    expect(MDP_LIMITE.length).toBeGreaterThanOrEqual(LONGUEUR_MINIMALE);

    // Étant donné — julien@exemple.re / Sentier-2026, connecté et non bloqué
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

    // Quand — remplace par Court-7, avec le bon mot de passe actuel
    // (seul le nouveau n'est pas valide — SRV-CTL-003 / SRV-SVC-009)
    const changementCourt = await putJson(appareilA, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE_ACTUEL,
      nouveauMotDePasse: MDP_TROP_COURT,
    });

    // Alors — le changement est refusé (pas de code HTTP inventé : CASE dit « refusé »)
    expect(
      changementCourt.statut < 200 || changementCourt.statut >= 300,
    ).toBe(true);
    // Et — le motif indique qu'il faut au moins 8 caractères
    assertMotifLongueurMinimale(changementCourt.corps);

    // Et — connexion avec Sentier-2026 acceptée (mot de passe inchangé)
    const clientSentier = creerClientTest(adresse);
    const connexionSentier = await postJson(clientSentier, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE_ACTUEL,
    });
    expect(connexionSentier.statut).toBeGreaterThanOrEqual(200);
    expect(connexionSentier.statut).toBeLessThan(300);
    const sessionSentier = await getJson(clientSentier, CHEMIN_SESSION);
    expect(estConnecte(sessionSentier.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionSentier.corps)).toBe(IDENTIFIANT);

    // Quand — remplace par Sentier8, avec le bon mot de passe actuel
    const sessionAvantLimite = await getJson(appareilA, CHEMIN_SESSION);
    expect(estConnecte(sessionAvantLimite.corps)).toBe(true);

    const changementLimite = await putJson(appareilA, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE_ACTUEL,
      nouveauMotDePasse: MDP_LIMITE,
    });

    // Alors — le changement est accepté
    expect(changementLimite.statut).toBeGreaterThanOrEqual(200);
    expect(changementLimite.statut).toBeLessThan(300);

    // Et — connexion avec Sentier8 acceptée
    const clientLimite = creerClientTest(adresse);
    const connexionLimite = await postJson(clientLimite, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_LIMITE,
    });
    expect(connexionLimite.statut).toBeGreaterThanOrEqual(200);
    expect(connexionLimite.statut).toBeLessThan(300);
    const sessionLimite = await getJson(clientLimite, CHEMIN_SESSION);
    expect(estConnecte(sessionLimite.corps)).toBe(true);
    expect(lireIdentifiantSession(sessionLimite.corps)).toBe(IDENTIFIANT);
  });
});
