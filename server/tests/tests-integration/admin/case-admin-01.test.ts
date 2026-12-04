/**
 * CASE-ADMIN-01 — Contrôle d'accès administrateur (R-16, REQ-106) et borne
 * fonctionnelle de l'espace d'administration (REQ-023 p.2) — SPEC-ADMIN-01
 * AC-1..AC-5.
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 18) : `creerApplication` + registre
 * unique `SRV-RTE-010` / routes `SRV-RTE-008` ; contrôle `SRV-MDW-003` ;
 * rôles `SHD-CST-003`. Hors portée : cloisonnement RGPD (`CASE-AUTH-40`),
 * `/api/admin/parametres` (`CASE-ARCH-16`/`17`), métier forçage/alertes
 * (`CASE-ADMIN-02`/`03`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  NIVEAU_ACCES_ADMINISTRATEUR,
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";
const ID_RESSOURCE = "00000000-0000-4000-8000-000000000001";

const COMPTE_ORDINAIRE = Object.freeze({
  identifiant: "ordinaire.admin01@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.admin01@exemple.re",
  motDePasse: "Mafate-2025",
});

/** Six couples méthode/chemin CDC (section Données du CASE). */
const COUPLES_CDC_ADMIN = Object.freeze([
  Object.freeze({ methode: "PUT", chemin: "/api/admin/sentiers/:id/forcage" }),
  Object.freeze({
    methode: "DELETE",
    chemin: "/api/admin/sentiers/:id/forcage",
  }),
  Object.freeze({ methode: "GET", chemin: "/api/admin/alertes" }),
  Object.freeze({ methode: "POST", chemin: "/api/admin/alertes" }),
  Object.freeze({ methode: "PUT", chemin: "/api/admin/alertes/:id" }),
  Object.freeze({ methode: "DELETE", chemin: "/api/admin/alertes/:id" }),
]);

const SEGMENTS_HORS_PERIMETRE_CDC = Object.freeze([
  "critere",
  "criteres",
  "panel",
  "pilote",
  "import",
  "referentiel",
  "referentiels",
]);

const PREMIERS_SEGMENTS_ADMIN_AUTORISES = Object.freeze([
  "sentiers",
  "alertes",
  "parametres",
]);

function routesAdministrateurDuRegistre(): DefinitionRoute[] {
  return registreRoutes.filter(
    (route) => route.niveauAcces === NIVEAU_ACCES_ADMINISTRATEUR,
  );
}

function materialiserChemin(chemin: string): string {
  return chemin.replace(/:id\b/g, ID_RESSOURCE);
}

function segmentsDuChemin(chemin: string): string[] {
  return chemin
    .toLowerCase()
    .split(/[/_-]/)
    .filter((segment) => segment.length > 0 && !segment.startsWith(":"));
}

function assertCorpsMessageSeul(corps: unknown): void {
  expect(corps).toEqual({ message: expect.any(String) as unknown });
  const enregistre = corps as { message: string };
  expect(Object.keys(enregistre)).toEqual(["message"]);
  expect(enregistre.message.length).toBeGreaterThan(0);
}

/** Accès accordé = pas de refus d'auth (401/403) ; 4xx métier (400/404) restent hors CASE. */
function assertAccesAdministrateur(statut: number): void {
  expect(statut).not.toBe(401);
  expect(statut).not.toBe(403);
  expect(statut).toBeLessThan(500);
}

