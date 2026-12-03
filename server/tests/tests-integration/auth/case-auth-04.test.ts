/**
 * CASE-AUTH-04 — Identifiant déjà utilisé : inscription refusée
 * (SPEC-AUTH-01 AC-4, REQ-015, cas limite 2).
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
const MDP_EXISTANT = "Sentier-2026";
const MDP_SECONDE = "Lagon-2027";
const CLASSEMENT_EXISTANT = Object.freeze(["trail", "peche"] as const);
const CLASSEMENT_SECONDE = Object.freeze(["peche", "trail"] as const);

const CORPS_COMPTE_EXISTANT = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MDP_EXISTANT,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_EXISTANT,
});

/** Seconde inscription valide sauf identifiant déjà utilisé. */
const CORPS_SECONDE_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MDP_SECONDE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT_SECONDE,
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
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

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(contenu, acc);
    }
  }
  return acc;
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

async function compterComptesIdentifiant(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

async function lireClassementEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string[]> {
  const resultat = await accesBdd.query(
    `SELECT code_sport, rang
     FROM classement_sport
     WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))
     ORDER BY rang ASC`,
    [identifiant],
  );
  return resultat.rows.map((ligne) => String(ligne.code_sport));
}

describe("CASE-AUTH-04 — identifiant déjà utilisé, inscription refusée", () => {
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

  it("test_CASE_AUTH_04_identifiant_deja_utilise_inscription_refusee", async () => {
    // Étant donné — compte existant
    const clientExistant = creerClientTest(adresse);
    const creation = await postJson(
      clientExistant,
      CHEMIN_INSCRIPTION,
      CORPS_COMPTE_EXISTANT,
    );
    expect(creation.statut).toBe(200);
    expect(await compterComptesIdentifiant(accesBdd, IDENTIFIANT)).toBe(1);

    // Quand — visiteur (autre appareil) tente la même identité avec MDP/classement différents
    const clientVisiteur = creerClientTest(adresse);
    const sessionAvant = await getJson(clientVisiteur, CHEMIN_SESSION);
    expect(sessionAvant.statut).toBe(200);
    expect(estConnecte(sessionAvant.corps)).toBe(false);

    const seconde = await postJson(
      clientVisiteur,
      CHEMIN_INSCRIPTION,
      CORPS_SECONDE_INSCRIPTION,
    );

    // Alors — refus 409 (identifiant déjà utilisé, SRV-CTL-001)
    expect(seconde.statut).toBe(409);
    expect(seconde.corps).toEqual({ message: expect.any(String) });

    // Motif : seulement indisponibilité de l'identifiant (aucune autre donnée du compte)
    const message = lireMessage(seconde.corps).toLocaleLowerCase("fr-FR");
    expect(
      message.includes("indisponible") ||
        message.includes("déjà") ||
        message.includes("deja") ||
        message.includes("utilisé") ||
        message.includes("utilise"),
    ).toBe(true);
    const texteRefus = collecterChaines(seconde.corps)
      .join("\n")
      .toLocaleLowerCase("fr-FR");
    expect(texteRefus.includes(MDP_EXISTANT.toLocaleLowerCase("fr-FR"))).toBe(
      false,
    );
    expect(texteRefus.includes(MDP_SECONDE.toLocaleLowerCase("fr-FR"))).toBe(
      false,
    );
    expect(texteRefus.includes("trail")).toBe(false);
    expect(texteRefus.includes("peche") || texteRefus.includes("pêche")).toBe(
      false,
    );
    expect(Object.keys(seconde.corps as object)).toEqual(["message"]);

    // Toujours un seul compte
    expect(await compterComptesIdentifiant(accesBdd, IDENTIFIANT)).toBe(1);

    // Revue : état de session du visiteur avant tout essai de connexion
    const sessionApres = await getJson(clientVisiteur, CHEMIN_SESSION);
    expect(sessionApres.statut).toBe(200);
    expect(estConnecte(sessionApres.corps)).toBe(false);

    // Compte existant : mot de passe et classement inchangés
    const clientVerif = creerClientTest(adresse);
    const connexionOk = await postJson(clientVerif, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_EXISTANT,
    });
    expect(connexionOk.statut).toBe(200);

    const connexionNouveauMdp = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_SECONDE,
      },
    );
    expect(connexionNouveauMdp.statut).not.toBe(200);

    // Classement inchangé (Données / Résultat attendu — lecture en base db-test ;
    // la signature n'expose que PUT /api/moi/classement, pas de GET)
    const classementBase = await lireClassementEnBase(accesBdd, IDENTIFIANT);
    expect(classementBase).toEqual([...CLASSEMENT_EXISTANT]);
  });
});
