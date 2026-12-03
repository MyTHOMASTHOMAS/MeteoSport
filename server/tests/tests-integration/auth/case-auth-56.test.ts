/**
 * CASE-AUTH-56 — Mot de passe actuel incorrect : aucun changement
 * (SPEC-AUTH-11 AC-2, REQ-114 ; extension d'équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * trois demandes `PUT /api/moi/mot-de-passe` (actuel erroné / vide / absent),
 * puis connexion depuis des clients sans session.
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

/** Données CASE-AUTH-56. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const MOT_DE_PASSE_ERRONE = "Mauvais-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const ECHECS_AVANT_ESSAI = 0;

const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

/**
 * Mots de passe actuels essayés (Gherkin Exemples / Données) :
 * erroné, vide, puis absent.
 */
const ESSAIS_ACTUEL = Object.freeze([
  Object.freeze({
    libelle: "Mauvais-2026",
    corps: Object.freeze({
      motDePasseActuel: MOT_DE_PASSE_ERRONE,
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    }),
  }),
  Object.freeze({
    libelle: "vide",
    corps: Object.freeze({
      motDePasseActuel: "",
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    }),
  }),
  Object.freeze({
    libelle: "absent",
    corps: Object.freeze({
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
    }),
  }),
] as const);

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  changementsRefuses: 3,
  connexionsLagonAcceptees: 0,
  connexionsSentierAcceptees: 3,
} as const);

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

function changementRefuse(reponse: { statut: number }): boolean {
  return reponse.statut < 200 || reponse.statut >= 300;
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

describe("CASE-AUTH-56 — mot de passe actuel incorrect aucun changement", () => {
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

  it("test_CASE_AUTH_56_mot_de_passe_actuel_incorrect_aucun_changement", async () => {
    expect(NOUVEAU_MOT_DE_PASSE.length).toBe(10);
    expect(ESSAIS_ACTUEL.length).toBe(RESULTAT_ATTENDU.changementsRefuses);

    let changementsRefuses = 0;
    let connexionsLagonAcceptees = 0;
    let connexionsSentierAcceptees = 0;

    for (const essai of ESSAIS_ACTUEL) {
      // Rétablit le compte, la session et un compteur à zéro avant chaque essai
      await reinitialiserBaseTest(accesBdd);
      void ECHECS_AVANT_ESSAI;

      const clientCreation = creerClientTest(adresse);
      const inscription = await postJson(
        clientCreation,
        CHEMIN_INSCRIPTION,
        CORPS_INSCRIPTION,
      );
      expect(inscription.statut).toBeGreaterThanOrEqual(200);
      expect(inscription.statut).toBeLessThan(300);

      // Étant donné — julien@exemple.re, connecté et non bloqué
      const appareilConnecte = creerClientTest(adresse);
      const connexion = await postJson(appareilConnecte, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
      });
      expect(connexion.statut).toBeGreaterThanOrEqual(200);
      expect(connexion.statut).toBeLessThan(300);
      const sessionOuverte = await getJson(appareilConnecte, CHEMIN_SESSION);
      expect(estConnecte(sessionOuverte.corps)).toBe(true);
      expect(lireIdentifiantSession(sessionOuverte.corps)).toBe(IDENTIFIANT);

      // Quand — demande Lagon-2027 avec le mot de passe actuel <actuel>
      // (seul le mot de passe actuel n'est pas valide — SRV-CTL-003 / SRV-SVC-009)
      const changement = await putJson(
        appareilConnecte,
        CHEMIN_MOT_DE_PASSE,
        essai.corps,
      );

      // Alors — le changement est refusé
      expect(
        changementRefuse(changement),
        `changement avec actuel « ${essai.libelle} » doit être refusé`,
      ).toBe(true);
      changementsRefuses += 1;

      // Et — connexion avec Lagon-2027 refusée (client sans session)
      const clientLagon = creerClientTest(adresse);
      const sessionLagonAvant = await getJson(clientLagon, CHEMIN_SESSION);
      expect(estConnecte(sessionLagonAvant.corps)).toBe(false);

      const connexionLagon = await postJson(clientLagon, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: NOUVEAU_MOT_DE_PASSE,
      });
      const sessionLagon = await getJson(clientLagon, CHEMIN_SESSION);
      const lagonAcceptee =
        connexionLagon.statut >= 200 &&
        connexionLagon.statut < 300 &&
        estConnecte(sessionLagon.corps);
      expect(
        lagonAcceptee,
        `Lagon-2027 ne doit pas connecter après actuel « ${essai.libelle} »`,
      ).toBe(false);
      if (lagonAcceptee) {
        connexionsLagonAcceptees += 1;
      }

      // Et — connexion avec Sentier-2026 acceptée (autre client sans session)
      // (au plus 2 échecs < 5 : le compte n'est pas bloqué)
      const clientSentier = creerClientTest(adresse);
      const sessionSentierAvant = await getJson(clientSentier, CHEMIN_SESSION);
      expect(estConnecte(sessionSentierAvant.corps)).toBe(false);

      const connexionSentier = await postJson(clientSentier, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
      });
      expect(connexionSentier.statut).toBeGreaterThanOrEqual(200);
      expect(connexionSentier.statut).toBeLessThan(300);
      const sessionSentier = await getJson(clientSentier, CHEMIN_SESSION);
      expect(estConnecte(sessionSentier.corps)).toBe(true);
      expect(lireIdentifiantSession(sessionSentier.corps)).toBe(IDENTIFIANT);
      connexionsSentierAcceptees += 1;
    }

    expect(changementsRefuses).toBe(RESULTAT_ATTENDU.changementsRefuses);
    expect(connexionsLagonAcceptees).toBe(
      RESULTAT_ATTENDU.connexionsLagonAcceptees,
    );
    expect(connexionsSentierAcceptees).toBe(
      RESULTAT_ATTENDU.connexionsSentierAcceptees,
    );
  });
});
