/**
 * CASE-AUTH-59 — Mots de passe actuels erronés comptés comme des échecs
 * (SPEC-AUTH-11 AC-5, REQ-114 ; décision d'équipe ; ADR-004, ADR-011 §20).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : `creerApplication` + clients par appareil ;
 * seuil/durée lus dans les paramètres ; horloge fixe ;
 * `PUT /api/moi/mot-de-passe` (SRV-CTL-003 / SRV-SVC-009 / SRV-SVC-006) ;
 * compteur partagé avec `POST /api/auth/connexion` (SRV-SVC-007).
 * Hors portée : AUTH-56/61/62/21 ; MDP vide/absent.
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
const INSTANT_FIXE_UTC = "2027-01-15T06:00:00.000Z";

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;

/** Données CASE-AUTH-59. */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
} as const);
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
} as const);
const MDP_ERRONE = "Mauvais-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";

/** Répartition des échecs (Données / résultat attendu). */
const ECHECS_CHANGEMENT_JULIEN = 3;
const ECHECS_CONNEXION_JULIEN = 2;
const ECHECS_CHANGEMENT_SARAH = 3;
const ECHECS_CONNEXION_SARAH = 1;

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/**
 * Routes : SRV-CTL-001 (auth), SRV-CTL-003 (moi) —
 * `signature-server-controllers.md`.
 */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

const CLES_SEUIL = Object.freeze([
  "seuil_echecs_connexion",
  "auth.seuil_echecs",
  "connexion.seuil_echecs",
  "lockout.max_failures",
] as const);

const CLES_DUREE_BLOCAGE = Object.freeze([
  "duree_blocage_minutes",
  "auth.duree_blocage_minutes",
  "connexion.duree_blocage_minutes",
  "lockout.duration_minutes",
] as const);

