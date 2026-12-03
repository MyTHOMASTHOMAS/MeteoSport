/**
 * CASE-AUTH-13 — Profil et classement retrouvés sur un autre appareil
 * (SPEC-AUTH-02 AC-5, REQ-015).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : deux clients = deux appareils ;
 * B connecté seulement après les modifications faites depuis A ;
 * rechargement sur A sans reconnexion.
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
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";

const PROFIL_DEPART = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
});
const CLASSEMENT_DEPART = Object.freeze(["trail", "peche"] as const);

const PROFIL_DEPUIS_A = Object.freeze({
  age: 36,
  poids: 71,
  taille: 176,
  vma: 15,
});
const CLASSEMENT_DEPUIS_A = Object.freeze(["peche", "trail"] as const);

const VMA_DEPUIS_B = 16;
const CLASSEMENT_DEPUIS_B = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ProfilLu = {
  age: unknown;
  poids: unknown;
  taille: unknown;
  vma: unknown;
  classement: unknown;
};

async function parseJson(
  reponse: Response,
): Promise<{ statut: number; corps: unknown }> {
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

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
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
): Promise<{ statut: number; corps: unknown }> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

function objetProfil(corps: unknown): Record<string, unknown> {
  if (corps === null || typeof corps !== "object") {
    return {};
  }
  const enregistre = corps as Record<string, unknown>;
  if (enregistre.profil !== null && typeof enregistre.profil === "object") {
    return enregistre.profil as Record<string, unknown>;
  }
  return enregistre;
}

function lireClassementDepuisCorps(corps: unknown): unknown {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const profil = objetProfil(corps);
  return (
    enregistre.classementSports ??
    enregistre.classement ??
    profil.classementSports ??
    profil.classement ??
    undefined
  );
}

function normaliserClassement(valeur: unknown): string[] | undefined {
  if (!Array.isArray(valeur)) {
    return undefined;
  }
  return valeur.map((element) => {
    if (typeof element === "string") {
      return element === "pêche" ? "peche" : element;
    }
    if (element !== null && typeof element === "object") {
      const enregistre = element as Record<string, unknown>;
      const code = enregistre.code ?? enregistre.sport ?? enregistre.id;
      if (typeof code === "string") {
        return code === "pêche" ? "peche" : code;
      }
    }
    return String(element);
  });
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

/**
 * Lecture compte via GET profil (forme) ; classement extrait du même corps
 * ou, à défaut, d'un GET export (pas de GET classement dans les signatures).
 */
async function lireProfilEtClassement(client: ClientTest): Promise<ProfilLu> {
  const profilApi = await getJson(client, CHEMIN_PROFIL);
  expect(profilApi.statut).toBe(200);
  const profil = objetProfil(profilApi.corps);

  let classement = lireClassementDepuisCorps(profilApi.corps);
  if (classement === undefined) {
    const exportApi = await getJson(client, "/api/moi/export");
    if (exportApi.statut === 200) {
      classement = lireClassementDepuisCorps(exportApi.corps);
    }
  }

  return {
    age: profil.age,
    poids: profil.poids,
    taille: profil.taille,
    vma: profil.vma,
    classement,
  };
}

describe("CASE-AUTH-13 — profil et classement retrouvés sur autre appareil", () => {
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

  it("test_CASE_AUTH_13_profil_et_classement_retrouves_sur_autre_appareil", async () => {
    // Étant donné — Julien avec consentement, appareil A connecté
    const clientA = creerClientTest(adresse);
    const inscription = await postJson(clientA, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT_DEPART,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    const initProfil = await putJson(clientA, CHEMIN_PROFIL, PROFIL_DEPART);
    expect(initProfil.statut).toBeGreaterThanOrEqual(200);
    expect(initProfil.statut).toBeLessThan(300);

    const initClassement = await putJson(clientA, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_DEPART,
    });
    expect(initClassement.statut).toBeGreaterThanOrEqual(200);
    expect(initClassement.statut).toBeLessThan(300);

    // Quand — enregistrement depuis A
    const majProfilA = await putJson(clientA, CHEMIN_PROFIL, PROFIL_DEPUIS_A);
    expect(majProfilA.statut).toBeGreaterThanOrEqual(200);
    expect(majProfilA.statut).toBeLessThan(300);

    const majClassementA = await putJson(clientA, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_DEPUIS_A,
    });
    expect(majClassementA.statut).toBeGreaterThanOrEqual(200);
    expect(majClassementA.statut).toBeLessThan(300);

    // Et — connexion sur B seulement après les modifications de A
    const clientB = creerClientTest(adresse);
    const connexionB = await postJson(clientB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
    });
    expect(connexionB.statut).toBe(200);

    // Alors — B retrouve les cinq éléments enregistrés depuis A
    const luB = await lireProfilEtClassement(clientB);
    expect(nombre(luB.age)).toBe(PROFIL_DEPUIS_A.age);
    expect(nombre(luB.poids)).toBe(PROFIL_DEPUIS_A.poids);
    expect(nombre(luB.taille)).toBe(PROFIL_DEPUIS_A.taille);
    expect(nombre(luB.vma)).toBe(PROFIL_DEPUIS_A.vma);
    expect(normaliserClassement(luB.classement)).toEqual([
      ...CLASSEMENT_DEPUIS_A,
    ]);

    // Quand — enregistrement depuis B (VMA + classement seulement)
    const majProfilB = await putJson(clientB, CHEMIN_PROFIL, {
      vma: VMA_DEPUIS_B,
    });
    expect(majProfilB.statut).toBeGreaterThanOrEqual(200);
    expect(majProfilB.statut).toBeLessThan(300);

    const majClassementB = await putJson(clientB, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_DEPUIS_B,
    });
    expect(majClassementB.statut).toBeGreaterThanOrEqual(200);
    expect(majClassementB.statut).toBeLessThan(300);

    // Et — rechargement sur A, resté connecté (pas de reconnexion)
    const luA = await lireProfilEtClassement(clientA);

    // Alors — A retrouve VMA et classement de B
    expect(nombre(luA.vma)).toBe(VMA_DEPUIS_B);
    expect(normaliserClassement(luA.classement)).toEqual([
      ...CLASSEMENT_DEPUIS_B,
    ]);

    // Et — âge, poids, taille inchangés (valeurs de A)
    expect(nombre(luA.age)).toBe(PROFIL_DEPUIS_A.age);
    expect(nombre(luA.poids)).toBe(PROFIL_DEPUIS_A.poids);
    expect(nombre(luA.taille)).toBe(PROFIL_DEPUIS_A.taille);
  });
});
