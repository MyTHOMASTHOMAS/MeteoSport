/**
 * CASE-AUTH-32 — Consentement donné depuis le profil : saisie et date
 * (SPEC-AUTH-05 AC-6, REQ-018, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * horloge injectée (15 / 18 / 20 janvier 2027, Réunion) ;
 * `PUT` / `DELETE /api/moi/consentement` + `PUT /api/moi/profil` (SRV-CTL-002) ;
 * historique (SRV-LIB-010 / SRV-SVC-012). Champs à l'écran hors portée
 * (`CASE-AUTH-75`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** 15/01/2027 à 10h00 Réunion (UTC+4) → 06h00 UTC. */
const INSTANT_INSCRIPTION_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_INSCRIPTION_UTC = "2027-01-15T06:00:00.000Z";
const DATE_INSCRIPTION = "2027-01-15";

/** Retrait Sarah : 18/01/2027 à 10h00 Réunion. */
const INSTANT_RETRAIT_SARAH_ISO = "2027-01-18T10:00:00.000+04:00";
const DATE_RETRAIT_SARAH = "2027-01-18";

/** Accords depuis le profil : 20/01/2027 à 10h00 Réunion. */
const INSTANT_ACCORD_PROFIL_ISO = "2027-01-20T10:00:00.000+04:00";
const INSTANT_ACCORD_PROFIL_UTC = "2027-01-20T06:00:00.000Z";
const DATE_ACCORD_PROFIL = "2027-01-20";

/** Données CASE-AUTH-32. */
const JULIEN = "julien@exemple.re";
const SARAH = "sarah@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);
const VMA = 14;

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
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

type EvenementConsentement = {
  type: "accord" | "retrait" | "inconnu";
  dateJour: string;
};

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

async function deleteJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "DELETE" }));
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<ReponseJson> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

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

