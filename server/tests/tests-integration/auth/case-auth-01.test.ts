/**
 * CASE-AUTH-01 — Inscription complète : compte créé et utilisateur connecté
 * (SPEC-AUTH-01 AC-1, REQ-015, R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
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

/** Données CASE — six éléments de l'inscription en une seule demande. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const CORPS_INSCRIPTION_COMPLETE = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_SESSION = "/api/session";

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
  roles?: unknown;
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

  // SHD-SCH-002 : identifiant neutre (pas de champ « email » inventé)
  const identifiantBrut = session.identifiant ?? session.identifiantNeutre;
  const identifiant =
    typeof identifiantBrut === "string"
      ? identifiantBrut
      : identifiantBrut === null
        ? null
        : undefined;

  return {
    connecte,
    identifiant,
    roles: session.roles,
  };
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

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

async function lireIdentifiantsComptes(
  accesBdd: AccesBdd,
): Promise<string[]> {
  const resultat = await accesBdd.query(
    `SELECT identifiant FROM comptes ORDER BY identifiant`,
  );
  return resultat.rows.map((ligne) => String(ligne.identifiant));
}

describe("CASE-AUTH-01 — inscription complète compte créé et connecté", () => {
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

  it("test_CASE_AUTH_01_inscription_complete_compte_cree_et_connecte", async () => {
    // Étant donné — visiteur sans session, aucun compte enregistré
    expect(await compterComptes(accesBdd)).toBe(0);

    const clientVisiteur = creerClientTest(adresse);
    const sessionAvant = await getJson(clientVisiteur, CHEMIN_SESSION);
    expect(sessionAvant.statut).toBe(200);
    const etatAvant = lireEtatSession(sessionAvant.corps);
    expect(etatAvant.connecte).toBe(false);

    // Quand — inscription complète (six éléments en une seule demande)
    const inscription = await postJson(
      clientVisiteur,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION_COMPLETE,
    );
    expect(inscription.statut).toBe(200);

    // Alors — un seul compte, identifiant julien@exemple.re
    expect(await compterComptes(accesBdd)).toBe(1);
    expect(await lireIdentifiantsComptes(accesBdd)).toEqual([IDENTIFIANT]);

    // Et — connecté à ce compte sans passer par POST /api/auth/connexion
    const sessionApres = await getJson(clientVisiteur, CHEMIN_SESSION);
    expect(sessionApres.statut).toBe(200);
    const etatApres = lireEtatSession(sessionApres.corps);
    expect(etatApres.connecte).toBe(true);
    expect(etatApres.identifiant).toBe(IDENTIFIANT);

    // Et — un second appareil sans session n'est pas connecté
    const clientSecondAppareil = creerClientTest(adresse);
    const sessionSecond = await getJson(clientSecondAppareil, CHEMIN_SESSION);
    expect(sessionSecond.statut).toBe(200);
    const etatSecond = lireEtatSession(sessionSecond.corps);
    expect(etatSecond.connecte).toBe(false);
    expect(etatSecond.identifiant === null || etatSecond.identifiant === undefined || etatSecond.identifiant === "").toBe(
      true,
    );
  });
});
