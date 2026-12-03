/**
 * CASE-AUTH-08 — Sports favoris non classés : aucun compte créé
 * (SPEC-AUTH-01 AC-8, REQ-017, cas limite 4).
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

const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";

/**
 * Base valide sur tous les autres points.
 * Seul le classement varie (exemples Gherkin).
 */
const BASE_INSCRIPTION_VALIDE = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
});

/** Exemples CASE : absent, trail seul, pêche seule. */
const EXEMPLES_CLASSEMENT = Object.freeze([
  Object.freeze({
    libelle: "absent",
    corps: Object.freeze({ ...BASE_INSCRIPTION_VALIDE }),
  }),
  Object.freeze({
    libelle: "trail_seul",
    corps: Object.freeze({
      ...BASE_INSCRIPTION_VALIDE,
      classementSports: Object.freeze(["trail"]),
    }),
  }),
  Object.freeze({
    libelle: "peche_seule",
    corps: Object.freeze({
      ...BASE_INSCRIPTION_VALIDE,
      classementSports: Object.freeze(["peche"]),
    }),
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

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM comptes`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

describe("CASE-AUTH-08 — classement incomplet, aucun compte", () => {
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

  it.each(EXEMPLES_CLASSEMENT)(
    "test_CASE_AUTH_08_classement_incomplet_aucun_compte_$libelle",
    async ({ corps }) => {
      // Étant donné — aucun compte ; seul le classement n'est pas valide
      expect(await compterComptes(accesBdd)).toBe(0);
      expect((corps as { attestationAge: boolean }).attestationAge).toBe(true);
      expect((corps as { acceptationCgu: boolean }).acceptationCgu).toBe(true);
      expect((corps as { consentement: boolean }).consentement).toBe(true);

      const classement = (corps as { classementSports?: unknown })
        .classementSports;
      if (classement === undefined) {
        expect(Object.hasOwn(corps, "classementSports")).toBe(false);
      } else {
        expect(Array.isArray(classement)).toBe(true);
        expect((classement as unknown[]).length).toBe(1);
      }

      const client = creerClientTest(adresse);

      // Quand — envoi avec classement absent / incomplet
      const inscription = await postJson(client, CHEMIN_INSCRIPTION, corps);

      // Alors — inscription refusée
      expect(inscription.statut).toBe(400);
      expect(inscription.corps).toEqual({ message: expect.any(String) });

      // Et — motif invite à classer les deux sports (formulation exacte hors périmètre)
      const message = lireMessage(inscription.corps).toLocaleLowerCase("fr-FR");
      expect(
        message.includes("classement") ||
          message.includes("classer") ||
          (message.includes("sport") &&
            (message.includes("deux") || message.includes("2"))),
      ).toBe(true);

      // Et — aucun compte ; visiteur non connecté
      expect(await compterComptes(accesBdd)).toBe(0);
      const session = await getJson(client, CHEMIN_SESSION);
      expect(session.statut).toBe(200);
      expect(estConnecte(session.corps)).toBe(false);
    },
  );
});
