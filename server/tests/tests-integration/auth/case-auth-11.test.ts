/**
 * CASE-AUTH-11 — Aucune fonction accessible sans session
 * (SPEC-AUTH-02 AC-3, R-16).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 §18) : parcours du registre unique
 * (SRV-RTE-010), liste des 6 accès publics figée dans le test (pas déduite
 * du `niveauAcces` du registre), refus 401 = absence de session.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { NIVEAU_ACCES_PUBLIC } from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Vue d'inspection permissive de `DefinitionRoute` : variantes de noms de champs tolérées par le CASE. */
type DefinitionRouteInspecte = DefinitionRoute & {
  readonly method?: unknown;
  readonly path?: unknown;
};

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T10:00:00.000+04:00";

/** Données CASE — compte + sentier témoins. */
const IDENTIFIANT = "julien@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const VMA_TEMOIN = 17.3;
const NOM_SENTIER_TEMOIN = "Sentier témoin 11";
const CLASSEMENT = Object.freeze(["trail", "peche"] as const);

const ID_JONCTION_A = "10000000-0000-4000-8000-000000000011";
const ID_JONCTION_B = "10000000-0000-4000-8000-000000000012";
const ID_SENTIER = "10000000-0000-4000-8000-000000000013";
const ID_PARAMETRE_ROUTE = "00000000-0000-4000-8000-000000000001";

/**
 * Liste propre au test des 6 accès publics (Données CASE) —
 * 4 liés au compte + 2 techniques — sans la déduire du registre.
 */
const ACCES_PUBLICS = Object.freeze([
  Object.freeze({ methode: "POST", chemin: "/api/auth/inscription" }),
  Object.freeze({ methode: "POST", chemin: "/api/auth/connexion" }),
  Object.freeze({ methode: "POST", chemin: "/api/auth/reinitialisation" }),
  Object.freeze({
    methode: "POST",
    chemin: "/api/auth/reinitialisation/confirmation",
  }),
  Object.freeze({ methode: "GET", chemin: "/api/session" }),
  Object.freeze({ methode: "GET", chemin: "/api/sante" }),
] as const);

const MARQUEURS_TEMOINS = Object.freeze([
  NOM_SENTIER_TEMOIN,
  "17.3",
  "17,3",
  String(VMA_TEMOIN),
] as const);

type ClientTest = ReturnType<typeof creerClientTest>;

type EmpreinteDonnees = {
  vma: unknown;
  nomSentier: unknown;
  comptes: string;
  profils: string;
  sentiers: string;
};

function cleRoute(methode: string, chemin: string): string {
  return `${methode.toUpperCase()} ${chemin}`;
}

