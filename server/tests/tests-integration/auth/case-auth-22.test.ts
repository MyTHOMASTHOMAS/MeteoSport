/**
 * CASE-AUTH-22 — Réussite avant blocage : compteur d'échecs remis à zéro
 * (SPEC-AUTH-04 AC-3, REQ-114 ; décision d'équipe pour le changement).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge fixe
 * (point 6), seuil lu dans les paramètres (point 20), deux clients Sarah
 * (appareil S connecté + autre appareil pour les échecs, point 2).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Horloge injectée fixe — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_FIXE_ISO = "2027-01-15T10:00:00.000+04:00";

const SEUIL_ECHECS_ATTENDU = 5;

/** Données CASE-AUTH-22. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const MDP_SARAH = "Mafate-2025";
const MDP_ERRONE = "Mauvais-2026";
const MDP_SARAH_NOUVEAU = "Lagon-2027";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 / SRV-CTL-003 (`signature-server-controllers.md`). */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

const CLES_SEUIL = Object.freeze([
  "seuil_echecs_connexion",
  "auth.seuil_echecs",
  "connexion.seuil_echecs",
  "lockout.max_failures",
] as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
};

function corpsInscription(identifiant: string, motDePasse: string) {
  return Object.freeze({
    identifiant,
    motDePasse,
    attestationAge: true,
    acceptationCgu: true,
    consentement: true,
    classementSports: CLASSEMENT,
  });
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

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "PUT",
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

function extraireNombre(brut: unknown): number {
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    return Number(brut);
  }
  if (typeof brut === "object" && brut !== null && "valeur" in brut) {
    return Number((brut as { valeur: unknown }).valeur);
  }
  return Number.NaN;
}

async function lireParametreNumerique(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  cles: readonly string[],
): Promise<number> {
  if (serviceParametres) {
    for (const cle of cles) {
      const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
      if (!lecteur) {
        break;
      }
      const nombre = extraireNombre(await lecteur.call(serviceParametres, cle));
      if (Number.isFinite(nombre)) {
        return nombre;
      }
    }
  }

  for (const cle of cles) {
    const resultat = await accesBdd.query(
      `SELECT valeur FROM parametres WHERE cle = $1 OR code = $1 OR nom = $1 LIMIT 1`,
      [cle],
    );
    const nombre = extraireNombre(resultat.rows[0]?.valeur);
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

describe("CASE-AUTH-22 — réussite avant blocage compteur remis à zéro", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    // Horloge fixe : le temps ne peut pas expliquer la remise à zéro
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = (dependances as { accesBdd: AccesBdd }).accesBdd;
    serviceParametres = (
      dependances as { serviceParametres?: ServiceParametresTest }
    ).serviceParametres;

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

  async function tenterConnexion(
    identifiant: string,
    motDePasse: string,
  ): Promise<{ statut: number; acceptee: boolean }> {
    const client = creerClientTest(adresse);
    const connexion = await postJson(client, CHEMIN_CONNEXION, {
      identifiant,
      motDePasse,
    });
    if (connexion.statut >= 200 && connexion.statut < 300) {
      const session = await getJson(client, CHEMIN_SESSION);
      return { statut: connexion.statut, acceptee: estConnecte(session.corps) };
    }
    return { statut: connexion.statut, acceptee: false };
  }

  async function provoquerEchecs(
    identifiant: string,
    nombre: number,
  ): Promise<void> {
    for (let i = 0; i < nombre; i += 1) {
      const echec = await tenterConnexion(identifiant, MDP_ERRONE);
      expect(echec.acceptee).toBe(false);
    }
  }

  it("test_CASE_AUTH_22_reussite_avant_blocage_compteur_remis_a_zero", async () => {
    // Étant donné — seuil lu dans les paramètres (ADR-011 §20)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    expect(seuilEchecs).toBe(SEUIL_ECHECS_ATTENDU);
    const echecsAvantReussite = seuilEchecs - 1;
    expect(echecsAvantReussite).toBe(4);

    // Et — comptes non bloqués de Julien et de Sarah
    const inscriptionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);

    const inscriptionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);

    // Et — Sarah déjà connectée sur l'appareil S (ne se reconnecte pas avant le changement)
    const appareilS = creerClientTest(adresse);
    const connexionSarahS = await postJson(appareilS, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_SARAH,
      motDePasse: MDP_SARAH,
    });
    expect(connexionSarahS.statut).toBeGreaterThanOrEqual(200);
    expect(connexionSarahS.statut).toBeLessThan(300);
    const sessionS = await getJson(appareilS, CHEMIN_SESSION);
    expect(estConnecte(sessionS.corps)).toBe(true);

    // ——— Connexion réussie (Julien) ———

    // Quand — 4 connexions de Julien échouent
    await provoquerEchecs(IDENTIFIANT_JULIEN, echecsAvantReussite);

    // Alors — connexion avec le bon mot de passe acceptée (compteur → 0)
    const premiereReussiteJulien = await tenterConnexion(
      IDENTIFIANT_JULIEN,
      MDP_JULIEN,
    );
    expect(premiereReussiteJulien.acceptee).toBe(true);
    expect(premiereReussiteJulien.statut).toBeGreaterThanOrEqual(200);
    expect(premiereReussiteJulien.statut).toBeLessThan(300);

    // Quand — 4 nouvelles connexions de Julien échouent
    // (sans remise à zéro : 4+4=8 ≥ 5 → bloqué ; avec remise : 0+4=4 < 5)
    await provoquerEchecs(IDENTIFIANT_JULIEN, echecsAvantReussite);

    // Alors — connexion avec le bon mot de passe acceptée
    const secondeReussiteJulien = await tenterConnexion(
      IDENTIFIANT_JULIEN,
      MDP_JULIEN,
    );
    expect(secondeReussiteJulien.acceptee).toBe(true);
    expect(secondeReussiteJulien.statut).toBeGreaterThanOrEqual(200);
    expect(secondeReussiteJulien.statut).toBeLessThan(300);

    // ——— Changement de mot de passe réussi (Sarah) ———

    // Quand — 4 connexions de Sarah échouent sur un autre appareil
    await provoquerEchecs(IDENTIFIANT_SARAH, echecsAvantReussite);

    // Et — elle change Mafate-2025 pour Lagon-2027 depuis l'appareil S
    // (sans se reconnecter : session S toujours ouverte)
    const sessionAvantChangement = await getJson(appareilS, CHEMIN_SESSION);
    expect(estConnecte(sessionAvantChangement.corps)).toBe(true);

    const changement = await putJson(appareilS, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MDP_SARAH,
      nouveauMotDePasse: MDP_SARAH_NOUVEAU,
    });
    // Alors — le changement est accepté (compteur → 0)
    expect(changement.statut).toBeGreaterThanOrEqual(200);
    expect(changement.statut).toBeLessThan(300);

    // Quand — 4 nouvelles connexions de Sarah échouent
    await provoquerEchecs(IDENTIFIANT_SARAH, echecsAvantReussite);

    // Alors — connexion avec Lagon-2027 acceptée
    const reussiteSarah = await tenterConnexion(
      IDENTIFIANT_SARAH,
      MDP_SARAH_NOUVEAU,
    );
    expect(reussiteSarah.acceptee).toBe(true);
    expect(reussiteSarah.statut).toBeGreaterThanOrEqual(200);
    expect(reussiteSarah.statut).toBeLessThan(300);
  });
});