describe("CASE-ADMIN-01 — accès espace et périmètre administrateur", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: {
    query: (texte: string, valeurs?: readonly unknown[]) => Promise<unknown>;
  };
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd;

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

  async function creerCompte(
    client: ReturnType<typeof creerClientTest>,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ReturnType<typeof creerClientTest>,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRole(
    identifiant: string,
    role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
  ): Promise<void> {
    if (role === ROLE_ADMINISTRATEUR) {
      await accesBdd.query(
        `INSERT INTO compte_role (compte_id, code_role)
         SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
         ON CONFLICT DO NOTHING`,
        [ROLE_ADMINISTRATEUR, identifiant],
      );
      return;
    }
    await accesBdd.query(
      `DELETE FROM compte_role
        WHERE compte_id = (SELECT id FROM compte WHERE lower(email) = lower($1))
          AND code_role = $2`,
      [identifiant, ROLE_ADMINISTRATEUR],
    );
    await accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, 'pratiquant' FROM compte WHERE lower(email) = lower($1)
       ON CONFLICT DO NOTHING`,
      [identifiant],
    );
  }

  it("test_CASE_ADMIN_01_acces_espace_et_perimetre_administrateur", async () => {
    // Revue pt 4 — toute route /api/admin… est de niveau administrateur
    const routesPrefixAdmin = registreRoutes.filter((route) =>
      route.chemin.startsWith("/api/admin"),
    );
    for (const route of routesPrefixAdmin) {
      expect(route.niveauAcces).toBe(NIVEAU_ACCES_ADMINISTRATEUR);
    }

    const routesAdmin = routesAdministrateurDuRegistre();

    // Six couples CDC de la section Données présents dans le registre admin
    for (const couple of COUPLES_CDC_ADMIN) {
      expect(
        routesAdmin.some(
          (route) =>
            route.methode === couple.methode && route.chemin === couple.chemin,
        ),
      ).toBe(true);
    }

    const clientAnonyme = creerClientTest(adresse);
    const clientOrdinaire = creerClientTest(adresse);
    const clientAdmin = creerClientTest(adresse);

    await creerCompte(clientOrdinaire, COMPTE_ORDINAIRE);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await attribuerRole(COMPTE_ORDINAIRE.identifiant, ROLE_UTILISATEUR);

    await connecter(clientOrdinaire, COMPTE_ORDINAIRE);
    await connecter(clientAdmin, COMPTE_ADMIN);

    for (const route of routesAdmin) {
      const chemin = materialiserChemin(route.chemin);
      const init: RequestInit = {
        method: route.methode,
        headers: { "content-type": "application/json" },
      };
      if (route.methode !== "GET" && route.methode !== "DELETE") {
        init.body = JSON.stringify({});
      }

      // AC-5 — visiteur non authentifié → 401 + { message } seul + Clear-Site-Data
      const reponseAnonyme = await clientAnonyme.fetch(chemin, init);
      expect(reponseAnonyme.status).toBe(401);
      assertCorpsMessageSeul(await reponseAnonyme.json());
      expect(reponseAnonyme.headers.get("Clear-Site-Data")).toBe('"cache"');

      // AC-2 — utilisateur ordinaire → 403 + { message } seul
      const reponseOrdinaire = await clientOrdinaire.fetch(chemin, init);
      expect(reponseOrdinaire.status).toBe(403);
      assertCorpsMessageSeul(await reponseOrdinaire.json());

      // AC-1 — administrateur authentifié accède (pas 401/403 ni 5xx ; 400/404 métier hors CASE)
      const reponseAdmin = await clientAdmin.fetch(chemin, init);
      assertAccesAdministrateur(reponseAdmin.status);
    }

    // Transition de rôle : retrait immédiat sans déconnexion (ADR-004)
    const routeTemoin = routesAdmin.find(
      (route) =>
        route.methode === "GET" && route.chemin === "/api/admin/alertes",
    )!;
    const cheminTemoin = materialiserChemin(routeTemoin.chemin);
    const initTemoin: RequestInit = {
      method: routeTemoin.methode,
      headers: { "content-type": "application/json" },
    };

    const reponseAvantRetrait = await clientAdmin.fetch(
      cheminTemoin,
      initTemoin,
    );
    assertAccesAdministrateur(reponseAvantRetrait.status);

    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_UTILISATEUR);

    const reponseApresRetrait = await clientAdmin.fetch(
      cheminTemoin,
      initTemoin,
    );
    expect(reponseApresRetrait.status).toBe(403);
    assertCorpsMessageSeul(await reponseApresRetrait.json());

    // AC-3, AC-4 — pas de route critères panel / import REF ;
    // aucune /api/admin/* hors sentiers|alertes (sauf /api/admin/parametres)
    const routesAdminHorsPerimetre = routesPrefixAdmin.filter((route) => {
      const segments = segmentsDuChemin(route.chemin);
      return SEGMENTS_HORS_PERIMETRE_CDC.some((interdit) =>
        segments.includes(interdit),
      );
    });
    expect(routesAdminHorsPerimetre).toEqual([]);

    for (const route of routesPrefixAdmin) {
      const reste = route.chemin.slice("/api/admin".length);
      const premierSegment = reste
        .split("/")
        .filter((segment) => segment.length > 0)[0];
      expect(PREMIERS_SEGMENTS_ADMIN_AUTORISES).toContain(premierSegment);
    }
  });
});
