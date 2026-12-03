/**
 * CASE-AUTH-28 — Aucune donnée de forme enregistrée sans consentement
 * (SPEC-AUTH-05 AC-2, REQ-018, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * demandes `PUT /api/moi/profil` (SRV-CTL-002) ; consentement via
 * inscription / `PUT` / `DELETE /api/moi/consentement` (SRV-SVC-012).
 * Contrôle serveur seul (l'écran est hors portée : CASE-AUTH-75).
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

/** Données CASE-AUTH-28. */
const JULIEN = "julien@exemple.re";
const SARAH = "sarah@exemple.re";
const NADIA = "nadia@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT_SPORTS = Object.freeze(["trail", "peche"] as const);

const VALEURS = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);

/** Cinq demandes : une donnée à la fois, puis les quatre ensemble. */
const DEMANDES = Object.freeze([
  Object.freeze({ age: VALEURS.age }),
  Object.freeze({ poids: VALEURS.poids }),
  Object.freeze({ taille: VALEURS.taille }),
  Object.freeze({ vma: VALEURS.vma }),
  Object.freeze({
    age: VALEURS.age,
    poids: VALEURS.poids,
    taille: VALEURS.taille,
    vma: VALEURS.vma,
  }),
] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";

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

async function deleteJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "DELETE" }));
}

function valeurAbsenteOuNulle(valeur: unknown): boolean {
  return valeur === null || valeur === undefined;
}

function messageDepuisCorps(corps: unknown): string {
  if (typeof corps === "string") {
    return corps;
  }
  if (corps !== null && typeof corps === "object") {
    const enregistre = corps as Record<string, unknown>;
    const message = enregistre.message ?? enregistre.erreur ?? enregistre.error;
    if (typeof message === "string") {
      return message;
    }
  }
  return "";
}

/**
 * Invite à donner son consentement (formulation non imposée).
 */
function inviteADonnerConsentement(message: string): boolean {
  const normalise = message.toLocaleLowerCase("fr-FR");
  return (
    normalise.includes("consentement") &&
    (/donn|accord|accepter|consentir|requis|obligatoire|nécessaire/.test(
      normalise,
    ) ||
      /sans consentement/.test(normalise))
  );
}

function consentementActif(valeur: unknown): boolean {
  return valeur === true || valeur === "true" || valeur === 1;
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

async function consentementEnCours(
  accesBdd: AccesBdd,
  client: ClientTest,
  identifiant: string,
): Promise<boolean> {
  const profilBase = await lireProfilEnBase(accesBdd, identifiant);
  const consentementBase = await lireConsentementEnBase(accesBdd, identifiant);
  const depuisBase = lireConsentementDepuisEnregistrement(
    profilBase,
    consentementBase,
  );
  if (consentementActif(depuisBase)) {
    return true;
  }

  const api = await getJson(client, CHEMIN_CONSENTEMENT);
  if (api.statut === 200 && api.corps !== null && typeof api.corps === "object") {
    const corps = api.corps as Record<string, unknown>;
    const accorde =
      corps.accorde ?? corps.consentement ?? corps.consentementAccorde;
    return consentementActif(accorde);
  }
  return false;
}

async function aucuneDonneeDeForme(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  const profilBase = await lireProfilEnBase(accesBdd, identifiant);
  for (const champ of CHAMPS_FORME) {
    expect(
      valeurAbsenteOuNulle(profilBase?.[champ]),
      `${identifiant} : « ${champ} » ne doit pas être enregistré`,
    ).toBe(true);
  }
}

async function quatreDonneesEnregistrees(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<void> {
  const profilBase = await lireProfilEnBase(accesBdd, identifiant);
  expect(profilBase, `profil de ${identifiant} attendu en base`).toBeTruthy();
  expect(Number(profilBase!.age)).toBe(VALEURS.age);
  expect(Number(profilBase!.poids)).toBe(VALEURS.poids);
  expect(Number(profilBase!.taille)).toBe(VALEURS.taille);
  expect(Number(profilBase!.vma)).toBe(VALEURS.vma);
}

async function inscrire(
  adresse: string,
  identifiant: string,
  consentement: boolean,
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
    identifiant,
    motDePasse: MOT_DE_PASSE,
    attestationAge: true,
    acceptationCgu: true,
    consentement,
    classementSports: CLASSEMENT_SPORTS,
  });
  expect(inscription.statut).toBeGreaterThanOrEqual(200);
  expect(inscription.statut).toBeLessThan(300);
  return client;
}

