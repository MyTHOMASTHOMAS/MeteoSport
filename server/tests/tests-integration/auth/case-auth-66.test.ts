/**
 * CASE-AUTH-66 — Valeurs non numériques et décimales
 * (SPEC-AUTH-06 cas limites 2 et 3, REQ-016 ; âge entier = hypothèse équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * essais unitaires via `PUT /api/moi/profil` (SRV-CTL-002 / SRV-SVC-011) ;
 * décimales envoyées comme nombres (SHD-SCH-003).
 * Hors portée : hors plage (34), virgule/point UI (80), formulation exacte.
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

/** Données CASE-AUTH-66. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const PROFIL_DEPART = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

const CHAMPS = Object.freeze(["age", "poids", "taille", "vma"] as const);
type ChampForme = (typeof CHAMPS)[number];

/** 4 non numériques + 4 décimales (Gherkin) — littérales du CASE. */
const ESSAIS = Object.freeze([
  Object.freeze({
    champ: "age" as const,
    valeur: "abc",
    attendu: "refusee" as const,
  }),
  Object.freeze({
    champ: "poids" as const,
    valeur: "abc",
    attendu: "refusee" as const,
  }),
  Object.freeze({
    champ: "taille" as const,
    valeur: "abc",
    attendu: "refusee" as const,
  }),
  Object.freeze({
    champ: "vma" as const,
    valeur: "abc",
    attendu: "refusee" as const,
  }),
  Object.freeze({
    champ: "age" as const,
    valeur: 35.5,
    attendu: "refusee" as const,
    messageEntier: true,
  }),
  Object.freeze({
    champ: "poids" as const,
    valeur: 70.5,
    attendu: "acceptee" as const,
  }),
  Object.freeze({
    champ: "taille" as const,
    valeur: 175.5,
    attendu: "acceptee" as const,
  }),
  Object.freeze({
    champ: "vma" as const,
    valeur: 13.5,
    attendu: "acceptee" as const,
  }),
] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseJson = { statut: number; corps: unknown };

type ProfilStocke = Record<ChampForme, unknown>;

async function parseJson(reponse: Response): Promise<ReponseJson> {
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseJson> {
  return parseJson(
    await client.fetch(chemin, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<ReponseJson> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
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

function nombre(valeur: unknown): number | undefined {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    return valeur;
  }
  if (typeof valeur === "string" && valeur.trim().length > 0) {
    const parse = Number(valeur.replace(",", "."));
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
}

async function lireProfilEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<ProfilStocke> {
  const resultat = await accesBdd.query(
    `SELECT p.age, p.poids, p.taille, p.vma
     FROM profil_forme p
     JOIN compte c ON c.id = p.compte_id
     WHERE lower(c.email) = lower($1)`,
    [identifiant],
  );
  const ligne = resultat.rows[0];
  return {
    age: ligne?.age ?? null,
    poids: ligne?.poids ?? null,
    taille: ligne?.taille ?? null,
    vma: ligne?.vma ?? null,
  };
}

function assertProfilDepart(stocke: ProfilStocke, libelle: string): void {
  for (const champ of CHAMPS) {
    expect(
      nombre(stocke[champ]),
      `${libelle} — « ${champ} » inchangé (= ${PROFIL_DEPART[champ]})`,
    ).toBe(PROFIL_DEPART[champ]);
  }
}

/**
 * Message refus âge décimal : demande un nombre entier d'années
 * (formulation exacte hors portée).
 */
function assertMessageAgeEntier(corps: unknown): void {
  const message = lireMessage(corps).toLocaleLowerCase("fr-FR");
  expect(message.length, "message de refus âge décimal non vide").toBeGreaterThan(
    0,
  );
  expect(message).toMatch(/entier/);
  expect(message).toMatch(/an/);
}

describe("CASE-AUTH-66 — format des valeurs du profil", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let client: ClientTest;

  async function retablirProfilDepart(): Promise<void> {
    const reponse = await putJson(client, CHEMIN_PROFIL, { ...PROFIL_DEPART });
    expect(reponse.statut).toBeGreaterThanOrEqual(200);
    expect(reponse.statut).toBeLessThan(300);
    assertProfilDepart(
      await lireProfilEnBase(accesBdd, IDENTIFIANT),
      "profil de départ rétabli",
    );
  }

  beforeAll(async () => {
    const horloge: Horloge = {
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
    client = creerClientTest(adresse);

    const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);
  });

  it("test_CASE_AUTH_66_format_des_valeurs_du_profil", async () => {
    await retablirProfilDepart();

    let refus = 0;
    let acceptations = 0;

    for (const essai of ESSAIS) {
      await retablirProfilDepart();

      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [essai.champ]: essai.valeur,
      });

      if (essai.attendu === "refusee") {
        expect(
          reponse.statut,
          `refus attendu pour ${essai.champ}=${JSON.stringify(essai.valeur)}`,
        ).toBeGreaterThanOrEqual(400);
        expect(reponse.statut).toBeLessThan(500);

        const message = lireMessage(reponse.corps);
        expect(
          message.length,
          `message de refus pour ${essai.champ}=${JSON.stringify(essai.valeur)}`,
        ).toBeGreaterThan(0);

        if ("messageEntier" in essai && essai.messageEntier) {
          assertMessageAgeEntier(reponse.corps);
        }

        assertProfilDepart(
          await lireProfilEnBase(accesBdd, IDENTIFIANT),
          `après refus ${essai.champ}=${JSON.stringify(essai.valeur)}`,
        );
        refus += 1;
      } else {
        expect(
          reponse.statut,
          `acceptation attendue pour ${essai.champ}=${essai.valeur}`,
        ).toBeGreaterThanOrEqual(200);
        expect(reponse.statut).toBeLessThan(300);

        const stocke = await lireProfilEnBase(accesBdd, IDENTIFIANT);
        expect(
          nombre(stocke[essai.champ]),
          `« ${essai.champ} » enregistré sans arrondi (= ${essai.valeur})`,
        ).toBe(essai.valeur);

        for (const autre of CHAMPS) {
          if (autre === essai.champ) {
            continue;
          }
          expect(
            nombre(stocke[autre]),
            `après acceptation ${essai.champ}, « ${autre} » reste au départ`,
          ).toBe(PROFIL_DEPART[autre]);
        }
        acceptations += 1;
      }
    }

    // 8 essais : 5 refusées + 3 acceptées
    expect(ESSAIS).toHaveLength(8);
    expect(refus).toBe(5);
    expect(acceptations).toBe(3);
  });
});
