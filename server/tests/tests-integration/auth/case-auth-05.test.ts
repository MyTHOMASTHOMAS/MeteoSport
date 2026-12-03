/**
 * CASE-AUTH-05 — Consentement refusé : compte créé sans donnée de forme
 * (SPEC-AUTH-01 AC-5, REQ-018, R-13).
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
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

/**
 * Inscription valide avec refus explicite du consentement (`false`),
 * et non un champ absent (revue du CASE).
 */
const CORPS_INSCRIPTION_CONSENTEMENT_REFUSE = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MOT_DE_PASSE,
  attestationAge: true,
  acceptationCgu: true,
  consentement: false,
  classementSports: CLASSEMENT_SPORTS,
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

/** Quatre données de forme (Données / résultat attendu). */
const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

function valeurAbsenteOuNulle(valeur: unknown): boolean {
  return valeur === null || valeur === undefined;
}

function lireConsentementDepuisEnregistrement(
  profilBase: Record<string, unknown> | undefined,
  consentementBase: unknown,
): unknown {
  if (profilBase !== undefined) {
    const depuisProfil =
      profilBase.consentement_accorde ?? profilBase.consentement;
    if (depuisProfil !== undefined) {
      return depuisProfil;
    }
  }
  return consentementBase;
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

async function lireProfilEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<Record<string, unknown> | undefined> {
  const resultat = await accesBdd.query(
    `SELECT p.age, p.poids, p.taille, p.vma,
            p.consentement_accorde AS consentement_accorde,
            p.consentement AS consentement
     FROM profils p
     JOIN comptes c ON c.id = p.compte_id
     WHERE c.identifiant = $1`,
    [identifiant],
  );
  return resultat.rows[0];
}

async function lireConsentementEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<unknown> {
  const resultat = await accesBdd.query(
    `SELECT consenti, accorde, valeur
     FROM consentements
     WHERE compte_id = (SELECT id FROM comptes WHERE identifiant = $1)
     ORDER BY cree_le DESC NULLS LAST
     LIMIT 1`,
    [identifiant],
  );
  if (resultat.rows.length === 0) {
    return undefined;
  }
  const ligne = resultat.rows[0];
  return ligne.consenti ?? ligne.accorde ?? ligne.valeur;
}

describe("CASE-AUTH-05 — consentement refusé, compte sans donnée de forme", () => {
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

  it("test_CASE_AUTH_05_consentement_refuse_compte_sans_donnee_de_forme", async () => {
    // Étant donné — aucun compte ; refus explicite (pas d'absence de champ)
    expect(await compterComptes(accesBdd)).toBe(0);
    expect(
      Object.hasOwn(CORPS_INSCRIPTION_CONSENTEMENT_REFUSE, "consentement"),
    ).toBe(true);
    expect(CORPS_INSCRIPTION_CONSENTEMENT_REFUSE.consentement).toBe(false);

    const client = creerClientTest(adresse);

    // Quand — inscription valide avec consentement refusé
    const inscription = await postJson(
      client,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION_CONSENTEMENT_REFUSE,
    );

    // Alors — compte créé (connexion immédiate = CASE-AUTH-01, hors périmètre)
    expect(inscription.statut).toBe(200);
    expect(await compterComptes(accesBdd)).toBe(1);

    // Et — consentement non accordé (données enregistrées)
    const profilBase = await lireProfilEnBase(accesBdd, IDENTIFIANT);
    const consentementBase = await lireConsentementEnBase(
      accesBdd,
      IDENTIFIANT,
    );
    const consentementEnregistre = lireConsentementDepuisEnregistrement(
      profilBase,
      consentementBase,
    );
    expect(consentementEnregistre).not.toBe(true);
    expect(
      consentementEnregistre === false ||
        consentementEnregistre === null ||
        consentementEnregistre === undefined,
    ).toBe(true);

    const consentementApi = await getJson(client, CHEMIN_CONSENTEMENT);
    if (consentementApi.statut === 200 && consentementApi.corps !== null) {
      const corps = consentementApi.corps as Record<string, unknown>;
      const accorde =
        corps.accorde ?? corps.consentement ?? corps.consentementAccorde;
      expect(accorde).not.toBe(true);
    }

    // Et — les quatre données de forme une par une (absentes / nulles)
    for (const champ of CHAMPS_FORME) {
      expect(
        valeurAbsenteOuNulle(profilBase?.[champ]),
        `donnée de forme « ${champ} » ne doit pas être enregistrée`,
      ).toBe(true);
    }

    const profilApi = await getJson(client, CHEMIN_PROFIL);
    if (profilApi.statut === 200 && profilApi.corps !== null) {
      const corps =
        profilApi.corps !== null && typeof profilApi.corps === "object"
          ? (profilApi.corps as Record<string, unknown>)
          : {};
      const profil =
        corps.profil !== null && typeof corps.profil === "object"
          ? (corps.profil as Record<string, unknown>)
          : corps;
      for (const champ of CHAMPS_FORME) {
        expect(
          valeurAbsenteOuNulle(profil[champ]),
          `API profil : « ${champ} » ne doit pas être renseigné`,
        ).toBe(true);
      }
    }
  });
});
