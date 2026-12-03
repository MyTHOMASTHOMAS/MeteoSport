/**
 * CASE-AUTH-65 — Données effacées par l'utilisateur : consentement toujours actif
 * (SPEC-AUTH-05 cas limites 6 et 8 ; SPEC-AUTH-06 cas 5 et 8 ; REQ-018, R-13).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + `creerClientTest` ;
 * effacements via `PUT /api/moi/profil` (SRV-CTL-002 / SRV-SVC-011), sans
 * `DELETE /api/moi/consentement` ; horloge injectée 15 → 20/01/2027.
 * Champs à l'écran hors portée (`CASE-AUTH-75`).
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

/** 15/01/2027 à 10h00 Réunion → 06h00 UTC. */
const INSTANT_INSCRIPTION_ISO = "2027-01-15T10:00:00.000+04:00";
const INSTANT_INSCRIPTION_UTC = "2027-01-15T06:00:00.000Z";
const DATE_ACCORD = "2027-01-15";

/** Effacements et nouvelle saisie : 20/01/2027 à 10h00 Réunion. */
const INSTANT_EFFACEMENT_ISO = "2027-01-20T10:00:00.000+04:00";

/** Données CASE-AUTH-65. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const PROFIL_DEPART = Object.freeze({
  age: 35,
  poids: 70,
  taille: 175,
  vma: 14,
} as const);

const VMA_NOUVELLE = 15;

const CHAMPS_FORME = Object.freeze(["age", "poids", "taille", "vma"] as const);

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

type ProfilStocke = {
  age: unknown;
  poids: unknown;
  taille: unknown;
  vma: unknown;
};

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

function consentementActif(valeur: unknown): boolean {
  return valeur === true || valeur === "true" || valeur === 1;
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
      consenti === false
    ) {
      type = "retrait";
    } else if (
      typeBrut.includes("accord") ||
      typeBrut.includes("octroi") ||
      typeBrut === "accord" ||
      consenti === true
    ) {
      type = "accord";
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
  const dernier = [...evenements]
    .reverse()
    .find((e) => e.type === "accord" || e.type === "retrait");
  if (dernier?.type === "retrait") {
    return false;
  }
  if (dernier?.type === "accord") {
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

function assertHistoriqueAccordSeul(
  evenements: readonly EvenementConsentement[],
): void {
  const accords = evenements.filter((e) => e.type === "accord");
  const retraits = evenements.filter((e) => e.type === "retrait");
  expect(accords).toHaveLength(1);
  expect(accords[0]!.dateJour).toBe(DATE_ACCORD);
  expect(retraits).toHaveLength(0);
}

describe("CASE-AUTH-65 — effacement utilisateur garde le consentement", () => {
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

  it("test_CASE_AUTH_65_effacement_par_utilisateur_garde_consentement", async () => {
    // Étant donné — Julien inscrit le 15/01 avec attestation et consentement
    const clientInscription = creerClientTest(adresse);
    const inscription = await postJson(clientInscription, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    const majProfil = await putJson(clientInscription, CHEMIN_PROFIL, PROFIL_DEPART);
    expect(majProfil.statut).toBeGreaterThanOrEqual(200);
    expect(majProfil.statut).toBeLessThan(300);

    expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);
    assertHistoriqueAccordSeul(
      await lireEvenementsConsentement(accesBdd, IDENTIFIANT),
    );

    // Quand — connexion le 20/01 et effacement de l'âge seul (PUT profil, pas retrait)
    avancerHorloge(INSTANT_EFFACEMENT_ISO);
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
    });
    expect(connexion.statut).toBeGreaterThanOrEqual(200);
    expect(connexion.statut).toBeLessThan(300);

    const effaceAge = await putJson(client, CHEMIN_PROFIL, { age: null });
    expect(effaceAge.statut).toBeGreaterThanOrEqual(200);
    expect(effaceAge.statut).toBeLessThan(300);

    // Alors — 3 sur 4 ; consentement en cours ; attestation inchangée
    const apresAge = await lireProfilEnBase(accesBdd, IDENTIFIANT);
    expect(valeurAbsenteOuNulle(apresAge.age)).toBe(true);
    expect(nombre(apresAge.poids)).toBe(PROFIL_DEPART.poids);
    expect(nombre(apresAge.taille)).toBe(PROFIL_DEPART.taille);
    expect(nombre(apresAge.vma)).toBe(PROFIL_DEPART.vma);

    expect(await consentementEnCours(accesBdd, client, IDENTIFIANT)).toBe(true);
    expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);
    assertHistoriqueAccordSeul(
      await lireEvenementsConsentement(accesBdd, IDENTIFIANT),
    );

    // Quand — effacement du poids, de la taille et de la VMA (toujours via profil)
    const effaceReste = await putJson(client, CHEMIN_PROFIL, {
      poids: null,
      taille: null,
      vma: null,
    });
    expect(effaceReste.statut).toBeGreaterThanOrEqual(200);
    expect(effaceReste.statut).toBeLessThan(300);

    // Alors — 0 sur 4 ; consentement toujours en cours (1 accord, 0 retrait)
    const apresTout = await lireProfilEnBase(accesBdd, IDENTIFIANT);
    for (const champ of CHAMPS_FORME) {
      expect(
        valeurAbsenteOuNulle(apresTout[champ]),
        `« ${champ} » doit être absent (pas 0 ni défaut stocké)`,
      ).toBe(true);
    }

    expect(await consentementEnCours(accesBdd, client, IDENTIFIANT)).toBe(true);
    assertHistoriqueAccordSeul(
      await lireEvenementsConsentement(accesBdd, IDENTIFIANT),
    );
    expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);

    // Quand — enregistre une VMA de 15 km/h sans redonner son consentement
    const saisieVma = await putJson(client, CHEMIN_PROFIL, {
      vma: VMA_NOUVELLE,
    });
    expect(saisieVma.statut).toBeGreaterThanOrEqual(200);
    expect(saisieVma.statut).toBeLessThan(300);

    // Alors — 1 sur 4 : VMA 15 ; toujours sans nouvel accord
    const final = await lireProfilEnBase(accesBdd, IDENTIFIANT);
    expect(valeurAbsenteOuNulle(final.age)).toBe(true);
    expect(valeurAbsenteOuNulle(final.poids)).toBe(true);
    expect(valeurAbsenteOuNulle(final.taille)).toBe(true);
    expect(nombre(final.vma)).toBe(VMA_NOUVELLE);

    expect(await consentementEnCours(accesBdd, client, IDENTIFIANT)).toBe(true);
    assertHistoriqueAccordSeul(
      await lireEvenementsConsentement(accesBdd, IDENTIFIANT),
    );
    expect(await lireAttestationAge(accesBdd, IDENTIFIANT)).toBe(true);
  });
});
