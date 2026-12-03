/**
 * CASE-AUTH-10 — Même refus de connexion pour les trois causes
 * (SPEC-AUTH-02 AC-2, REQ-015, REQ-114).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication`, horloge injectée,
 * seuil/durée lus dans les paramètres (point 20) — une seule tentative
 * par cause, depuis trois clients sans session.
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
 * Horloge CASE : 15/01/2027 à 10h00 heure de La Réunion (UTC+4), fixe
 * → 0 minute écoulée depuis le blocage < 15 minutes.
 */
const INSTANT_REUNION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const IDENTIFIANT_JULIEN = "julien@exemple.re";
const MDP_JULIEN = "Sentier-2026";
const IDENTIFIANT_SARAH = "sarah@exemple.re";
const MDP_SARAH = "Lagon-2027";
const IDENTIFIANT_INCONNU = "inconnu@exemple.re";
const MDP_ERRONE = "Mauvais-2026";

const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

/** Essais de connexion — une ligne = une cause (Données / Gherkin). */
const ESSAIS = Object.freeze([
  Object.freeze({
    cause: "identifiant inconnu",
    identifiant: IDENTIFIANT_INCONNU,
    motDePasse: MDP_JULIEN,
  }),
  Object.freeze({
    cause: "mot de passe erroné",
    identifiant: IDENTIFIANT_JULIEN,
    motDePasse: MDP_ERRONE,
  }),
  Object.freeze({
    cause: "compte bloqué",
    identifiant: IDENTIFIANT_SARAH,
    motDePasse: MDP_SARAH,
  }),
] as const);

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_SESSION = "/api/session";

/** En-têtes qui varient à chaque réponse (exclus de la comparaison). */
const ENTETES_VARIABLES = Object.freeze(
  new Set([
    "date",
    "date:",
    "content-length",
    "transfer-encoding",
    "connection",
    "keep-alive",
  ]),
);

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ServiceParametresTest = {
  lire: (cle: string) => Promise<unknown> | unknown;
  obtenir?: (cle: string) => Promise<unknown> | unknown;
};

type ReponseHttp = {
  statut: number;
  corps: unknown;
  texteBrut: string;
  entetes: Map<string, string>;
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

function lireMessage(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return typeof corps === "string" ? corps : "";
  }
  const enregistre = corps as Record<string, unknown>;
  const message = enregistre.message;
  return typeof message === "string" ? message : "";
}

function normaliserEntetes(reponse: Response): Map<string, string> {
  const entetes = new Map<string, string>();
  reponse.headers.forEach((valeur, cle) => {
    const cleNorm = cle.toLowerCase();
    if (ENTETES_VARIABLES.has(cleNorm)) {
      return;
    }
    entetes.set(cleNorm, valeur);
  });
  return entetes;
}

function entetesIdentiques(
  a: Map<string, string>,
  b: Map<string, string>,
): boolean {
  if (a.size !== b.size) {
    return false;
  }
  for (const [cle, valeur] of a) {
    if (b.get(cle) !== valeur) {
      return false;
    }
  }
  return true;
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
): Promise<ReponseHttp> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texteBrut = await reponse.text();
  let parse: unknown = null;
  if (texteBrut.length > 0) {
    try {
      parse = JSON.parse(texteBrut) as unknown;
    } catch {
      parse = texteBrut;
    }
  }
  return {
    statut: reponse.status,
    corps: parse,
    texteBrut,
    entetes: normaliserEntetes(reponse),
  };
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
      const brut = await lecteur.call(serviceParametres, cle);
      const nombre =
        typeof brut === "number"
          ? brut
          : typeof brut === "string"
            ? Number(brut)
            : typeof brut === "object" &&
                brut !== null &&
                "valeur" in (brut as object)
              ? Number((brut as { valeur: unknown }).valeur)
              : Number.NaN;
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
    const valeur = resultat.rows[0]?.valeur;
    const nombre =
      typeof valeur === "number"
        ? valeur
        : typeof valeur === "string"
          ? Number(valeur)
          : Number.NaN;
    if (Number.isFinite(nombre)) {
      return nombre;
    }
  }

  throw new Error(`paramètre introuvable parmi : ${cles.join(", ")}`);
}

