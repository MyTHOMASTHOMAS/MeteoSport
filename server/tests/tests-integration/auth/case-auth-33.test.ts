/**
 * CASE-AUTH-33 — Chaque donnée du profil : saisie, modification et effacement
 * (SPEC-AUTH-06 AC-1, REQ-016, R-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * 12 actions une par une via `PUT /api/moi/profil` (SRV-CTL-002 / SRV-SVC-011) ;
 * vérification des quatre colonnes en base après chaque action.
 * Hors portée : bornes (34), non numérique (66), défauts (35), consentement (65).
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

/** Données CASE-AUTH-33. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Ordre des données pour chaque type d'action : âge, poids, taille, VMA. */
const CHAMPS = Object.freeze(["age", "poids", "taille", "vma"] as const);
type ChampForme = (typeof CHAMPS)[number];

const VALEURS_SAISIE = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

const VALEURS_MODIFICATION = Object.freeze({
  age: 36,
  poids: 71,
  taille: 176,
  vma: 15,
} as const);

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

type EtatAttendu = Record<ChampForme, number | null>;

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

function valeurAbsenteOuNulle(valeur: unknown): boolean {
  return valeur === null || valeur === undefined;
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

function compterDonneesEnregistrees(etat: EtatAttendu): number {
  return CHAMPS.filter((champ) => etat[champ] !== null).length;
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

function assertProfilCorrespond(
  stocke: ProfilStocke,
  attendu: EtatAttendu,
  libelleAction: string,
): void {
  for (const champ of CHAMPS) {
    const valeurAttendue = attendu[champ];
    if (valeurAttendue === null) {
      expect(
        valeurAbsenteOuNulle(stocke[champ]),
        `${libelleAction} — « ${champ} » doit être absent (pas 0 ni défaut stocké)`,
      ).toBe(true);
    } else {
      expect(
        nombre(stocke[champ]),
        `${libelleAction} — « ${champ} » doit valoir ${valeurAttendue}`,
      ).toBe(valeurAttendue);
    }
  }
}

describe("CASE-AUTH-33 — saisie, modification et effacement du profil", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;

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
  });

  it("test_CASE_AUTH_33_quatre_donnees_saisies_modifiees_effacees", async () => {
    // Étant donné — julien@exemple.re, consentement en cours, aucune donnée de forme
    const client = creerClientTest(adresse);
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

    const etat: EtatAttendu = {
      age: null,
      poids: null,
      taille: null,
      vma: null,
    };
    assertProfilCorrespond(
      await lireProfilEnBase(accesBdd, IDENTIFIANT),
      etat,
      "état initial",
    );
    expect(compterDonneesEnregistrees(etat)).toBe(0);

    let actionsAcceptees = 0;

    // Quand — saisir une par une (âge, poids, taille, VMA) : 35, 70, 175, 14
    for (const champ of CHAMPS) {
      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [champ]: VALEURS_SAISIE[champ],
      });
      expect(
        reponse.statut,
        `saisie « ${champ} » doit être acceptée`,
      ).toBeGreaterThanOrEqual(200);
      expect(reponse.statut).toBeLessThan(300);
      actionsAcceptees += 1;

      etat[champ] = VALEURS_SAISIE[champ];
      const stocke = await lireProfilEnBase(accesBdd, IDENTIFIANT);
      assertProfilCorrespond(stocke, etat, `après saisie « ${champ} »`);
      expect(compterDonneesEnregistrees(etat)).toBe(
        CHAMPS.indexOf(champ) + 1,
      );
    }
    expect(compterDonneesEnregistrees(etat)).toBe(4);

    // Quand — modifier une par une : 36, 71, 176, 15
    for (const champ of CHAMPS) {
      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [champ]: VALEURS_MODIFICATION[champ],
      });
      expect(
        reponse.statut,
        `modification « ${champ} » doit être acceptée`,
      ).toBeGreaterThanOrEqual(200);
      expect(reponse.statut).toBeLessThan(300);
      actionsAcceptees += 1;

      etat[champ] = VALEURS_MODIFICATION[champ];
      const stocke = await lireProfilEnBase(accesBdd, IDENTIFIANT);
      assertProfilCorrespond(stocke, etat, `après modification « ${champ} »`);
      expect(compterDonneesEnregistrees(etat)).toBe(4);
    }

    // Quand — effacer une par une (vide) : âge, poids, taille, VMA
    for (const champ of CHAMPS) {
      const reponse = await putJson(client, CHEMIN_PROFIL, {
        [champ]: null,
      });
      expect(
        reponse.statut,
        `effacement « ${champ} » doit être accepté`,
      ).toBeGreaterThanOrEqual(200);
      expect(reponse.statut).toBeLessThan(300);
      actionsAcceptees += 1;

      etat[champ] = null;
      const stocke = await lireProfilEnBase(accesBdd, IDENTIFIANT);
      assertProfilCorrespond(stocke, etat, `après effacement « ${champ} »`);
      expect(compterDonneesEnregistrees(etat)).toBe(
        3 - CHAMPS.indexOf(champ),
      );
    }
    expect(compterDonneesEnregistrees(etat)).toBe(0);

    // Alors — 12 actions acceptées (4 données × 3 types)
    expect(actionsAcceptees).toBe(12);
  });
});
