/**
 * CASE-AUTH-53 — Session ouverte conservée pendant le blocage
 * (SPEC-AUTH-04 AC-8, REQ-114 ; décision d'équipe du 26/11/2026).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : trois clients = trois appareils ;
 * seuil/durée lus ; horloge injectée avancée à 10h01 ; consultation profil
 * (pas de calcul). Hors actions sensibles pendant blocage (→ 60/61).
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

/** Début du blocage — 15/01/2027 à 10h00 (La Réunion). */
const INSTANT_BLOCAGE_ISO = "2027-01-15T10:00:00.000+04:00";
const MINUTE_MS = 60_000;
const DECALAGE_CONSULTATION_MINUTES = 1;

const SEUIL_ECHECS_ATTENDU = 5;
const DUREE_BLOCAGE_ATTENDUE = 15;

/** Données CASE-AUTH-53. */
const IDENTIFIANT = "julien@exemple.re";
const MDP_BON = "Sentier-2026";
const MDP_ERRONE = "Mauvais-2026";
const VMA_JULIEN = 17.3;

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Routes : SRV-CTL-001 / SRV-CTL-002. */
const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";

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

const CORPS_INSCRIPTION = Object.freeze({
  identifiant: IDENTIFIANT,
  motDePasse: MDP_BON,
  attestationAge: true,
  acceptationCgu: true,
  consentement: true,
  classementSports: CLASSEMENT,
});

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

function lireVma(corps: unknown): number | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  const profil =
    enregistre.profil !== null && typeof enregistre.profil === "object"
      ? (enregistre.profil as Record<string, unknown>)
      : enregistre;
  const brut = profil.vma ?? profil.VMA;
  if (typeof brut === "number") {
    return brut;
  }
  if (typeof brut === "string") {
    const n = Number(brut.replace(",", "."));
    return Number.isFinite(n) ? n : undefined;
  }
  return undefined;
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

describe("CASE-AUTH-53 — session ouverte conservée pendant le blocage", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let instantCourant: Date;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_BLOCAGE_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    instantCourant = new Date(INSTANT_BLOCAGE_ISO);
    vi.setSystemTime(instantCourant);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  it("test_CASE_AUTH_53_session_ouverte_conservee_pendant_blocage", async () => {
    // Étant donné — seuil et durée lus dans les paramètres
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

    const instantBlocage = new Date(INSTANT_BLOCAGE_ISO);
    const instantConsultation = new Date(
      instantBlocage.getTime() + DECALAGE_CONSULTATION_MINUTES * MINUTE_MS,
    );
    const finBlocage = new Date(
      instantBlocage.getTime() + dureeBlocageMinutes * MINUTE_MS,
    );
    expect(instantConsultation.getTime()).toBeLessThan(finBlocage.getTime());

    // Appareils A (connecté), B et C (sans session)
    const appareilA = creerClientTest(adresse);
    const appareilB = creerClientTest(adresse);
    const appareilC = creerClientTest(adresse);

    avancerHorloge(instantBlocage);

    const inscription = await postJson(
      appareilA,
      CHEMIN_INSCRIPTION,
      CORPS_INSCRIPTION,
    );
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    // S'assurer que A est connecté (inscription peut déjà ouvrir la session)
    let sessionA = await getJson(appareilA, CHEMIN_SESSION);
    if (!estConnecte(sessionA.corps)) {
      const connexionA = await postJson(appareilA, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_BON,
      });
      expect(connexionA.statut).toBeGreaterThanOrEqual(200);
      expect(connexionA.statut).toBeLessThan(300);
      sessionA = await getJson(appareilA, CHEMIN_SESSION);
    }
    expect(estConnecte(sessionA.corps)).toBe(true);

    // VMA 17,3 km/h sur le profil (Données)
    const majProfil = await putJson(appareilA, CHEMIN_PROFIL, {
      vma: VMA_JULIEN,
    });
    expect(majProfil.statut).toBeGreaterThanOrEqual(200);
    expect(majProfil.statut).toBeLessThan(300);

    // B et C sans session
    expect(estConnecte((await getJson(appareilB, CHEMIN_SESSION)).corps)).toBe(
      false,
    );
    expect(estConnecte((await getJson(appareilC, CHEMIN_SESSION)).corps)).toBe(
      false,
    );

    // Quand — 5 connexions échouent sur B à 10h00
    for (let i = 0; i < seuilEchecs; i += 1) {
      const echec = await postJson(appareilB, CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT,
        motDePasse: MDP_ERRONE,
      });
      expect(echec.statut).toBeGreaterThanOrEqual(400);
    }
    expect(estConnecte((await getJson(appareilB, CHEMIN_SESSION)).corps)).toBe(
      false,
    );

    // Alors — A peut consulter le profil à 10h01
    avancerHorloge(instantConsultation);
    const profilAvant = await getJson(appareilA, CHEMIN_PROFIL);
    expect(profilAvant.statut).toBeGreaterThanOrEqual(200);
    expect(profilAvant.statut).toBeLessThan(300);
    expect(lireVma(profilAvant.corps)).toBe(VMA_JULIEN);
    expect(estConnecte((await getJson(appareilA, CHEMIN_SESSION)).corps)).toBe(
      true,
    );

    // Quand — connexion sur C avec le bon mot de passe à 10h01
    const connexionC = await postJson(appareilC, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MDP_BON,
    });
    // Alors — refusée et C n'est pas connecté
    expect(connexionC.statut).toBeGreaterThanOrEqual(400);
    expect(estConnecte((await getJson(appareilC, CHEMIN_SESSION)).corps)).toBe(
      false,
    );

    // Et — A peut encore consulter le profil, sans s'être reconnecté
    const profilApres = await getJson(appareilA, CHEMIN_PROFIL);
    expect(profilApres.statut).toBeGreaterThanOrEqual(200);
    expect(profilApres.statut).toBeLessThan(300);
    expect(lireVma(profilApres.corps)).toBe(VMA_JULIEN);
    expect(estConnecte((await getJson(appareilA, CHEMIN_SESSION)).corps)).toBe(
      true,
    );

    // Résultat attendu — 1 appareil connecté sur 3 (A seul)
    const connectes = [
      estConnecte((await getJson(appareilA, CHEMIN_SESSION)).corps),
      estConnecte((await getJson(appareilB, CHEMIN_SESSION)).corps),
      estConnecte((await getJson(appareilC, CHEMIN_SESSION)).corps),
    ].filter(Boolean).length;
    expect(connectes).toBe(1);
  });
});
