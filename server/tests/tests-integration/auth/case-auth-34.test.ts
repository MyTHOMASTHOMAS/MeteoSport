/**
 * CASE-AUTH-34 — Valeurs hors plage refusées, bornes acceptées
 * (SPEC-AUTH-06 AC-2, REQ-016).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * essais unitaires via `PUT /api/moi/profil` (SRV-CTL-002 / SRV-SVC-011) ;
 * bornes littérales du CASE (SHD-SCH-003), jamais lues depuis le code.
 * Hors portée : non numérique / décimales dans la plage (66), UI messages,
 * formulation exacte et plages finales (recette).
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

/** Données CASE-AUTH-34. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const PROFIL_DEPART = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

/** Plages acceptées (Données du CASE — proposées, à valider à la recette). */
const PLAGES = Object.freeze({
  age: Object.freeze({ basse: 15, haute: 100 }),
  poids: Object.freeze({ basse: 30, haute: 250 }),
  taille: Object.freeze({ basse: 120, haute: 230 }),
  vma: Object.freeze({ basse: 6, haute: 25 }),
} as const);

const CHAMPS = Object.freeze(["age", "poids", "taille", "vma"] as const);
type ChampForme = (typeof CHAMPS)[number];

/**
 * 13 valeurs à refuser (Gherkin) — littérales, pas dérivées du code.
 * Poids : trop petite 29,9 ; trop grandes 250,1 et 500 ; négative -1.
 */
const VALEURS_REFUSEES = Object.freeze([
  Object.freeze({ champ: "age" as const, valeur: 14, verifierAttestation: true }),
  Object.freeze({ champ: "age" as const, valeur: 101, verifierAttestation: false }),
  Object.freeze({ champ: "age" as const, valeur: -1, verifierAttestation: false }),
  Object.freeze({
    champ: "poids" as const,
    valeur: 29.9,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "poids" as const,
    valeur: 250.1,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "poids" as const,
    valeur: 500,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "poids" as const,
    valeur: -1,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "taille" as const,
    valeur: 119.9,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "taille" as const,
    valeur: 230.1,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "taille" as const,
    valeur: -1,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "vma" as const,
    valeur: 5.9,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "vma" as const,
    valeur: 25.1,
    verifierAttestation: false,
  }),
  Object.freeze({
    champ: "vma" as const,
    valeur: -1,
    verifierAttestation: false,
  }),
] as const);