describe("CASE-AUTH-28 — aucune donnée de forme sans consentement", () => {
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

  it("test_CASE_AUTH_28_aucune_donnee_de_forme_sans_consentement", async () => {
    // Étant donné — Julien : refus à l'inscription
    const clientJulien = await inscrire(adresse, JULIEN, false);
    expect(await consentementEnCours(accesBdd, clientJulien, JULIEN)).toBe(
      false,
    );
    await aucuneDonneeDeForme(accesBdd, JULIEN);

    // Et — Sarah : accord puis retrait (fonctions applicatives)
    const clientSarah = await inscrire(adresse, SARAH, true);
    expect(await consentementEnCours(accesBdd, clientSarah, SARAH)).toBe(true);
    const retraitSarah = await deleteJson(clientSarah, CHEMIN_CONSENTEMENT);
    expect(retraitSarah.statut).toBeGreaterThanOrEqual(200);
    expect(retraitSarah.statut).toBeLessThan(300);
    expect(await consentementEnCours(accesBdd, clientSarah, SARAH)).toBe(false);
    await aucuneDonneeDeForme(accesBdd, SARAH);

    // Et — Nadia : consentement accordé, aucune donnée encore
    const clientNadia = await inscrire(adresse, NADIA, true);
    expect(await consentementEnCours(accesBdd, clientNadia, NADIA)).toBe(true);
    await aucuneDonneeDeForme(accesBdd, NADIA);

    const comptesSansConsentement = Object.freeze([
      Object.freeze({ identifiant: JULIEN, client: clientJulien }),
      Object.freeze({ identifiant: SARAH, client: clientSarah }),
    ]);

    let demandesRefusees = 0;

    // Quand — Julien et Sarah envoient chacun les cinq demandes
    for (const compte of comptesSansConsentement) {
      for (const corps of DEMANDES) {
        const reponse = await putJson(compte.client, CHEMIN_PROFIL, corps);
        // Alors — chaque demande est refusée
        expect(
          reponse.statut,
          `${compte.identifiant} : demande refusée attendue`,
        ).toBeGreaterThanOrEqual(400);
        expect(reponse.statut).toBeLessThan(500);
        demandesRefusees += 1;

        // Et — message qui invite à donner son consentement
        const message = messageDepuisCorps(reponse.corps);
        expect(
          inviteADonnerConsentement(message),
          `${compte.identifiant} : message d'invitation au consentement attendu (« ${message} »)`,
        ).toBe(true);

        // Et — aucune donnée de forme enregistrée après la demande
        await aucuneDonneeDeForme(accesBdd, compte.identifiant);

        // Et — aucun consentement en cours (envoyer ≠ accorder)
        expect(
          await consentementEnCours(accesBdd, compte.client, compte.identifiant),
        ).toBe(false);
      }
    }

    // Résultat attendu — 10 refus (2 comptes × 5), 0/8 données, 0/2 consentements
    expect(demandesRefusees).toBe(10);
    await aucuneDonneeDeForme(accesBdd, JULIEN);
    await aucuneDonneeDeForme(accesBdd, SARAH);
    expect(await consentementEnCours(accesBdd, clientJulien, JULIEN)).toBe(
      false,
    );
    expect(await consentementEnCours(accesBdd, clientSarah, SARAH)).toBe(false);

    // Quand — Nadia envoie la demande 5 (mêmes valeurs, consentement actif)
    const acceptationNadia = await putJson(
      clientNadia,
      CHEMIN_PROFIL,
      DEMANDES[4],
    );

    // Alors — acceptée et quatre données enregistrées (valeurs valides)
    expect(acceptationNadia.statut).toBeGreaterThanOrEqual(200);
    expect(acceptationNadia.statut).toBeLessThan(300);
    await quatreDonneesEnregistrees(accesBdd, NADIA);
  });
});
