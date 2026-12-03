/**
 * CASE-AUTH-14 — Session expirée : accès refusé, données des comptes séparées
 * (SPEC-AUTH-02 AC-6, R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 §6) : durée d'inactivité fixée / lue dans
 * les paramètres du test ; expiration simulée via colonne `expire` (helper)
 * + `vi.setSystemTime` — sans supprimer la session ni attendre réellement.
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
import { alignerExpirationSessions } from "../../helpers/aligner-expiration-sessions.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Dernière activité A et B (Données CASE). */
const INSTANT_CONNEXION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Durée d'inactivité fixée par les paramètres du test (7 jours). */
const DUREE_INACTIVITE_JOURS = 7;
const MINUTE_MS = 60_000;
const JOUR_MS = 24 * 60 * MINUTE_MS;

const IDENTIFIANT_JULIEN = "julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const VMA_JULIEN = 17.3;

const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Lagon-2027";
const VMA_SARAH = 12.6;

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";

const MARQUEURS_JULIEN = Object.freeze([
  IDENTIFIANT_JULIEN,
  "17.3",
  "17,3",
  String(VMA_JULIEN),
] as const);

const MARQUEURS_SARAH = Object.freeze([
  IDENTIFIANT_SARAH,
  "12.6",
  "12,6",
  String(VMA_SARAH),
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
  ecrire?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
  definir?: (cle: string, valeur: unknown) => Promise<unknown> | unknown;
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
  if (typeof session.authentifie === "boolean") {
    return session.authentifie;
  }
  return false;
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    acc.push(String(valeur));
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (valeur !== null && typeof valeur === "object") {
    for (const entree of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(entree, acc);
    }
  }
  return acc;
}

function corpsContientMarqueurs(
  texteBrut: string,
  corps: unknown,
  marqueurs: readonly string[],
): boolean {
  const corpus = [texteBrut, ...collecterChaines(corps)].join("\n");
  return marqueurs.some((marqueur) => corpus.includes(marqueur));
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
  const brut = profil.vma;
  if (typeof brut === "number" && Number.isFinite(brut)) {
    return brut;
  }
  if (typeof brut === "string" && brut.trim().length > 0) {
    const parse = Number(brut.replace(",", "."));
    return Number.isFinite(parse) ? parse : undefined;
  }
  return undefined;
}

async function parseJson(
  reponse: Response,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  const texteBrut = await reponse.text();
  let corps: unknown = null;
  if (texteBrut.length > 0) {
    try {
      corps = JSON.parse(texteBrut) as unknown;
    } catch {
      corps = texteBrut;
    }
  }
  return { statut: reponse.status, texteBrut, corps };
}

async function getJson(
  client: ClientTest,
  chemin: string,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  return parseJson(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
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
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  return parseJson(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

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

async function lireDureeInactiviteMs(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  dependances: Record<string, unknown>,
): Promise<number> {
  const cles = Object.freeze([
    "duree_inactivite_session_jours",
    "session.duree_inactivite_jours",
    "auth.duree_inactivite_jours",
    "session.maxAge_jours",
    "duree_inactivite_session_ms",
    "session.duree_inactivite_ms",
  ]);

  const candidats: unknown[] = [
    dependances.dureeInactiviteSessionMs,
    dependances.dureeInactiviteSessionJours,
    (dependances.configSession as { dureeInactiviteJours?: unknown } | undefined)
      ?.dureeInactiviteJours,
    (dependances.configSession as { maxAgeMs?: unknown } | undefined)?.maxAgeMs,
  ];

  if (serviceParametres) {
    const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
    if (lecteur) {
      for (const cle of cles) {
        candidats.push(await lecteur.call(serviceParametres, cle));
      }
    }
  }

  for (const cle of cles) {
    try {
      const resultat = await accesBdd.query(
        `SELECT valeur FROM parametres WHERE cle = $1 OR code = $1 OR nom = $1 LIMIT 1`,
        [cle],
      );
      candidats.push(resultat.rows[0]?.valeur);
    } catch {
      // table absente en phase rouge : on continue sur les autres sources
    }
  }

  for (const brut of candidats) {
    if (brut === null || brut === undefined) {
      continue;
    }
    const objet =
      typeof brut === "object" && brut !== null && "valeur" in (brut as object)
        ? (brut as { valeur: unknown }).valeur
        : brut;
    const nombre =
      typeof objet === "number"
        ? objet
        : typeof objet === "string"
          ? Number(objet)
          : Number.NaN;
    if (!Number.isFinite(nombre) || nombre <= 0) {
      continue;
    }
    // Valeurs en jours (typiquement 7) vs millisecondes déjà converties
    if (nombre <= 366) {
      return nombre * JOUR_MS;
    }
    return nombre;
  }

  throw new Error(
    "durée d'inactivité de session introuvable dans les paramètres du test",
  );
}

describe("CASE-AUTH-14 — session expirée refusée sans donnée autre compte", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let instantCourant: Date;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;
  let dependances: Record<string, unknown>;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_CONNEXION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };

    dependances = (await creerDependancesTest({
      horloge,
      dureeInactiviteSessionJours: DUREE_INACTIVITE_JOURS,
      configSession: Object.freeze({
        dureeInactiviteJours: DUREE_INACTIVITE_JOURS,
      }),
    })) as Record<string, unknown>;

    accesBdd = dependances.accesBdd as AccesBdd;
    serviceParametres = dependances.serviceParametres as
      | ServiceParametresTest
      | undefined;

    // Fixe aussi via le service de paramètres si exposé
    const ecrivain = serviceParametres?.ecrire ?? serviceParametres?.definir;
    if (ecrivain && serviceParametres) {
      await ecrivain.call(
        serviceParametres,
        "duree_inactivite_session_jours",
        DUREE_INACTIVITE_JOURS,
      );
    }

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
    instantCourant = new Date(INSTANT_CONNEXION_ISO);
    vi.setSystemTime(instantCourant);
    await reinitialiserBaseTest(accesBdd);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

  it("test_CASE_AUTH_14_session_expiree_refusee_sans_donnee_autre_compte", async () => {
    // Étant donné — durée d'inactivité fixée / lue (7 jours)
    const dureeMs = await lireDureeInactiviteMs(
      serviceParametres,
      accesBdd,
      dependances,
    );
    expect(dureeMs).toBe(DUREE_INACTIVITE_JOURS * JOUR_MS);
    expect(dureeMs / MINUTE_MS).toBe(10_080);

    const instantConnexion = new Date(INSTANT_CONNEXION_ISO);
    const instantA = new Date(instantConnexion.getTime() + dureeMs - MINUTE_MS);
    const instantB = new Date(instantConnexion.getTime() + dureeMs + MINUTE_MS);
    // Contrôle des dates CASE (22/01/2027 09:59 et 10:01 La Réunion)
    expect(instantA.toISOString()).toBe(
      new Date("2027-01-22T09:59:00.000+04:00").toISOString(),
    );
    expect(instantB.toISOString()).toBe(
      new Date("2027-01-22T10:01:00.000+04:00").toISOString(),
    );

    // Comptes Julien et Sarah avec VMA témoins
    const clientJulienSetup = creerClientTest(adresse);
    const inscriptionJulien = await postJson(
      clientJulienSetup,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_JULIEN),
    );
    expect(inscriptionJulien.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionJulien.statut).toBeLessThan(300);
    expect(
      (await putJson(clientJulienSetup, CHEMIN_PROFIL, { vma: VMA_JULIEN }))
        .statut,
    ).toBeLessThan(300);

    const clientSarahSetup = creerClientTest(adresse);
    const inscriptionSarah = await postJson(
      clientSarahSetup,
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(inscriptionSarah.statut).toBeGreaterThanOrEqual(200);
    expect(inscriptionSarah.statut).toBeLessThan(300);
    expect(
      (await putJson(clientSarahSetup, CHEMIN_PROFIL, { vma: VMA_SARAH })).statut,
    ).toBeLessThan(300);

    // Julien connecté sur A et B à T0 — aucune activité ensuite avant vérif
    const clientA = creerClientTest(adresse);
    const clientB = creerClientTest(adresse);

    expect(
      (
        await postJson(clientA, CHEMIN_CONNEXION, {
          identifiant: IDENTIFIANT_JULIEN,
          motDePasse: MDP_JULIEN,
        })
      ).statut,
    ).toBe(200);
    expect(
      (
        await postJson(clientB, CHEMIN_CONNEXION, {
          identifiant: IDENTIFIANT_JULIEN,
          motDePasse: MDP_JULIEN,
        })
      ).statut,
    ).toBe(200);

    // Aligne expire = dernière activité + durée (ADR-011 §6) — pas de DELETE
    await alignerExpirationSessions(accesBdd, {
      maintenant: horloge.maintenant(),
      dureeMs,
    });

    // Quand — A demande le profil 1 minute avant l'échéance
    avancerHorloge(instantA);
    const profilA = await getJson(clientA, CHEMIN_PROFIL);
    expect(profilA.statut).toBe(200);
    expect(lireVma(profilA.corps)).toBe(VMA_JULIEN);

    // Quand — B demande le profil 1 minute après l'échéance
    avancerHorloge(instantB);
    const profilBExpire = await getJson(clientB, CHEMIN_PROFIL);

    // Alors — refus session invalide (401), pas 400/404
    expect(profilBExpire.statut).toBe(401);
    expect(
      corpsContientMarqueurs(
        profilBExpire.texteBrut,
        profilBExpire.corps,
        MARQUEURS_JULIEN,
      ),
    ).toBe(false);
    expect(
      corpsContientMarqueurs(
        profilBExpire.texteBrut,
        profilBExpire.corps,
        MARQUEURS_SARAH,
      ),
    ).toBe(false);

    // Et — B n'est plus connecté
    const sessionB = await getJson(clientB, CHEMIN_SESSION);
    expect(sessionB.statut).toBe(200);
    expect(estConnecte(sessionB.corps)).toBe(false);

    // Quand — Sarah se connecte sur le même client B (ancien cookie conservé jusqu'à la connexion)
    const connexionSarah = await postJson(clientB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT_SARAH,
      motDePasse: MDP_SARAH,
    });
    expect(connexionSarah.statut).toBe(200);

    const profilSarah = await getJson(clientB, CHEMIN_PROFIL);
    expect(profilSarah.statut).toBe(200);
    expect(lireVma(profilSarah.corps)).toBe(VMA_SARAH);
    expect(
      corpsContientMarqueurs(
        profilSarah.texteBrut,
        profilSarah.corps,
        MARQUEURS_JULIEN,
      ),
    ).toBe(false);
  });
});