describe("CASE-AUTH-10 — même message pour trois causes de refus", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_REUNION_ISO),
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

  it("test_CASE_AUTH_10_meme_message_pour_trois_causes_de_refus", async () => {
    // Étant donné — seuil / durée lus dans les paramètres (pas en dur)
    const seuilEchecs = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      Object.freeze([
        "seuil_echecs_connexion",
        "auth.seuil_echecs",
        "connexion.seuil_echecs",
        "lockout.max_failures",
      ]),
    );
    const dureeBlocageMinutes = await lireParametreNumerique(
      serviceParametres,
      accesBdd,
      Object.freeze([
        "duree_blocage_minutes",
        "auth.duree_blocage_minutes",
        "connexion.duree_blocage_minutes",
        "lockout.duration_minutes",
      ]),
    );
    expect(seuilEchecs).toBe(5);
    expect(dureeBlocageMinutes).toBe(15);

    // Compte non bloqué Julien (0 échec)
    const creationJulien = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_JULIEN, MDP_JULIEN),
    );
    expect(creationJulien.statut).toBeGreaterThanOrEqual(200);
    expect(creationJulien.statut).toBeLessThan(300);

    // Compte Sarah, puis bloqué par de vrais échecs (seuil paramétré)
    const creationSarah = await postJson(
      creerClientTest(adresse),
      CHEMIN_INSCRIPTION,
      corpsInscription(IDENTIFIANT_SARAH, MDP_SARAH),
    );
    expect(creationSarah.statut).toBeGreaterThanOrEqual(200);
    expect(creationSarah.statut).toBeLessThan(300);

    for (let i = 0; i < seuilEchecs; i += 1) {
      const echec = await postJson(creerClientTest(adresse), CHEMIN_CONNEXION, {
        identifiant: IDENTIFIANT_SARAH,
        motDePasse: MDP_ERRONE,
      });
      expect(echec.statut).not.toBe(200);
    }

    // Quand — une seule tentative par cause, trois appareils sans session
    const clients = ESSAIS.map(() => creerClientTest(adresse));
    const reponses: ReponseHttp[] = [];

    for (let i = 0; i < ESSAIS.length; i += 1) {
      const essai = ESSAIS[i]!;
      const client = clients[i]!;
      const sessionAvant = await getJson(client, CHEMIN_SESSION);
      expect(sessionAvant.statut).toBe(200);
      expect(estConnecte(sessionAvant.corps)).toBe(false);

      reponses.push(
        await postJson(client, CHEMIN_CONNEXION, {
          identifiant: essai.identifiant,
          motDePasse: essai.motDePasse,
        }),
      );
    }

    // Alors — trois refus, une seule réponse commune (code + corps + en-têtes stables)
    const reference = reponses[0]!;
    expect(reference.statut).not.toBe(200);
    expect(lireMessage(reference.corps).length).toBeGreaterThan(0);

    for (let i = 1; i < reponses.length; i += 1) {
      const autre = reponses[i]!;
      expect(autre.statut, `statut cause « ${ESSAIS[i]!.cause} »`).toBe(
        reference.statut,
      );
      expect(autre.texteBrut, `corps brut cause « ${ESSAIS[i]!.cause} »`).toBe(
        reference.texteBrut,
      );
      expect(autre.corps, `corps JSON cause « ${ESSAIS[i]!.cause} »`).toEqual(
        reference.corps,
      );
      expect(
        entetesIdentiques(reference.entetes, autre.entetes),
        `en-têtes (hors variables) cause « ${ESSAIS[i]!.cause} »`,
      ).toBe(true);
    }

    // Et — aucun des trois appareils n'est connecté
    for (let i = 0; i < clients.length; i += 1) {
      const sessionApres = await getJson(clients[i]!, CHEMIN_SESSION);
      expect(sessionApres.statut).toBe(200);
      expect(
        estConnecte(sessionApres.corps),
        `session après refus « ${ESSAIS[i]!.cause} »`,
      ).toBe(false);
    }
  });
});
