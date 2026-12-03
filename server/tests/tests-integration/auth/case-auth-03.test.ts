/**
 * CASE-AUTH-03 — Attestation d'âge non cochée : aucun compte créé
 * (SPEC-AUTH-01 AC-3, REQ-015, cas limite 1).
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

/** Données CASE — inscription valide sauf attestation d'âge. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

/**
 * Base valide sur tous les autres points (CGU, consentement, classement).
 * Aucun champ `âge` / `age` : l'attestation est indépendante du profil.
 * Seule l'attestation varie selon les exemples Gherkin.
 */
const BASE_INSCRIPTION_VALIDE = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SPORTS,
});

/** Exemples CASE : non cochée (`false`) puis absente de la demande. */
const EXEMPLES_ATTESTATION = Object.freeze([
  Object.freeze({
    libelle: "non_cochee",
    corps: Object.freeze({
      ...BASE_INSCRIPTION_VALIDE,
      attestationAge: false,
    }),
  }),
  Object.freeze({
    libelle: "absente",
    corps: Object.freeze({ ...BASE_INSCRIPTION_VALIDE }),
  }),
]);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_SESSION = "/api/session";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

function lireMessage(corps: unknown): string {
  if (corps !== null && typeof corps === "object" && "message" in corps) {
    const message = (corps as { message: unknown }).message;
    return typeof message === "string" ? message : "";
  }
  return "";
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

async function compterLignes(
  accesBdd: AccesBdd,
  table: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM ${table}`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

describe("CASE-AUTH-03 — attestation d'âge absente, inscription refusée", () => {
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

  it.each(EXEMPLES_ATTESTATION)(
    "test_CASE_AUTH_03_attestation_age_absente_inscription_refusee_$libelle",
    async ({ corps }) => {
      // Étant donné — aucun compte ; seule l'attestation n'est pas valide
      expect(await compterLignes(accesBdd, "compte")).toBe(0);
      expect(Object.hasOwn(corps, "acceptationCgu")).toBe(true);
      expect((corps as { acceptationCgu: boolean }).acceptationCgu).toBe(true);
      expect((corps as { consentement: boolean }).consentement).toBe(true);
      expect((corps as { classementSports: unknown }).classementSports).toEqual(
        [...CLASSEMENT_SPORTS],
      );
      // Revue : aucun âge envoyé (attestation ≠ profil)
      expect(Object.hasOwn(corps, "age")).toBe(false);
      expect(Object.hasOwn(corps, "âge")).toBe(false);

      const client = creerClientTest(adresse);

      // Quand — envoi avec attestation non cochée ou absente
      const inscription = await postJson(client, CHEMIN_INSCRIPTION, corps);

      // Alors — inscription refusée
      expect(inscription.statut).toBe(400);
      expect(inscription.corps).toEqual({ message: expect.any(String) });

      // Et — motif vise la limite d'âge de 15 ans (pas un autre élément)
      const message = lireMessage(inscription.corps).toLocaleLowerCase("fr-FR");
      expect(
        (message.includes("15") &&
          (message.includes("âge") ||
            message.includes("age") ||
            message.includes("ans"))) ||
          message.includes("attestation"),
      ).toBe(true);
      expect(message.includes("cgu") || message.includes("conditions")).toBe(
        false,
      );
      expect(message.includes("classement") || message.includes("sport")).toBe(
        false,
      );
      expect(message.includes("consentement")).toBe(false);

      // Et — aucun compte, ni consentement, ni classement conservés
      expect(await compterLignes(accesBdd, "compte")).toBe(0);
      expect(await compterLignes(accesBdd, "profil_forme")).toBe(0);
      expect(await compterLignes(accesBdd, "consentement")).toBe(0);
      expect(await compterLignes(accesBdd, "classement_sport")).toBe(0);

      // Et — visiteur non connecté
      const session = await getJson(client, CHEMIN_SESSION);
      expect(session.statut).toBe(200);
      expect(estConnecte(session.corps)).toBe(false);
    },
  );
});
