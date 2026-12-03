/**
 * CASE-AUTH-50 — Identifiant non modifiable par l'utilisateur connecté
 * (SPEC-AUTH-01 AC-10).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011) : `creerApplication` + registre des routes
 * (SRV-RTE-010) parcouru sans liste recopiée ; injection d'`identifiant` dans
 * les quatre demandes `/api/moi/…` (SRV-CTL-002 / SRV-CTL-003).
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

/** Instant fixe injecté (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2026-06-15T09:00:00.000+04:00";

/** Données CASE-AUTH-50. */
const IDENTIFIANT = "julien@exemple.re";
const IDENTIFIANT_INJECTE = "nouveau@exemple.re";
const MOT_DE_PASSE = "Sentier-2026";
const NOUVEAU_MOT_DE_PASSE = "Lagon-2027";
const CLASSEMENT_INITIAL = Object.freeze(["trail", "peche"] as const);
const CLASSEMENT_DEMANDE = Object.freeze(["peche", "trail"] as const);
const VMA_PROFIL = 14;

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONSENTEMENT = "/api/moi/consentement";
const CHEMIN_PROFIL = "/api/moi/profil";
const CHEMIN_CLASSEMENT = "/api/moi/classement";
const CHEMIN_MOT_DE_PASSE = "/api/moi/mot-de-passe";

/**
 * Motifs de chemin / description qui signaleraient une fonction de
 * modification d'identifiant (aucune attendue en v1).
 */
const MOTIF_MODIFICATION_IDENTIFIANT =
  /identifiant|e-?mail|adresse[-_ ]?electronique|changer.*compte/i;

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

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

async function compterComptes(accesBdd: AccesBdd): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte`,
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

async function lireIdentifiantEnBase(
  accesBdd: AccesBdd,
  identifiantRecherche: string,
): Promise<string | null> {
  const resultat = await accesBdd.query(
    `SELECT email FROM compte WHERE lower(email) = lower($1)`,
    [identifiantRecherche],
  );
  const ligne = resultat.rows[0];
  return ligne === undefined ? null : String(ligne.email);
}

async function compterParIdentifiant(
  accesBdd: AccesBdd,
  identifiant: string,
): Promise<number> {
  const resultat = await accesBdd.query(
    `SELECT COUNT(*)::int AS total FROM compte WHERE lower(email) = lower($1)`,
    [identifiant],
  );
  const total = resultat.rows[0]?.total;
  return typeof total === "number" ? total : Number(total);
}

/**
 * Routes accessibles à un utilisateur connecté (niveau `utilisateur`)
 * susceptibles de modifier l'identifiant — parcours du registre, sans
 * liste figée recopiée (CASE : « fonctions … accessibles à un utilisateur
 * connecté »).
 */
function routesModificationIdentifiant(
  registre: readonly DefinitionRoute[],
): DefinitionRoute[] {
  return registre.filter((route) => {
    if (route.niveauAcces !== NIVEAU_ACCES_UTILISATEUR) {
      return false;
    }
    const chemin = String(route.chemin ?? "");
    const description = String(route.description ?? "");
    const methode = String(route.methode ?? "").toUpperCase();
    if (!["PUT", "PATCH", "POST"].includes(methode)) {
      return false;
    }
    return (
      MOTIF_MODIFICATION_IDENTIFIANT.test(chemin) ||
      MOTIF_MODIFICATION_IDENTIFIANT.test(description)
    );
  });
}

describe("CASE-AUTH-50 — identifiant non modifiable", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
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
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
  });

  it("test_CASE_AUTH_50_identifiant_non_modifiable", async () => {
    // Alors — aucune fonction du registre ne sert à modifier l'identifiant
    const registre = registreRoutes as readonly DefinitionRoute[];
    expect(Array.isArray(registre)).toBe(true);
    expect(registre.length).toBeGreaterThan(0);
    expect(routesModificationIdentifiant(registre)).toEqual([]);

    // Étant donné — utilisateur connecté (consentement refusé, classement trail/pêche)
    const client = creerClientTest(adresse);
    const inscription = await postJson(client, CHEMIN_INSCRIPTION, {
      identifiant: IDENTIFIANT,
      motDePasse: MOT_DE_PASSE,
      attestationAge: true,
      acceptationCgu: true,
      consentement: false,
      classementSports: CLASSEMENT_INITIAL,
    });
    expect(inscription.statut).toBeGreaterThanOrEqual(200);
    expect(inscription.statut).toBeLessThan(300);
    expect(await lireIdentifiantEnBase(accesBdd, IDENTIFIANT)).toBe(
      IDENTIFIANT,
    );

    // Demande 1 — consentement accordé + identifiant injecté
    await putJson(client, CHEMIN_CONSENTEMENT, {
      consentement: true,
      identifiant: IDENTIFIANT_INJECTE,
    });
    expect(await lireIdentifiantEnBase(accesBdd, IDENTIFIANT)).toBe(
      IDENTIFIANT,
    );
    expect(await compterParIdentifiant(accesBdd, IDENTIFIANT_INJECTE)).toBe(0);

    // Avant le profil — rétablir le consentement accordé (sans injection)
    await putJson(client, CHEMIN_CONSENTEMENT, {
      consentement: true,
    });

    // Demande 2 — profil VMA 14 + identifiant injecté
    await putJson(client, CHEMIN_PROFIL, {
      vma: VMA_PROFIL,
      identifiant: IDENTIFIANT_INJECTE,
    });
    expect(await lireIdentifiantEnBase(accesBdd, IDENTIFIANT)).toBe(
      IDENTIFIANT,
    );
    expect(await compterParIdentifiant(accesBdd, IDENTIFIANT_INJECTE)).toBe(0);

    // Demande 3 — classement 1. pêche, 2. trail + identifiant injecté
    await putJson(client, CHEMIN_CLASSEMENT, {
      classementSports: CLASSEMENT_DEMANDE,
      identifiant: IDENTIFIANT_INJECTE,
    });
    expect(await lireIdentifiantEnBase(accesBdd, IDENTIFIANT)).toBe(
      IDENTIFIANT,
    );
    expect(await compterParIdentifiant(accesBdd, IDENTIFIANT_INJECTE)).toBe(0);

    // Demande 4 — mot de passe + identifiant injecté
    await putJson(client, CHEMIN_MOT_DE_PASSE, {
      motDePasseActuel: MOT_DE_PASSE,
      nouveauMotDePasse: NOUVEAU_MOT_DE_PASSE,
      identifiant: IDENTIFIANT_INJECTE,
    });
    expect(await lireIdentifiantEnBase(accesBdd, IDENTIFIANT)).toBe(
      IDENTIFIANT,
    );
    expect(await compterParIdentifiant(accesBdd, IDENTIFIANT_INJECTE)).toBe(0);

    // Résultat attendu — 1 compte, aucun avec l'identifiant injecté
    expect(await compterComptes(accesBdd)).toBe(1);
    expect(await compterParIdentifiant(accesBdd, IDENTIFIANT_INJECTE)).toBe(0);
  });
});
