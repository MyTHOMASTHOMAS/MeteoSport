/**
 * CASE-AUTH-12 — Aucun accès aux fonctions internes après déconnexion
 * (SPEC-AUTH-02 AC-4, REQ-015, R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : deux clients = deux appareils ;
 * copie du cookie de A avant déconnexion ; parcours des routes de niveau
 * `utilisateur` du registre (SRV-RTE-010) avec l'ancien cookie.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { NIVEAU_ACCES_UTILISATEUR } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const VMA_TEMOIN = 17.3;
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);
const ID_PARAMETRE_ROUTE = "00000000-0000-4000-8000-000000000001";

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_DECONNEXION = "/api/auth/deconnexion";
const CHEMIN_SESSION = "/api/session";
const CHEMIN_PROFIL = "/api/moi/profil";

const MARQUEURS_VMA = Object.freeze([
  "17.3",
  "17,3",
  String(VMA_TEMOIN),
] as const);

type ClientTest = ReturnType<typeof creerClientTest>;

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

function materialiserChemin(chemin: string): string {
  return chemin
    .replace(/:id\b/g, ID_PARAMETRE_ROUTE)
    .replace(/:[A-Za-z_][A-Za-z0-9_]*/g, ID_PARAMETRE_ROUTE);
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

function reponseContientVma(texteBrut: string, corps: unknown): boolean {
  const corpus = [texteBrut, ...collecterChaines(corps)].join("\n");
  return MARQUEURS_VMA.some((marqueur) => corpus.includes(marqueur));
}

/**
 * Extrait le cookie de session renvoyé par l'API (Set-Cookie),
 * ou celui conservé par le client de test (ADR-011).
 */
function extraireCookieSession(reponse: Response, client: ClientTest): string {
  const depuisEnTete: string[] = [];
  const getSetCookie = (
    reponse.headers as Headers & { getSetCookie?: () => string[] }
  ).getSetCookie;
  if (typeof getSetCookie === "function") {
    depuisEnTete.push(...getSetCookie.call(reponse.headers));
  }
  const unique = reponse.headers.get("set-cookie");
  if (unique) {
    depuisEnTete.push(unique);
  }

  for (const brut of depuisEnTete) {
    const paire = brut.split(";")[0]?.trim();
    if (paire && paire.includes("=")) {
      return paire;
    }
  }

  const etendu = client as ClientTest & {
    cookie?: string;
    cookieSession?: string;
    obtenirCookie?: () => string | null | undefined;
    lireCookieSession?: () => string | null | undefined;
  };
  const depuisClient =
    (typeof etendu.obtenirCookie === "function"
      ? etendu.obtenirCookie()
      : undefined) ??
    (typeof etendu.lireCookieSession === "function"
      ? etendu.lireCookieSession()
      : undefined) ??
    etendu.cookieSession ??
    etendu.cookie;

  if (typeof depuisClient === "string" && depuisClient.length > 0) {
    return depuisClient.includes("=")
      ? depuisClient.split(";")[0]!.trim()
      : depuisClient;
  }

  throw new Error(
    "cookie de session de l'appareil A introuvable (Set-Cookie / client de test)",
  );
}

async function parseReponse(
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
  return parseReponse(await client.fetch(chemin, { method: "GET" }));
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{
  statut: number;
  texteBrut: string;
  corps: unknown;
  reponse: Response;
}> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const parse = await parseReponse(reponse);
  return { ...parse, reponse };
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  return parseReponse(
    await client.fetch(chemin, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    }),
  );
}

/**
 * Présente l'ancien cookie sans passer par le jar du client A (effacé à la déconnexion).
 * L'en-tête `Origin` est celui de l'application : la requête est légitime côté
 * CSRF, seul l'état de la session peut motiver le refus.
 */
async function fetchAvecAncienCookie(
  adresse: string,
  origineApplication: string,
  cookie: string,
  methode: string,
  chemin: string,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  const headers = new Headers({
    cookie,
    origin: origineApplication,
  });
  const init: RequestInit = { method: methode, headers };
  if (methode !== "GET" && methode !== "HEAD" && methode !== "DELETE") {
    headers.set("content-type", "application/json");
    init.body = JSON.stringify({});
  }
  const reponse = await fetch(new URL(chemin, adresse), init);
  return parseReponse(reponse);
}

