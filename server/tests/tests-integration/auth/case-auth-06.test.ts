/**
 * CASE-AUTH-06 — Dates, attestation d'âge et choix de consentement enregistrés
 * (SPEC-AUTH-01 AC-6, REQ-015, REQ-018, REQ-020).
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

/**
 * Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4)
 * → 15/01/2027 à 06h00 UTC.
 */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_UTC_ISO = "2027-01-15T06:00:00.000Z";
const DATE_ATTENDUE = "2027-01-15";

const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const EXEMPLES_CONSENTEMENT = Object.freeze([
  Object.freeze({
    libelle: "accorde",
    consentement: true,
  }),
  Object.freeze({
    libelle: "refuse",
    consentement: false,
  }),
]);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PreuvesCompte = {
  dateInscription: unknown;
  dateAcceptationCgu: unknown;
  attestationAge: unknown;
  consentement: unknown;
};

function formaterDateJour(valeur: unknown): string {
  if (valeur instanceof Date) {
    return valeur.toISOString().slice(0, 10);
  }
  if (typeof valeur === "string") {
    const parse = new Date(valeur);
    if (!Number.isNaN(parse.getTime())) {
      return parse.toISOString().slice(0, 10);
    }
    return valeur.slice(0, 10);
  }
  return String(valeur);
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

/**
 * Lit les quatre preuves dans les données enregistrées (pas la réponse HTTP).
 * Colonnes alignées SRV-LIB-009 / SRV-LIB-010.
 */
async function lirePreuvesEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<PreuvesCompte> {
  const resultat = await accesBdd.query(
    `SELECT
       c.inscrit_le AS date_inscription,
       c.date_inscription AS date_inscription_alt,
       c.cgu_acceptees_le AS date_acceptation_cgu,
       c.date_acceptation_cgu AS date_acceptation_cgu_alt,
       c.attestation_age AS attestation_age,
       c.attestation_15_ans AS attestation_age_alt,
       p.consentement_accorde AS consentement,
       p.consentement AS consentement_alt
     FROM comptes c
     LEFT JOIN profils p ON p.compte_id = c.id
     WHERE c.identifiant = $1`,
    [identifiant],
  );
  const ligne = resultat.rows[0] ?? {};
  return {
    dateInscription: ligne.date_inscription ?? ligne.date_inscription_alt,
    dateAcceptationCgu:
      ligne.date_acceptation_cgu ?? ligne.date_acceptation_cgu_alt,
    attestationAge: ligne.attestation_age ?? ligne.attestation_age_alt,
    consentement: ligne.consentement ?? ligne.consentement_alt,
  };
}

describe("CASE-AUTH-06 — preuves d'inscription enregistrées", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    // Horloge injectée : 10h00 Réunion = 06h00 UTC (résultat attendu)
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_UTC_ISO);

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

  it.each(EXEMPLES_CONSENTEMENT)(
    "test_CASE_AUTH_06_preuves_inscription_enregistrees_$libelle",
    async ({ consentement }) => {
      const client = creerClientTest(adresse);
      const corps = Object.freeze({
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
        attestationAge: true,
        acceptationCgu: true,
        consentement,
        classementSports: CLASSEMENT_SPORTS,
      });

      // Quand — inscription valide (horloge injectée figée)
      const inscription = await postJson(client, CHEMIN_INSCRIPTION, corps);
      expect(inscription.statut).toBe(200);

      // Alors — quatre informations lues dans les données enregistrées (pas la réponse)
      const preuves = await lirePreuvesEnBase(accesBdd, IDENTIFIANT);

      expect(formaterDateJour(preuves.dateInscription)).toBe(DATE_ATTENDUE);
      expect(formaterDateJour(preuves.dateAcceptationCgu)).toBe(DATE_ATTENDUE);
      expect(normaliserBooleen(preuves.attestationAge)).toBe(true);
      expect(normaliserBooleen(preuves.consentement)).toBe(consentement);
    },
  );
});
