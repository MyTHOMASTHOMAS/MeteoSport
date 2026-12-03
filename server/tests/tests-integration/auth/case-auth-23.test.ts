/**
 * CASE-AUTH-23 — Seuil et durée du blocage modifiables par paramétrage
 * (SPEC-AUTH-04 AC-4, hors REQ-115 ; ADR-003 AUTH technique, ADR-004, ADR-011 §14/§20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : l'application est relancée avec chaque configuration
 * technique injectée (`configValidee` / réglages AUTH, hors table métier
 * `parametres` et hors UI admin — prise d'effet au redémarrage, ADR-003 / SPEC-ARCH-05).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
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

/** Horloge injectée au départ — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_DEPART_ISO = "2027-01-15T10:00:00.000+04:00";
const MINUTE_MS = 60_000;

/** Données CASE-AUTH-23. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_BON = "Sentier-2026";
const MDP_ERRONE = "Mauvais-2026";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";

/**
 * Lignes du tableau Gherkin (Données / Résultat attendu).
 * Entre A et B : seul le seuil change ; entre A et C : seule la durée change.
 */
const LIGNES = Object.freeze([
  Object.freeze({
    configuration: "A",
    seuil: 5,
    dureeMinutes: 15,
    echecs: 3,
    heureMinutes: 0,
    resultat: "acceptee" as const,
  }),
  Object.freeze({
    configuration: "A",
    seuil: 5,
    dureeMinutes: 15,
    echecs: 5,
    heureMinutes: 5,
    resultat: "refusee" as const,
  }),
  Object.freeze({
    configuration: "B",
    seuil: 3,
    dureeMinutes: 15,
    echecs: 3,
    heureMinutes: 0,
    resultat: "refusee" as const,
  }),
  Object.freeze({
    configuration: "C",
    seuil: 5,
    dureeMinutes: 5,
    echecs: 5,
    heureMinutes: 5,
    resultat: "acceptee" as const,
  }),
]);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type DependancesTest = {
  accesBdd: AccesBdd;
  configValidee?: Record<string, unknown>;
  [cle: string]: unknown;
};

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MDP_BON,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT,
});

function estEnregistrement(valeur: unknown): valeur is Record<string, unknown> {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur);
}