function routesNiveauUtilisateur(
  registre: readonly DefinitionRoute[],
): DefinitionRoute[] {
  return registre.filter(
    (route) => route.niveauAcces === NIVEAU_ACCES_UTILISATEUR,
  );
}

describe("CASE-AUTH-12 — aucun accès interne après déconnexion", () => {
  let adresse: string;
  let origineApplication: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;
    origineApplication = dependances.configValidee.reglages.origineApplication;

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

  it("test_CASE_AUTH_12_aucun_acces_interne_apres_deconnexion", async () => {
    const registre = registreRoutes;
    const routesUtilisateur = routesNiveauUtilisateur(registre);
    expect(routesUtilisateur.length).toBeGreaterThan(0);

    // Étant donné — Julien connecté sur l'appareil A (inscription)
    const clientA = creerClientTest(adresse);
    const inscription = await postJson(clientA, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: CLASSEMENT,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);

    const profilA = await putJson(clientA, CHEMIN_PROFIL, { vma: VMA_TEMOIN });
    expect(profilA.statut).toBeGreaterThanOrEqual(200);
    expect(profilA.statut).toBeLessThan(300);

    // Appareil B — seconde session
    const clientB = creerClientTest(adresse);
    const connexionB = await postJson(clientB, CHEMIN_CONNEXION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
    });
    expect(connexionB.statut).toBe(200);

    // Consultation du profil acceptée sur les deux appareils
    const lectureA = await getJson(clientA, CHEMIN_PROFIL);
    expect(lectureA.statut).toBe(200);
    expect(reponseContientVma(lectureA.texteBrut, lectureA.corps)).toBe(true);

    const lectureBAvant = await getJson(clientB, CHEMIN_PROFIL);
    expect(lectureBAvant.statut).toBe(200);
    expect(
      reponseContientVma(lectureBAvant.texteBrut, lectureBAvant.corps),
    ).toBe(true);

    // Copie du cookie de A avant déconnexion
    const sessionA = await clientA.fetch(CHEMIN_SESSION, { method: "GET" });
    const cookieA = extraireCookieSession(sessionA, clientA);
    expect(cookieA.length).toBeGreaterThan(0);

    // Quand — déconnexion sur l'appareil A
    const deconnexion = await postJson(clientA, CHEMIN_DECONNEXION, {});
    expect(deconnexion.statut).toBeGreaterThanOrEqual(200);
    expect(deconnexion.statut).toBeLessThan(300);

    // Alors — A n'est plus connecté
    const sessionApresA = await getJson(clientA, CHEMIN_SESSION);
    expect(sessionApresA.statut).toBe(200);
    expect(estConnecte(sessionApresA.corps)).toBe(false);

    // Quand — ancien cookie de A présenté à chaque fonction niveau utilisateur
    for (const route of routesUtilisateur) {
      const methode = String(
        route.methode ?? (route as { readonly method?: unknown }).method ?? "",
      ).toUpperCase();
      const cheminModele = String(
        route.chemin ?? (route as { readonly path?: unknown }).path ?? "",
      );
      const chemin = materialiserChemin(cheminModele);
      const reponse = await fetchAvecAncienCookie(
        adresse,
        origineApplication,
        cookieA,
        methode,
        chemin,
      );

      // Alors — refus parce que la session n'est plus valide (401, pas 400/404)
      expect(
        reponse.statut,
        `${methode} ${cheminModele} avec ancien cookie → 401`,
      ).toBe(401);

      // Et — aucune réponse ne contient la VMA
      expect(
        reponseContientVma(reponse.texteBrut, reponse.corps),
        `${methode} ${cheminModele} ne doit pas exposer la VMA`,
      ).toBe(false);
    }

    // Et — B peut toujours consulter le profil
    const lectureBApres = await getJson(clientB, CHEMIN_PROFIL);
    expect(lectureBApres.statut).toBe(200);
    expect(
      reponseContientVma(lectureBApres.texteBrut, lectureBApres.corps),
    ).toBe(true);

    const sessionB = await getJson(clientB, CHEMIN_SESSION);
    expect(sessionB.statut).toBe(200);
    expect(estConnecte(sessionB.corps)).toBe(true);
  });
});