function consentementActif(valeur: unknown): boolean {
  return valeur === true || valeur === "true" || valeur === 1;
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

async function lireEvenementsConsentement(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<EvenementConsentement[]> {
  const resultat = await accesBdd.query(
    `SELECT
       type,
       evenement,
       nature,
       consenti,
       accorde,
       valeur,
       cree_le,
       date_evenement,
       enregistre_le
     FROM consentements
     WHERE compte_id = (SELECT id FROM comptes WHERE identifiant = $1)
     ORDER BY cree_le ASC NULLS LAST, date_evenement ASC NULLS LAST`,
    [identifiant],
  );

  return resultat.rows.map((ligne) => {
    const typeBrut = String(
      ligne.type ?? ligne.evenement ?? ligne.nature ?? "",
    ).toLocaleLowerCase("fr-FR");
    const consenti = normaliserBooleen(
      ligne.consenti ?? ligne.accorde ?? ligne.valeur,
    );

    let type: EvenementConsentement["type"] = "inconnu";
    if (
      typeBrut.includes("retrait") ||
      typeBrut.includes("revoque") ||
      typeBrut === "retrait" ||
      (consenti === false && !typeBrut.includes("refus"))
    ) {
      type = "retrait";
    } else if (
      typeBrut.includes("accord") ||
      typeBrut.includes("octroi") ||
      typeBrut === "accord" ||
      consenti === true
    ) {
      type = "accord";
    } else if (typeBrut.includes("refus")) {
      // Refus à l'inscription : hors accords / retraits de l'historique attendu
      type = "inconnu";
    }

    const dateBrute =
      ligne.cree_le ?? ligne.date_evenement ?? ligne.enregistre_le;
    return {
      type,
      dateJour: formaterDateJour(dateBrute),
    };
  });
}

async function consentementEnCours(
  accesBdd: AccesBdd,
  client: ClientTest,
  identifiant: string,
): Promise<boolean> {
  const evenements = await lireEvenementsConsentement(accesBdd, identifiant);
  const dernierSignificatif = [...evenements]
    .reverse()
    .find((e) => e.type === "accord" || e.type === "retrait");
  if (dernierSignificatif?.type === "retrait") {
    return false;
  }
  if (dernierSignificatif?.type === "accord") {
    return true;
  }

  const api = await getJson(client, CHEMIN_CONSENTEMENT);
  if (api.statut === 200 && api.corps !== null && typeof api.corps === "object") {
    const corps = api.corps as Record<string, unknown>;
    return consentementActif(
      corps.accorde ?? corps.consentement ?? corps.consentementAccorde,
    );
  }
  return false;
}

async function lireVmaEnBase(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number | undefined> {
  const resultat = await accesBdd.query(
    `SELECT p.vma
     FROM profils p
     JOIN comptes c ON c.id = p.compte_id
     WHERE c.identifiant = $1`,
    [identifiant],
  );
  return nombre(resultat.rows[0]?.vma);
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
    classementSports: CLASSEMENT,
  });
  expect(inscription.statut).toBeGreaterThanOrEqual(200);
  expect(inscription.statut).toBeLessThan(300);
  return client;
}

async function connecter(
  adresse: string,
  identifiant: string,
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const connexion = await postJson(client, CHEMIN_CONNEXION, {
    identifiant,
    motDePasse: MOT_DE_PASSE,
  });
  expect(connexion.statut).toBeGreaterThanOrEqual(200);
  expect(connexion.statut).toBeLessThan(300);
  return client;
}

describe("CASE-AUTH-32 — consentement depuis le profil et date", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;

  function avancerHorloge(versIso: string): void {
    instantCourant = new Date(versIso);
    vi.setSystemTime(instantCourant);
  }

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_INSCRIPTION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_INSCRIPTION_UTC);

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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    avancerHorloge(INSTANT_INSCRIPTION_ISO);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  it("test_CASE_AUTH_32_consentement_depuis_profil_et_date_enregistree", async () => {
    // Étant donné — Julien refuse ; Sarah accorde (15/01/2027, horloge)
    await inscrire(adresse, JULIEN, false);
    await inscrire(adresse, SARAH, true);

    // Sarah retire le 18/01 — nouvelle session avant l'action
    avancerHorloge(INSTANT_RETRAIT_SARAH_ISO);
    const clientSarahRetrait = await connecter(adresse, SARAH);
    const retrait = await deleteJson(clientSarahRetrait, CHEMIN_CONSENTEMENT);
    expect(retrait.statut).toBeGreaterThanOrEqual(200);
    expect(retrait.statut).toBeLessThan(300);

    // Quand — connexions le 20/01 puis accords depuis le profil
    avancerHorloge(INSTANT_ACCORD_PROFIL_ISO);
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_ACCORD_PROFIL_UTC);

    const clientJulien = await connecter(adresse, JULIEN);
    const clientSarah = await connecter(adresse, SARAH);

    const accordJulien = await putJson(clientJulien, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });
    expect(accordJulien.statut).toBeGreaterThanOrEqual(200);
    expect(accordJulien.statut).toBeLessThan(300);

    const accordSarah = await putJson(clientSarah, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });
    expect(accordSarah.statut).toBeGreaterThanOrEqual(200);
    expect(accordSarah.statut).toBeLessThan(300);

    // Alors — deux consentements en cours
    expect(await consentementEnCours(accesBdd, clientJulien, JULIEN)).toBe(
      true,
    );
    expect(await consentementEnCours(accesBdd, clientSarah, SARAH)).toBe(true);

    // Et — seul accord de Julien daté du 20/01 (≠ date d'inscription)
    const histoJulien = await lireEvenementsConsentement(accesBdd, JULIEN);
    const accordsJulien = histoJulien.filter((e) => e.type === "accord");
    expect(accordsJulien).toHaveLength(1);
    expect(accordsJulien[0]!.dateJour).toBe(DATE_ACCORD_PROFIL);
    expect(accordsJulien[0]!.dateJour).not.toBe(DATE_INSCRIPTION);

    // Et — historique Sarah : accord 15 → retrait 18 → accord 20
    const histoSarah = await lireEvenementsConsentement(accesBdd, SARAH);
    const chaineSarah = histoSarah
      .filter((e) => e.type === "accord" || e.type === "retrait")
      .map((e) => ({ evenement: e.type, date: e.dateJour }));
    expect(chaineSarah).toEqual([
      { evenement: "accord", date: DATE_INSCRIPTION },
      { evenement: "retrait", date: DATE_RETRAIT_SARAH },
      { evenement: "accord", date: DATE_ACCORD_PROFIL },
    ]);
    // Les dates précédentes ne sont pas remplacées
    expect(chaineSarah).toHaveLength(3);

    // Quand — chacun enregistre une VMA de 14 km/h
    const vmaJulien = await putJson(clientJulien, CHEMIN_PROFIL, { vma: VMA });
    expect(vmaJulien.statut).toBeGreaterThanOrEqual(200);
    expect(vmaJulien.statut).toBeLessThan(300);

    const vmaSarah = await putJson(clientSarah, CHEMIN_PROFIL, { vma: VMA });
    expect(vmaSarah.statut).toBeGreaterThanOrEqual(200);
    expect(vmaSarah.statut).toBeLessThan(300);

    // Alors — deux VMA enregistrées
    expect(await lireVmaEnBase(accesBdd, JULIEN)).toBe(VMA);
    expect(await lireVmaEnBase(accesBdd, SARAH)).toBe(VMA);
  });
});