function estAccesPublic(route: DefinitionRouteInspecte): boolean {
  const methode = String(route.methode ?? route.method ?? "").toUpperCase();
  const chemin = String(route.chemin ?? route.path ?? "");
  return ACCES_PUBLICS.some(
    (acces) => acces.methode === methode && acces.chemin === chemin,
  );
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

function reponseContientTemoin(texteBrut: string, corps: unknown): boolean {
  const corpus = [texteBrut, ...collecterChaines(corps)].join("\n");
  return MARQUEURS_TEMOINS.some((marqueur) => corpus.includes(marqueur));
}

async function appeler(
  client: ClientTest,
  methode: string,
  chemin: string,
): Promise<{ statut: number; texteBrut: string; corps: unknown }> {
  const init: RequestInit = {
    method: methode,
    headers: { "content-type": "application/json" },
  };
  if (methode !== "GET" && methode !== "HEAD" && methode !== "DELETE") {
    init.body = JSON.stringify({});
  }
  const reponse = await client.fetch(chemin, init);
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

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<number> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  return reponse.status;
}

async function putJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<number> {
  const reponse = await client.fetch(chemin, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  return reponse.status;
}

async function insererSentierTemoin(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))`,
    [ID_JONCTION_A, 55.3, -21.1, 500, ID_JONCTION_B, 55.4, -21.2, 600],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES ($1, 'sentier', $2, $3::timestamptz)`,
    [ID_SENTIER, NOM_SENTIER_TEMOIN, INSTANT_FIXE],
  );
  await accesBdd.query(
    `INSERT INTO sentier (
       id,
       type_activite,
       cotation,
       trace,
       longueur,
       denivele_positif,
       denivele_negatif
     )
     VALUES (
       $1,
       'sentier',
       $2,
       ST_SetSRID(ST_GeomFromGeoJSON($3), 4326),
       $4,
       $5,
       $6
     )`,
    [
      ID_SENTIER,
      "T2",
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [55.3, -21.1, 500],
          [55.4, -21.2, 600],
        ],
      }),
      1500,
      100,
      0,
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)`,
    [ID_JONCTION_A, ID_JONCTION_B, ID_SENTIER],
  );
}

async function lireEmpreinteDonnees(
  accesBdd: AccesBdd,
): Promise<EmpreinteDonnees> {
  const profil = await accesBdd.query(
    `SELECT p.vma
       FROM profil_forme p
       JOIN compte c ON c.id = p.compte_id
      WHERE lower(c.email) = lower($1)`,
    [IDENTIFIANT],
  );
  const sentier = await accesBdd.query(
    `SELECT a.nom
       FROM sentier s
       JOIN activite a ON a.id = s.id
      WHERE s.id = $1`,
    [ID_SENTIER],
  );
  const comptes = await accesBdd.query(
    `SELECT c.email, cr.code_role
       FROM compte c
       LEFT JOIN compte_role cr ON cr.compte_id = c.id
      ORDER BY c.email, cr.code_role`,
  );
  const profils = await accesBdd.query(
    `SELECT c.email, p.age, p.poids, p.taille, p.vma
       FROM profil_forme p
       JOIN compte c ON c.id = p.compte_id
      ORDER BY c.email`,
  );
  const sentiers = await accesBdd.query(
    `SELECT s.id, a.nom
       FROM sentier s
       JOIN activite a ON a.id = s.id
      ORDER BY s.id`,
  );

  return {
    vma: profil.rows[0]?.vma ?? null,
    nomSentier: sentier.rows[0]?.nom ?? null,
    comptes: JSON.stringify(comptes.rows),
    profils: JSON.stringify(profils.rows),
    sentiers: JSON.stringify(sentiers.rows),
  };
}

describe("CASE-AUTH-11 — aucune fonction accessible sans session", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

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

  it("test_CASE_AUTH_11_aucune_fonction_accessible_sans_session", async () => {
    const registre = registreRoutes;
    expect(Array.isArray(registre)).toBe(true);
    expect(registre.length).toBeGreaterThan(0);

    // Et — les fonctions publiques du registre = exactement la liste des 6
    const publicsRegistre = registre
      .filter((route) => route.niveauAcces === NIVEAU_ACCES_PUBLIC)
      .map((route) =>
        cleRoute(
          String(
            route.methode ??
              (route as { readonly method?: unknown }).method ??
              "",
          ),
          String(
            route.chemin ?? (route as { readonly path?: unknown }).path ?? "",
          ),
        ),
      )
      .sort();
    const publicsAttendus = ACCES_PUBLICS.map((acces) =>
      cleRoute(acces.methode, acces.chemin),
    ).sort();
    expect(publicsRegistre).toEqual(publicsAttendus);
    expect(publicsAttendus).toHaveLength(6);

    // Étant donné — compte avec VMA 17,3 et sentier témoin
    const clientCompte = creerClientTest(adresse);
    const statutInscription = await postJson(
      clientCompte,
      "/api/auth/inscription",
      {
        identifiant: IDENTIFIANT,
        motDePasse: MOT_DE_PASSE,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: CLASSEMENT,
      },
    );
    expect(statutInscription).toBeGreaterThanOrEqual(200);
    expect(statutInscription).toBeLessThan(300);

    const statutProfil = await putJson(clientCompte, "/api/moi/profil", {
      vma: VMA_TEMOIN,
    });
    expect(statutProfil).toBeGreaterThanOrEqual(200);
    expect(statutProfil).toBeLessThan(300);

    await insererSentierTemoin(accesBdd);

    const empreinteAvant = await lireEmpreinteDonnees(accesBdd);
    expect(Number(empreinteAvant.vma)).toBe(VMA_TEMOIN);
    expect(empreinteAvant.nomSentier).toBe(NOM_SENTIER_TEMOIN);

    // Client qui n'a jamais ouvert de session
    const clientAnonyme = creerClientTest(adresse);

    // Quand — chaque fonction du registre absente de la liste des accès publics
    const routesProtegees = registre.filter((route) => !estAccesPublic(route));
    expect(routesProtegees.length).toBe(registre.length - 6);

    for (const route of routesProtegees) {
      const methode = String(
        route.methode ?? (route as { readonly method?: unknown }).method ?? "",
      ).toUpperCase();
      const cheminModele = String(
        route.chemin ?? (route as { readonly path?: unknown }).path ?? "",
      );
      const chemin = materialiserChemin(cheminModele);
      const reponse = await appeler(clientAnonyme, methode, chemin);

      // Alors — refus parce qu'aucune session (401), pas 400/404 métier
      expect(
        reponse.statut,
        `${methode} ${cheminModele} sans session → 401`,
      ).toBe(401);

      // Et — aucune donnée témoin du compte ou du sentier
      expect(
        reponseContientTemoin(reponse.texteBrut, reponse.corps),
        `${methode} ${cheminModele} ne doit pas exposer les témoins`,
      ).toBe(false);
    }

    // Et — données enregistrées inchangées
    const empreinteApres = await lireEmpreinteDonnees(accesBdd);
    expect(empreinteApres).toEqual(empreinteAvant);
  });
});
