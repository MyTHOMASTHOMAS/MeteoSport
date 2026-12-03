/**
 * CASE-AUTH-09 — Identifiants corrects : accès à l'application
 * (SPEC-AUTH-02 AC-1, REQ-015, R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * client sans session puis connexion réelle (cookie obtenu via l'API,
 * jamais créé directement en base).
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
const INSTANT_FIXE = "2026-06-15T09:00:00.000+04:00";

/** Données CASE — compte non bloqué, 0 échec, session absente avant l'essai. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

const CORPS_CONNEXION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
});

/** Routes : signatures SRV-CTL-001 / SRV-CTL-002 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type EtatSession = {
  connecte?: boolean;
  identifiant?: string | null;
};

function lireEtatSession(corps: unknown): EtatSession {
  if (corps === null || typeof corps !== "object") {
    return {};
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;

  const connecte =
    typeof session.connecte === "boolean"
      ? session.connecte
      : typeof session.estConnecte === "boolean"
        ? session.estConnecte
        : undefined;

  const identifiantBrut = session.identifiant ?? session.identifiantNeutre;
  const identifiant =
    typeof identifiantBrut === "string"
      ? identifiantBrut
      : identifiantBrut === null
        ? null
        : undefined;

  return { connecte, identifiant };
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

describe("CASE-AUTH-09 — identifiants corrects accès application", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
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

  it("test_CASE_AUTH_09_identifiants_corrects_acces_application", async () => {
    // Étant donné — compte non bloqué créé avant l'essai (0 échec implicite)
    const clientCreation = creerClientTest(adresse);
    const inscription = await postJson(
      clientCreation,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBe(200);

    // Et — appareil sans session (autre client = autre appareil, ADR-011)
    const client = creerClientTest(adresse);
    const sessionAvant = await getJson(client, CHEMIN_SESSION);
    expect(sessionAvant.statut).toBe(200);
    const etatAvant = lireEtatSession(sessionAvant.corps);
    expect(etatAvant.connecte).toBe(false);

    // Quand — connexion avec l'identifiant et le mot de passe du compte
    const connexion = await postJson(client, CHEMIN_CONNEXION, CORPS_CONNEXION);
    expect(connexion.statut).toBe(200);

    // Alors — connecté à julien@exemple.re sur cet appareil
    // (session ouverte par la connexion, pas créée directement en base)
    const sessionApres = await getJson(client, CHEMIN_SESSION);
    expect(sessionApres.statut).toBe(200);
    const etatApres = lireEtatSession(sessionApres.corps);
    expect(etatApres.connecte).toBe(true);
    expect(etatApres.identifiant).toBe(IDENTIFIANT);

    // Et — consultation de son propre profil acceptée (accès à l'application)
    const profil = await getJson(client, CHEMIN_PROFIL);
    expect(profil.statut).toBe(200);
  });
});