function estConnecte(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const enregistre = corps as Record<string, unknown>;
  const session =
    enregistre.session !== null && typeof enregistre.session === "object"
      ? (enregistre.session as Record<string, unknown>)
      : enregistre;
  if (typeof session.connecte === "boolean") {
    return session.connecte;
  }
  if (typeof session.estConnecte === "boolean") {
    return session.estConnecte;
  }
  return false;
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

/**
 * Injecte seuil / durée de blocage dans la configuration technique figée
 * (hors UI admin, prise d'effet à la réinstanciation — ADR-003 / SPEC-ARCH-05,
 * même pattern que CASE-ARCH-19 pour les quotas techniques).
 */
function configAvecBlocage(
  configBase: Record<string, unknown> | undefined,
  seuil: number,
  dureeMinutes: number,
): Record<string, unknown> {
  const clone = structuredClone(configBase ?? {}) as Record<string, unknown>;
  const authExistante = estEnregistrement(clone.auth) ? { ...clone.auth } : {};
  const securiteExistante = estEnregistrement(clone.securite)
    ? { ...clone.securite }
    : {};
  const blocage = Object.freeze({
    seuilEchecsConnexion: seuil,
    dureeBlocageMinutes: dureeMinutes,
  });

  clone.auth = Object.freeze({
    ...authExistante,
    ...blocage,
    seuilEchecs: seuil,
    dureeBlocageMinutes: dureeMinutes,
  });
  clone.securite = Object.freeze({
    ...securiteExistante,
    ...blocage,
  });
  clone.seuilEchecsConnexion = seuil;
  clone.dureeBlocageMinutes = dureeMinutes;

  return clone;
}

function lireSeuilEtDureeDepuisConfig(dependances: DependancesTest): {
  seuil: number;
  dureeMinutes: number;
} {
  const config = dependances.configValidee ?? {};
  const auth = estEnregistrement(config.auth) ? config.auth : {};
  const securite = estEnregistrement(config.securite) ? config.securite : {};

  const candidatsSeuil = [
    dependances.seuilEchecsConnexion,
    auth.seuilEchecsConnexion,
    auth.seuilEchecs,
    securite.seuilEchecsConnexion,
    config.seuilEchecsConnexion,
  ];
  const candidatsDuree = [
    dependances.dureeBlocageMinutes,
    auth.dureeBlocageMinutes,
    securite.dureeBlocageMinutes,
    config.dureeBlocageMinutes,
  ];

  const seuil = candidatsSeuil.find(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );
  const dureeMinutes = candidatsDuree.find(
    (v): v is number => typeof v === "number" && Number.isFinite(v),
  );

  if (seuil === undefined || dureeMinutes === undefined) {
    throw new Error(
      "seuil / durée de blocage absents de la configuration technique injectée",
    );
  }
  return { seuil, dureeMinutes };
}

describe("CASE-AUTH-23 — seuil et durée de blocage paramétrables", () => {
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let adresse: string | undefined;
  let serveur: Server | undefined;
  let fermerServeur: (() => Promise<void>) | undefined;
  let configBase: Record<string, unknown> | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);
    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };

    const dependancesBase = (await creerDependancesTest({
      horloge,
    })) as DependancesTest;
    accesBdd = dependancesBase.accesBdd;
    configBase = estEnregistrement(dependancesBase.configValidee)
      ? (dependancesBase.configValidee as Record<string, unknown>)
      : {};
  });

  afterAll(async () => {
    if (fermerServeur) {
      await fermerServeur();
    }
    vi.useRealTimers();
  });

  beforeEach(() => {
    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(async () => {
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined;
      serveur = undefined;
      adresse = undefined;
    }
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  async function demarrerAvecConfiguration(
    seuil: number,
    dureeMinutes: number,
  ): Promise<DependancesTest> {
    if (fermerServeur) {
      await fermerServeur();
      fermerServeur = undefined;
    }

    instantCourant = new Date(INSTANT_DEPART_ISO);
    vi.setSystemTime(instantCourant);

    await reinitialiserBaseTest(accesBdd);

    const configValidee = configAvecBlocage(configBase, seuil, dureeMinutes);

    // Relance : nouvelle instance qui lit la configuration technique (ADR-011 §14)
    const dependances = (await creerDependancesTest({
      horloge,
      accesBdd,
      configValidee,
      seuilEchecsConnexion: seuil,
      dureeBlocageMinutes: dureeMinutes,
      configAuth: Object.freeze({
        seuilEchecsConnexion: seuil,
        dureeBlocageMinutes: dureeMinutes,
      }),
    })) as DependancesTest;

    const lus = lireSeuilEtDureeDepuisConfig(dependances);
    expect(lus.seuil).toBe(seuil);
    expect(lus.dureeMinutes).toBe(dureeMinutes);

    const application = creerApplication(dependances);
    serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur!.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur!.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });

    return dependances;
  }

  async function tenterConnexion(
    motDePasse: string,
  ): Promise<{ statut: number; acceptee: boolean }> {
    const client = creerClientTest(adresse!);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return { statut: connexion.statut, acceptee: estConnecte(session.corps) };
    }
    return { statut: connexion.statut, acceptee: false };
  }

  it("test_CASE_AUTH_23_seuil_et_duree_blocage_parametrables", async () => {
    // Contrôle structurel Données : A↔B seuil seul ; A↔C durée seule
    const configA = LIGNES.find((l) => l.configuration === "A")!;
    const configB = LIGNES.find((l) => l.configuration === "B")!;
    const configC = LIGNES.find((l) => l.configuration === "C")!;
    expect(configB.seuil).not.toBe(configA.seuil);
    expect(configB.dureeMinutes).toBe(configA.dureeMinutes);
    expect(configC.seuil).toBe(configA.seuil);
    expect(configC.dureeMinutes).not.toBe(configA.dureeMinutes);

    for (const ligne of LIGNES) {
      // Étant donné — application relancée avec la configuration de la ligne
      await demarrerAvecConfiguration(ligne.seuil, ligne.dureeMinutes);

      // Et — compte non bloqué et sans échec (recréé pour chaque ligne)
      const inscription = await postJson(
        creerClientTest(adresse!),
        CHEMIN_INSCRIPTION,
        CORPS_INSCRIPTION,
      );
      expect(inscription.statut).toBeGreaterThanOrEqual(200);
      expect(inscription.statut).toBeLessThan(300);

      const instantDepart = new Date(INSTANT_DEPART_ISO);
      avancerHorloge(instantDepart);

      // Quand — les connexions de la ligne échouent à 10h00
      for (let i = 0; i < ligne.echecs; i += 1) {
        const echec = await tenterConnexion(MDP_ERRONE);
        expect(echec.acceptee).toBe(false);
      }

      // Et — connexion avec le bon mot de passe à l'heure indiquée
      const instantEssai = new Date(
        instantDepart.getTime() + ligne.heureMinutes * MINUTE_MS,
      );
      avancerHorloge(instantEssai);

      const essai = await tenterConnexion(MDP_BON);

      // Alors — résultat de la ligne
      if (ligne.resultat === "acceptee") {
        expect(essai.acceptee).toBe(true);
        expect(essai.statut).toBeGreaterThanOrEqual(200);
        expect(essai.statut).toBeLessThan(300);
      } else {
        expect(essai.acceptee).toBe(false);
      }
    }
  });
});
