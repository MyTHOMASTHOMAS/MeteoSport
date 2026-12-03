/**
 * CASE-AUTH-37 — Classement enregistré à l'inscription et modifiable
 * (SPEC-AUTH-07 AC-1, REQ-017).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * inscription via `POST /api/auth/inscription` (SRV-CTL-001 / SRV-SVC-005) ;
 * modification via `PUT /api/moi/classement` (SRV-CTL-002 / SRV-SVC-011) ;
 * lecture en base `classement_sport` (SRV-LIB-010) et relecture
 * `GET /api/moi/profil` uniquement (pas de repli export).
 * Hors portée : classement absent (08), même rang (38), autre appareil (13),
 * retrait consentement (30), comparateur (COMP-03), confirmation UI (72).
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

/** Données CASE-AUTH-37. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);

/** Classement de Julien à l'inscription : 1. trail, 2. pêche. */
const CLASSEMENT_JULIEN_INSCRIPTION = Object.freeze([
  "trail",
  "peche",
] as const);
/** Classement de Sarah à l'inscription : 1. pêche, 2. trail. */
const CLASSEMENT_SARAH_INSCRIPTION = Object.freeze([
  "peche",
  "trail",
] as const);
/** Nouveau classement de Julien : 1. pêche, 2. trail. */
const CLASSEMENT_JULIEN_NOUVEAU = Object.freeze(["peche", "trail"] as const);
/** Nouveau classement de Sarah : 1. trail, 2. pêche. */
const CLASSEMENT_SARAH_NOUVEAU = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ReponseJson = { statut: number; corps: unknown };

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

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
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
  if (valeur === null || valeur === undefined) {
    return undefined;
  }
  let brut: unknown = valeur;
  if (typeof valeur === "string") {
    try {
      brut = JSON.parse(valeur) as unknown;
    } catch {
      return undefined;
    }
  }
  if (!Array.isArray(brut)) {
    return undefined;
  }
  return brut.map((element) => {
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

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

/**
 * Classement enregistré en base (SRV-LIB-010), sans écriture depuis le test.
 */
async function lireClassementEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<string[] | undefined> {
  const resultat = await accesBdd.query(
    `SELECT cs.code_sport
     FROM classement_sport cs
     JOIN compte c ON c.id = cs.compte_id
     WHERE lower(c.email) = lower($1)
     ORDER BY cs.rang ASC`,
    [identifiant],
  );
  if (resultat.rows.length === 0) {
    return undefined;
  }
  return normaliserClassement(
    resultat.rows.map((ligne) => ligne.code_sport),
  );
}

/**
 * Classement lu via le profil (GET /api/moi/profil — SRV-CTL-002 / revue CASE :
 * relecture du profil, sans repli export hors périmètre de ce cas).
 */
async function lireClassementProfil(client: ClientTest): Promise<string[] | undefined> {
  const profilApi = await getJson(client, CHEMIN_PROFIL);
  expect(profilApi.statut).toBe(200);
  return normaliserClassement(lireClassementDepuisCorps(profilApi.corps));
}

async function inscrire(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
  classement: readonly string[],
): Promise<ReponseJson> {
  return postJson(client, CHEMIN_INSCRIPTION, {
    identifiant: compte.identifiant,
    motDePasse: compte.motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: classement,
  });
}

describe("CASE-AUTH-37 — classement enregistré et modifiable", () => {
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

  it("test_CASE_AUTH_37_classement_enregistre_et_modifiable", async () => {
    // Étant donné — aucun compte enregistré
    expect(await compterComptes(accesBdd)).toBe(0);

    // Quand — Julien s'inscrit avec 1. trail, 2. pêche
    const clientJulien = creerClientTest(adresse);
    const inscriptionJulien = await inscrire(
      clientJulien,
      JULIEN,
      CLASSEMENT_JULIEN_INSCRIPTION,
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    // Et — Sarah s'inscrit avec 1. pêche, 2. trail
    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await inscrire(
      clientSarah,
      SARAH,
      CLASSEMENT_SARAH_INSCRIPTION,
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Alors — le classement enregistré de chacun est celui choisi à l'inscription
    // (vérification en base avant toute modification)
    const classementJulienApresInscription = await lireClassementEnBase(
      accesBdd,
      JULIEN.identifiant,
    );
    const classementSarahApresInscription = await lireClassementEnBase(
      accesBdd,
      SARAH.identifiant,
    );
    expect(classementJulienApresInscription).toEqual([
      ...CLASSEMENT_JULIEN_INSCRIPTION,
    ]);
    expect(classementSarahApresInscription).toEqual([
      ...CLASSEMENT_SARAH_INSCRIPTION,
    ]);
    // Deux ordres différents (résultat attendu)
    expect(classementJulienApresInscription).not.toEqual(
      classementSarahApresInscription,
    );

    let modificationsAcceptees = 0;

    // Quand — Julien choisit 1. pêche, 2. trail depuis son profil
    // (fonction profil, sans écriture directe en base)
    const majJulien = await putJson(clientJulien, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_JULIEN_NOUVEAU,
    });
    // Alors — la modification est acceptée
    expect(majJulien.statut).toBeGreaterThanOrEqual(200);
    expect(majJulien.statut).toBeLessThan(300);
    modificationsAcceptees += 1;

    // Et — classement enregistré (base) et profil : 1. pêche, 2. trail ;
    //      les deux classements en base après la modification
    expect(
      await lireClassementEnBase(accesBdd, JULIEN.identifiant),
    ).toEqual([...CLASSEMENT_JULIEN_NOUVEAU]);
    expect(await lireClassementProfil(clientJulien)).toEqual([
      ...CLASSEMENT_JULIEN_NOUVEAU,
    ]);
    expect(
      await lireClassementEnBase(accesBdd, SARAH.identifiant),
    ).toEqual([...CLASSEMENT_SARAH_INSCRIPTION]);

    // Quand — Sarah choisit 1. trail, 2. pêche depuis son profil
    const majSarah = await putJson(clientSarah, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_SARAH_NOUVEAU,
    });
    // Alors — la modification est acceptée
    expect(majSarah.statut).toBeGreaterThanOrEqual(200);
    expect(majSarah.statut).toBeLessThan(300);
    modificationsAcceptees += 1;

    // Et — classement enregistré et profil de Sarah : 1. trail, 2. pêche
    expect(
      await lireClassementEnBase(accesBdd, SARAH.identifiant),
    ).toEqual([...CLASSEMENT_SARAH_NOUVEAU]);
    expect(await lireClassementProfil(clientSarah)).toEqual([
      ...CLASSEMENT_SARAH_NOUVEAU,
    ]);

    // Et — le classement de Julien reste 1. pêche, 2. trail
    expect(
      await lireClassementEnBase(accesBdd, JULIEN.identifiant),
    ).toEqual([...CLASSEMENT_JULIEN_NOUVEAU]);
    expect(await lireClassementProfil(clientJulien)).toEqual([
      ...CLASSEMENT_JULIEN_NOUVEAU,
    ]);

    // Résultat attendu calculé à la main
    expect(modificationsAcceptees).toBe(2);
    expect(await compterComptes(accesBdd)).toBe(2);
  });
});