/** 8 bornes acceptées (Gherkin). */
const BORNES_ACCEPTEES = Object.freeze([
  Object.freeze({ champ: "age" as const, valeur: 15 }),
  Object.freeze({ champ: "age" as const, valeur: 100 }),
  Object.freeze({ champ: "poids" as const, valeur: 30 }),
  Object.freeze({ champ: "poids" as const, valeur: 250 }),
  Object.freeze({ champ: "taille" as const, valeur: 120 }),
  Object.freeze({ champ: "taille" as const, valeur: 230 }),
  Object.freeze({ champ: "vma" as const, valeur: 6 }),
  Object.freeze({ champ: "vma" as const, valeur: 25 }),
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

function normaliserBooleen(valeur: unknown): boolean | undefined {
  if (typeof valeur === "boolean") {
    return valeur;
  }
  if (valeur === "t" || valeur === "true" || valeur === 1 || valeur === "1") {
    return true;
  }
  if (valeur === "f" || valeur === "false" || valeur === 0 || valeur === "0") {
    return false;
  }
  return undefined;
}

/**
 * Le message indique les deux bornes de la donnée (formulation exacte hors portée).
 */
function assertMessageIndiquePlage(corps: unknown, champ: ChampForme): void {
  const message = lireMessage(corps);
  expect(
    message.length,
    `message de refus pour « ${champ} » non vide`,
  ).toBeGreaterThan(0);
  const { basse, haute } = PLAGES[champ];
  expect(
    message,
    `message refus « ${champ} » doit citer la borne basse ${basse}`,
  ).toMatch(new RegExp(String(basse)));
  expect(
    message,
    `message refus « ${champ} » doit citer la borne haute ${haute}`,
  ).toMatch(new RegExp(String(haute)));
}

async function lireProfilEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<ProfilStocke> {
  const resultat = await accesBdd.query(
    `SELECT p.age, p.poids, p.taille, p.vma
     FROM profils p
     JOIN comptes c ON c.id = p.compte_id
     WHERE c.identifiant = $1`,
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

async function lireAttestationAge(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean | undefined> {
  const resultat = await accesBdd.query(
    `SELECT attestation_age, attestation_15_ans
     FROM comptes
     WHERE identifiant = $1`,
    [identifiant],
  );
  const ligne = resultat.rows[0] ?? {};
  return normaliserBooleen(
    ligne.attestation_age ?? ligne.attestation_15_ans,
  );
}

async function compteExiste(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT id FROM comptes WHERE identifiant = $1`,
    [identifiant],
  );
  return resultat.rows.length === 1;
}

function assertProfilDepart(stocke: ProfilStocke, libelle: string): void {
  for (const champ of CHAMPS) {
    expect(
      nombre(stocke[champ]),
      `${libelle} — « ${champ} » inchangé (= ${PROFIL_DEPART[champ]})`,
    ).toBe(PROFIL_DEPART[champ]);
  }
}

describe("CASE-AUTH-34 — hors plage refusées, bornes acceptées", () => {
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
    expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);
  });

  it("test_CASE_AUTH_34_valeurs_hors_plage_refusees_bornes_acceptees", async () => {
    // Étant donné — profil de départ avant les essais
    await retablirProfilDepart();

    let refusAcceptesCommeRefus = 0;
    let bornesAcceptees = 0;

    // Quand — chaque valeur à refuser, une par une ; profil rétabli avant chaque essai
    for (const essai of VALEURS_REFUSEES) {
      await retablirProfilDepart();

      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [essai.champ]: essai.valeur,
      });

      expect(
        reponse.statut,
        `refus attendu pour ${essai.champ}=${essai.valeur}`,
      ).toBeGreaterThanOrEqual(400);
      expect(reponse.statut).toBeLessThan(500);
      refusAcceptesCommeRefus += 1;

      assertMessageIndiquePlage(reponse.corps, essai.champ);

      assertProfilDepart(
        await lireProfilEnBase(accesBdd, IDENTIFIANT),
        `après refus ${essai.champ}=${essai.valeur}`,
      );

      // Et — après l'essai avec 14 ans : compte et attestation inchangés
      if (essai.verifierAttestation) {
        expect(await compteExiste(accesBdd, IDENTIFIANT)).toBe(true);
        expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);
      }
    }

    expect(refusAcceptesCommeRefus).toBe(13);

    // Quand — chacune des bornes, une par une ; profil rétabli avant chaque essai
    for (const borne of BORNES_ACCEPTEES) {
      await retablirProfilDepart();

      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [borne.champ]: borne.valeur,
      });
      expect(
        reponse.statut,
        `borne acceptée ${borne.champ}=${borne.valeur}`,
      ).toBeGreaterThanOrEqual(200);
      expect(reponse.statut).toBeLessThan(300);
      bornesAcceptees += 1;

      const stocke = await lireProfilEnBase(accesBdd, IDENTIFIANT);
      expect(
        nombre(stocke[borne.champ]),
        `« ${borne.champ} » enregistré à la borne ${borne.valeur}`,
      ).toBe(borne.valeur);

      for (const autre of CHAMPS) {
        if (autre === borne.champ) {
          continue;
        }
        expect(
          nombre(stocke[autre]),
          `après borne ${borne.champ}=${borne.valeur}, « ${autre} » reste au départ`,
        ).toBe(PROFIL_DEPART[autre]);
      }
    }

    expect(bornesAcceptees).toBe(8);
  });
});
