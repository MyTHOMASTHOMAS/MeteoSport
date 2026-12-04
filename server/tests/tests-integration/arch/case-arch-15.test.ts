/**
 * CASE-ARCH-15 — Normalisation et neutralité sécuritaire des réponses d'erreur
 * HTTP API `{ message }` (SPEC-ARCH-04 AC-3, ADR-004, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Imports applicatifs selon signatures (Double DAG) :
 * - `creerApplication` ← `server/src/app.ts` (SRV-ROOT-002, `signature-server-src.md`)
 * - middlewares exercés : SRV-MDW-006 validation Zod `400`, SRV-MDW-003 accès
 *   `401`/`403`, SRV-MDW-008 not-found `404`, SRV-MDW-009 error-handler `500`
 *   (`signature-server-controllers.md`)
 * - rôles ← `@meteosport/shared/constants/role.constants` (SHD-CST-003,
 *   `signature-shared.md`)
 * - format `{ message }` ← SHD-SCH-001
 * Helpers hors inventaire : `creerClientTest`, `creerDependancesTest`,
 * `reinitialiserBaseTest` ← `server/tests/helpers/`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Instant fixe (Horloge de test, ADR-011 point 6). */
const INSTANT_FIXE = "2027-01-15T06:00:00.000Z";

const COMPTE_ORDINAIRE = Object.freeze({
  identifiant: "ordinaire.arch15@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Motifs de fuite interdits (Données CASE). */
const MOTIFS_FUITE = Object.freeze({
  stackError: /Error:/,
  stackAt: /\n\s+at\s+/,
  sqlSelect: /\bSELECT\b/i,
  sqlInsert: /\bINSERT\b/i,
  sqlPg: /\bpg\b/i,
  cheminAbsoluUnix: /(?:^|[\s"'`(])\/(?:home|app|var|usr|opt|tmp)\//,
  cheminAbsoluWin: /[A-Za-z]:\\/,
  argon2: /\$argon2id\$/,
});

/** Résultat attendu calculé à la main (CASE-ARCH-15). */
const RESULTAT_ATTENDU = Object.freeze({
  reponsesConformesPourcent: 100,
  fuitesTechniquesOuSensibles: 0,
});


type ReponseErreur = {
  statut: number;
  corpsTexte: string;
  corpsJson: unknown;
  contentType: string | null;
};

function estMessageSeulNonVide(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object" || Array.isArray(corps)) {
    return false;
  }
  const enregistre = corps as Record<string, unknown>;
  const cles = Object.keys(enregistre);
  if (cles.length !== 1 || cles[0] !== "message") {
    return false;
  }
  const message = enregistre.message;
  return typeof message === "string" && message.trim().length > 0;
}

function compterFuites(texte: string): number {
  let fuites = 0;
  for (const motif of Object.values(MOTIFS_FUITE)) {
    if (motif.test(texte)) {
      fuites += 1;
    }
  }
  if (texte.includes(COMPTE_ORDINAIRE.motDePasse)) {
    fuites += 1;
  }
  return fuites;
}

describe("CASE-ARCH-15 — normalisation et neutralité des erreurs HTTP", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let queryOrigine: AccesBdd["query"];
  let horloge: Horloge;
  let forcerRejetAsync: boolean;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE),
    };
    const dependances = await creerDependancesTest({ horloge });
    accesBdd = dependances.accesBdd as AccesBdd;
    queryOrigine = accesBdd.query.bind(accesBdd);
    forcerRejetAsync = false;

    // Double instrumenté : rejet async avec pile + SQL pour exercer le 500
    // (Express 5 propage la promesse rejetée vers SRV-MDW-009).
    (accesBdd as { query: AccesBdd["query"] }).query = async (
      texte: string,
      valeurs?: readonly unknown[],
    ) => {
      if (forcerRejetAsync) {
        const erreur = new Error(
          "SELECT * FROM compte WHERE email = $1 — /app/server/src/libs/db/pg-pool.lib.ts",
        );
        erreur.stack =
          "Error: SELECT * FROM compte WHERE email = $1\n" +
          "    at Object.query (/app/server/src/libs/db/pg-pool.lib.ts:42:11)\n" +
          "    at processTicksAndRejections (node:internal/process/task_queues:95:5)";
        throw erreur;
      }
      return queryOrigine(texte, valeurs);
    };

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
    forcerRejetAsync = false;
    await reinitialiserBaseTest(accesBdd);
  });

  async function lireReponseErreur(
    client: ReturnType<typeof creerClientTest>,
    chemin: string,
    init?: RequestInit,
  ): Promise<ReponseErreur> {
    const reponse = await client.fetch(chemin, init);
    const corpsTexte = await reponse.text();
    let corpsJson: unknown = null;
    try {
      corpsJson = JSON.parse(corpsTexte) as unknown;
    } catch {
      corpsJson = null;
    }
    return {
      statut: reponse.status,
      corpsTexte,
      corpsJson,
      contentType: reponse.headers.get("content-type"),
    };
  }

  async function inscrireCompte(
    client: ReturnType<typeof creerClientTest>,
  ): Promise<void> {
    // Préparation hors assertions métier CASE (messages AUTH → CASE-AUTH-*).
    await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_ORDINAIRE.identifiant,
        motDePasse: COMPTE_ORDINAIRE.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail"],
      }),
    });
  }

  async function connecterCompte(
    client: ReturnType<typeof creerClientTest>,
  ): Promise<void> {
    await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_ORDINAIRE.identifiant,
        motDePasse: COMPTE_ORDINAIRE.motDePasse,
      }),
    });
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

  it("test_CASE_ARCH_15_http_error_normalization_and_neutrality", async () => {
    const reponsesErreur: ReponseErreur[] = [];

    // --- 400 : payload Zod invalide (SRV-MDW-006) ---
    const client400 = creerClientTest(adresse);
    const erreur400 = await lireReponseErreur(
      client400,
      "/api/auth/inscription",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ identifiant: 123 }),
      },
    );
    expect(erreur400.statut).toBe(400);
    reponsesErreur.push(erreur400);

    // --- 401 : session absente sur route protégée (SRV-MDW-003) ---
    const client401 = creerClientTest(adresse);
    const erreur401 = await lireReponseErreur(client401, "/api/admin/alertes", {
      method: "GET",
    });
    expect(erreur401.statut).toBe(401);
    reponsesErreur.push(erreur401);

    // --- 403 : utilisateur authentifié sans rôle admin (SRV-MDW-003) ---
    const client403 = creerClientTest(adresse);
    await inscrireCompte(client403);
    await attribuerRole(COMPTE_ORDINAIRE.identifiant, ROLE_UTILISATEUR);
    await connecterCompte(client403);
    const erreur403 = await lireReponseErreur(client403, "/api/admin/alertes", {
      method: "GET",
    });
    expect(erreur403.statut).toBe(403);
    reponsesErreur.push(erreur403);

    // --- 404 : route /api/* inexistante (SRV-MDW-008) ---
    const client404 = creerClientTest(adresse);
    const erreur404 = await lireReponseErreur(client404, "/api/inconnue", {
      method: "GET",
    });
    expect(erreur404.statut).toBe(404);
    reponsesErreur.push(erreur404);

    // --- 500 : promesse rejetée / exception async (SRV-MDW-009, Express 5) ---
    // Compte déjà créé au scénario 403 ; on élève le rôle puis on force le rejet BDD.
    const client500 = creerClientTest(adresse);
    await attribuerRole(COMPTE_ORDINAIRE.identifiant, ROLE_ADMINISTRATEUR);
    await connecterCompte(client500);
    forcerRejetAsync = true;
    const erreur500 = await lireReponseErreur(client500, "/api/admin/alertes", {
      method: "GET",
    });
    forcerRejetAsync = false;
    expect(erreur500.statut).toBe(500);
    // Pas de HTML Express par défaut (revue CASE)
    expect(erreur500.contentType ?? "").toMatch(/json/i);
    expect(erreur500.corpsTexte.trim().startsWith("<")).toBe(false);
    reponsesErreur.push(erreur500);

    // --- Résultat attendu : 100 % conformes { message } ; 0 fuite ---
    let conformes = 0;
    let fuitesTotales = 0;

    for (const reponse of reponsesErreur) {
      expect(reponse.statut).toBeGreaterThanOrEqual(400);
      expect(reponse.statut).toBeLessThan(600);

      if (estMessageSeulNonVide(reponse.corpsJson)) {
        conformes += 1;
      }

      fuitesTotales += compterFuites(reponse.corpsTexte);
      fuitesTotales += compterFuites(reponse.contentType ?? "");
    }

    const pourcentConformes = (conformes / reponsesErreur.length) * 100;
    expect(pourcentConformes).toBe(RESULTAT_ATTENDU.reponsesConformesPourcent);
    expect(fuitesTotales).toBe(RESULTAT_ATTENDU.fuitesTechniquesOuSensibles);

    // Couverture des scénarios Données (400, 401/403, 404, 500)
    expect(reponsesErreur.map((r) => r.statut).sort((a, b) => a - b)).toEqual([
      400, 401, 403, 404, 500,
    ]);
  });
});