/** Résultat attendu, calculé à la main (CASE). */
const RESULTAT_ATTENDU = Object.freeze({
  echecsJulien: 5,
  echecsSarah: 4,
  connexionJulien: "refusee",
  consultationProfilJulien: "acceptee",
  connexionSarah: "acceptee",
} as const);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire?: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function corpsInscription(identifiant: string, motDePasse: string) {
  return gelerProfond({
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
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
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

function connexionAcceptee(reponse: {
  statut: number;
  corps: unknown;
}): boolean {
  return (
    reponse.statut >= 200 &&
    reponse.statut < 300 &&
    estConnecte(reponse.corps)
  );
}

function connexionRefusee(reponse: {
  statut: number;
  corps: unknown;
}): boolean {
  if (reponse.statut >= 200 && reponse.statut < 300) {
    return !estConnecte(reponse.corps);
  }
  return true;
}

describe("CASE-AUTH-59 — changement mots de passe erronés comptés", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_FIXE_UTC);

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

  async function inscrireEtOuvrirSession(compte: {
    identifiant: string;
    motDePasse: string;
  }): Promise<ClientTest> {
    const client = creerClientTest(adresse);
    const inscription = await postJson(
      client,
      CHEMIN_INSCRIPTION,
      corpsInscription(compte.identifiant, compte.motDePasse),
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    const session = await getJson(client, CHEMIN_SESSION);
    if (!estConnecte(session.corps)) {
      const connexion = await postJson(client, CHEMIN_CONNEXION, {
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      });
      expect(connexion.statut).toBeGreaterThanOrEqual(200);
      expect(connexion.statut).toBeLessThan(300);
    }
    expect(estConnecte((await getJson(client, CHEMIN_SESSION)).corps)).toBe(
      true,
    );
    return client;
  }

  /**
   * Demandes de changement valides sauf le mot de passe actuel
   * (revue CASE) — via l'API applicative uniquement, sans toucher au compteur en base.
   */
  async function tenterChangementsErrones(
    client: ClientTest,
    nombre: number,
  ): Promise<void> {
    for (let i = 0; i < nombre; i += 1) {
      const refus = await putJson(client, CHEMIN_MOT_DE_PASSE, {
        motDePasseActuel: MDP_ERRONE,
        nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
      });
      expect(
        refus.statut < 200 || refus.statut >= 300,
        `changement erroné n°${i + 1} doit être refusé`,
      ).toBe(true);
    }
  }

  async function tenterConnexionsErronees(
    identifiant: string,
    nombre: number,
  ): Promise<void> {
    const autreAppareil = creerClientTest(adresse);
    for (let i = 0; i < nombre; i += 1) {
      const echec = await postJson(autreAppareil, CHEMIN_CONNEXION, {
        identifiant,
        motDePasse: MDP_ERRONE,
      });
      expect(connexionRefusee(echec)).toBe(true);
    }
  }

  it("test_CASE_AUTH_59_changement_mots_de_passe_errones_comptes", async () => {
    expect(NOUVEAU_MOT_DE_PASSE.length).toBe(10);

    // Étant donné — seuil et durée lus dans les paramètres (jamais en dur)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_SEUIL,
    );
    const dureeBlocageMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      CLES_DUREE_BLOCAGE,
    );
    expect(seuilEchecs).toBe(SEUIL_ECHECS_ATTENDU);
    expect(dureeBlocageMinutes).toBe(DUREE_BLOCAGE_ATTENDUE);

    expect(ECHECS_CHANGEMENT_JULIEN + ECHECS_CONNEXION_JULIEN).toBe(
      RESULTAT_ATTENDU.echecsJulien,
    );
    expect(RESULTAT_ATTENDU.echecsJulien).toBe(seuilEchecs);
    expect(ECHECS_CHANGEMENT_SARAH + ECHECS_CONNEXION_SARAH).toBe(
      RESULTAT_ATTENDU.echecsSarah,
    );
    expect(RESULTAT_ATTENDU.echecsSarah).toBeLessThan(seuilEchecs);

    // Et Julien et Sarah connectés chacun sur leur appareil, sans échec
    // (sessions ouvertes avant le premier échec — revue : aucune connexion
    // réussie ne remet ensuite le compteur à zéro)
    const clientJulien = await inscrireEtOuvrirSession(JULIEN);
    const clientSarah = await inscrireEtOuvrirSession(SARAH);

    // ——— Julien : 3 changements erronés + 2 connexions échouées ———
    await tenterChangementsErrones(clientJulien, ECHECS_CHANGEMENT_JULIEN);
    await tenterConnexionsErronees(
      JULIEN.identifiant,
      ECHECS_CONNEXION_JULIEN,
    );

    // Alors — connexion avec le bon mot de passe refusée (nouveau client)
    // (0 minute écoulée < 15 : compte encore bloqué — horloge fixe)
    expect(horloge.maintenant().toISOString()).toBe(INSTANT_FIXE_UTC);
    const connexionJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      {
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
      },
    );
    expect(connexionRefusee(connexionJulien)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionJulien).toBe("refusee");

    // Et — session déjà ouverte permet encore de consulter le profil
    const sessionJulien = await getJson(clientJulien, CHEMIN_SESSION);
    expect(estConnecte(sessionJulien.corps)).toBe(true);

    const consultationProfil = await getJson(clientJulien, CHEMIN_PROFIL);
    expect(consultationProfil.statut).toBeGreaterThanOrEqual(200);
    expect(consultationProfil.statut).toBeLessThan(300);
    expect(RESULTAT_ATTENDU.consultationProfilJulien).toBe("acceptee");

    // ——— Sarah : 3 changements erronés + 1 connexion échouée ———
    await tenterChangementsErrones(clientSarah, ECHECS_CHANGEMENT_SARAH);
    await tenterConnexionsErronees(SARAH.identifiant, ECHECS_CONNEXION_SARAH);

    // Alors — connexion avec le bon mot de passe acceptée (nouveau client)
    // Prouve : chaque actuel erroné compte 1 fois (pas 0, pas 2) — sinon
    // Sarah serait bloquée (7) ou Julien ne le serait pas (2).
    const connexionSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_CONNEXION,
      {
        identifiant: SARAH.identifiant,
        motDePasse: SARAH.motDePasse,
      },
    );
    expect(connexionAcceptee(connexionSarah)).toBe(true);
    expect(RESULTAT_ATTENDU.connexionSarah).toBe("acceptee");
  });
});
