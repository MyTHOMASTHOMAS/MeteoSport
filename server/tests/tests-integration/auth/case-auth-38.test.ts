/**
 * CASE-AUTH-38 — Deux sports au même rang : classement refusé
 * (SPEC-AUTH-07 AC-2, REQ-017, cas limite 1).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * inscription `POST /api/auth/inscription` (SRV-CTL-001 / SRV-SVC-005) ;
 * profil `PUT /api/moi/classement` (SRV-CTL-002 / SRV-SVC-011) ;
 * lecture `classement_sport` (SRV-LIB-010).
 * Format d'envoi : liste ordonnée (convention des autres CASE AUTH) —
 * « 1. trail, 1. pêche » → `["trail","trail"]` ; « 2. trail, 2. pêche » →
 * `["peche","peche"]` (Données CASE). Formulation exacte hors périmètre.
 * Hors portée : classement absent (08), classement valide (37), autres rangs
 * / sports, format d'envoi.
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

const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);

/** Classement valide de Sarah : 1. pêche, 2. trail. */
const CLASSEMENT_SARAH = Object.freeze(["peche", "trail"] as const);

/**
 * Exemples Gherkin — liste ordonnée (Données CASE) :
 * rangs 1 → trail, trail ; rangs 2 → pêche, pêche.
 * Chaque liste contient deux fois le même sport (même rang).
 */
const EXEMPLES_MEME_RANG = Object.freeze([
  Object.freeze({
    libelle: "rangs_1_trail_peche",
    classementSports: Object.freeze(["trail", "trail"] as const),
  }),
  Object.freeze({
    libelle: "rangs_2_trail_peche",
    classementSports: Object.freeze(["peche", "peche"] as const),
  }),
]);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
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
  if (corps !== null && typeof corps === "object" && "message" in corps) {
    const message = (corps as { message: unknown }).message;
    return typeof message === "string" ? message : "";
  }
  return "";
}

/** Message de refus lié au classement / rangs (formulation hors périmètre). */
function messageConcerneRangsDifferents(message: string): boolean {
  const m = message.toLocaleLowerCase("fr-FR");
  const parleClassementOuRang =
    m.includes("rang") ||
    m.includes("classement") ||
    m.includes("classer") ||
    m.includes("sport");
  const parleDifference =
    m.includes("différ") ||
    m.includes("differ") ||
    m.includes("unique") ||
    m.includes("distinct") ||
    m.includes("même") ||
    m.includes("meme") ||
    m.includes("identiq") ||
    m.includes("égal") ||
    m.includes("egal");
  return parleClassementOuRang && parleDifference;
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

async function compteExiste(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<boolean> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return (typeof total === "number" ? total : Number(total)) === 1;
}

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

describe("CASE-AUTH-38 — même rang pour deux sports refusé", () => {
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

  it("test_CASE_AUTH_38_meme_rang_pour_deux_sports_refuse", async () => {
    // Étant donné — aucun compte Julien ; Sarah avec 1. pêche, 2. trail
    expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(false);

    const clientSarah = creerClientTest(adresse);
    const inscriptionSarah = await postJson(clientSarah, CHEMIN_INSCRIPTION, {
      identifiant: SARAH.identifiant,
      motDePasse: SARAH.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT_SARAH,
    });
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);
    expect(await lireClassementEnBase(accesBdd, SARAH.identifiant)).toEqual([
      ...CLASSEMENT_SARAH,
    ]);

    let demandesRefusees = 0;

    for (const exemple of EXEMPLES_MEME_RANG) {
      const classement = exemple.classementSports;
      // Précondition format liste ordonnée : deux fois le même sport
      expect(classement).toHaveLength(2);
      expect(classement[0]).toBe(classement[1]);

      // Quand — Julien envoie une inscription valide, sauf son classement
      const clientJulien = creerClientTest(adresse);
      const inscriptionJulien = await postJson(
        clientJulien,
        CHEMIN_INSCRIPTION,
        {
          identifiant: JULIEN.identifiant,
          motDePasse: JULIEN.motDePasse,
          attestationAge: true,
          acceptationCgu: true,
          consentement: true,
          classementSports: classement,
        },
      );

      // Alors — inscription refusée ; message sur rangs différents
      expect(
        inscriptionJulien.statut,
        `inscription refusée (${exemple.libelle})`,
      ).toBe(400);
      expect(inscriptionJulien.corps).toEqual({ message: expect.any(String) });
      expect(
        messageConcerneRangsDifferents(lireMessage(inscriptionJulien.corps)),
        `message inscription concerne les rangs (${exemple.libelle})`,
      ).toBe(true);
      demandesRefusees += 1;

      // Et — aucun compte créé pour Julien
      expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(false);

      // Quand — Sarah envoie le même classement non valide depuis son profil
      const majSarah = await putJson(clientSarah, CHEMIN_CLASSEMENT, {
        classementSports: classement,
      });

      // Alors — modification refusée ; message sur rangs différents
      expect(
        majSarah.statut,
        `modification refusée (${exemple.libelle})`,
      ).toBe(400);
      expect(majSarah.corps).toEqual({ message: expect.any(String) });
      expect(
        messageConcerneRangsDifferents(lireMessage(majSarah.corps)),
        `message profil concerne les rangs (${exemple.libelle})`,
      ).toBe(true);
      demandesRefusees += 1;

      // Et — classement de Sarah inchangé : 1. pêche, 2. trail
      expect(
        await lireClassementEnBase(accesBdd, SARAH.identifiant),
      ).toEqual([...CLASSEMENT_SARAH]);
      // Et — toujours aucun compte Julien
      expect(await compteExiste(accesBdd, JULIEN.identifiant)).toBe(false);
    }

    // Résultat attendu : 4 refus (2 classements × 2 parcours)
    expect(demandesRefusees).toBe(4);
  });
});
