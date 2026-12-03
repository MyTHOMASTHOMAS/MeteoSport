/**
 * CASE-GPX-02 — Aucun fichier sans tracé validé (SPEC-GPX-01 AC-2, REQ-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge` + `GET /api/gpx/telechargement` / `POST /api/gpx/validation`
 * (`SRV-CTL-009`) avec session Julien après recherche (`SRV-CTL-004`).
 * Hors portée : confirmation / rappel alertes (`CASE-GPX-03`), annulation
 * (`CASE-GPX-04`), accès anonyme (registre / `CASE-AUTH-11`), texte exact
 * du message et code HTTP, bouton UI (`ECR-TRAIL-05`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant de préparation aligné sur le jeu GPX (La Réunion). */
const INSTANT_PREPARATION_ISO = "2027-01-15T06:00:00.000+04:00";

/** Compte — Données CASE. */
const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const ID_S1 = "gpx02-sentier-s1";
const ID_S2 = "gpx02-sentier-s2";
const ID_J_POSSESSION = "gpx02-jonction-la-possession";
const ID_J_J1 = "gpx02-jonction-j1";
const ID_J_MAFATE = "gpx02-jonction-mafate";
const ID_CRITERE_RADIER = "gpx02-critere-radier-s2";

/** Trajet choisi S1 puis S2 — Données CASE (positions WGS 84). */
const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };

function geoJsonLineString(points: readonly PointWgs[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
  });
}

function lireMessage(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  if (typeof e.message === "string") {
    return e.message;
  }
  if (typeof e.erreur === "string") {
    return e.erreur;
  }
  return undefined;
}

function lireIssueValidation(corps: unknown): string | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  if (typeof e.issue === "string") {
    return e.issue;
  }
  if (typeof e.statut === "string") {
    return e.statut;
  }
  if (typeof e.resultat === "string") {
    return e.resultat;
  }
  return undefined;
}

function contientTraceValideEnSession(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const e = corps as Record<string, unknown>;
  const candidats = [e.traceValide, e.trace_valide];
  for (const c of candidats) {
    if (c !== null && typeof c === "object") {
      return true;
    }
  }
  return false;
}

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return (
    t.includes("<gpx") ||
    t.includes("<trk") ||
    t.includes("<trkpt") ||
    t.includes("<?xml")
  );
}

describe("CASE-GPX-02 — aucun fichier sans tracé validé", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_PREPARATION_ISO),
    };
    const dependances = await creerDependancesTest({ horloge });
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

  /** Référentiel : trajet choisi S1 puis S2 (Données CASE). */
  async function preparerReferentielS1S2(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'La Possession', $2, $3),
         ($4, 'J1', $5, $6),
         ($7, 'Mafate', $8, $9)`,
      [
        ID_J_POSSESSION,
        PT_POSSESSION.lat,
        PT_POSSESSION.lon,
        ID_J_J1,
        PT_J1.lat,
        PT_J1.lon,
        ID_J_MAFATE,
        PT_MAFATE.lat,
        PT_MAFATE.lon,
      ],
    );

    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
       ) VALUES
         ($1, 'S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
         ($5, 'S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326))`,
      [
        ID_S1,
        ID_J_POSSESSION,
        ID_J_J1,
        geoJsonLineString([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        ID_J_MAFATE,
        geoJsonLineString([PT_J1, PT_S2_M, PT_MAFATE]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3)`,
      [ID_S1, ETAT_SENTIER_OUVERT, INSTANT_PREPARATION_ISO, ID_S2],
    );
  }

  /**
   * S2 désactivé par sa règle « radier submersible » (Données CASE).
   * Tables déduites d'ADR-007 / SRV-LIB-011.
   */
  async function desactiverS2ParRegleRadier(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO criteres_securite_sentiers (
         id, sentier_id, nom, desactive_si_declenche, statut_validation
       ) VALUES ($1, $2, $3, TRUE, 'valide')
       ON CONFLICT DO NOTHING`,
      [ID_CRITERE_RADIER, ID_S2, "radier submersible"],
    );
    await accesBdd.query(
      `INSERT INTO evaluations_criteres_sentiers (
         sentier_id, critere_id, issue, evalue_le
       ) VALUES ($1, $2, 'declenchee', $3)
       ON CONFLICT DO NOTHING`,
      [ID_S2, ID_CRITERE_RADIER, INSTANT_PREPARATION_ISO],
    );
  }

  async function creerEtConnecterJulien(client: ClientTest): Promise<void> {
    const inscription = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_JULIEN.identifiant,
        motDePasse: COMPTE_JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(inscription.status).toBeLessThan(500);

    const connexion = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: COMPTE_JULIEN.identifiant,
        motDePasse: COMPTE_JULIEN.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  async function afficherRecherchePossessionMafate(
    client: ClientTest,
  ): Promise<void> {
    const reponse = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_POSSESSION.lat,
          longitude: PT_POSSESSION.lon,
          libelle: "La Possession",
        },
        arrivee: {
          latitude: PT_MAFATE.lat,
          longitude: PT_MAFATE.lon,
          libelle: "Mafate",
        },
        heureDepart: INSTANT_PREPARATION_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        deniveleAccepte: 1500,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function demanderTelechargement(client: ClientTest): Promise<{
    statut: number;
    texte: string;
    contentDisposition: string | null;
    contentType: string | null;
    corpsJson: unknown | null;
  }> {
    const reponse = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    const contentType = reponse.headers.get("content-type");
    const contentDisposition = reponse.headers.get("content-disposition");
    const texte = await reponse.text();
    let corpsJson: unknown | null = null;
    if ((contentType ?? "").includes("json") || texte.trim().startsWith("{")) {
      try {
        corpsJson = JSON.parse(texte) as unknown;
      } catch {
        corpsJson = null;
      }
    }
    return {
      statut: reponse.status,
      texte,
      contentDisposition,
      contentType,
      corpsJson,
    };
  }

  /**
   * Aucun fichier remis : pas de pièce jointe, pas de contenu GPX,
   * message non vide invitant à valider (texte exact hors CASE).
   */
  function assertAucunFichierAvecMessage(telechargement: {
    texte: string;
    contentDisposition: string | null;
    corpsJson: unknown | null;
  }): void {
    const disposition = (telechargement.contentDisposition ?? "").toLowerCase();
    expect(disposition).not.toContain("attachment");
    expect(estContenuGpx(telechargement.texte)).toBe(false);

    const message =
      telechargement.corpsJson !== null
        ? lireMessage(telechargement.corpsJson)
        : undefined;
    expect(typeof message).toBe("string");
    expect((message as string).length).toBeGreaterThan(0);
  }

  it("test_CASE_GPX_02_aucun_fichier_sans_trace_valide", async () => {
    const client = creerClientTest(adresse);
    await preparerReferentielS1S2();
    await creerEtConnecterJulien(client);

    // -------------------------------------------------------------------------
    // Situation 1 — recherche affichée, aucun tracé validé → pas de fichier
    // -------------------------------------------------------------------------
    await afficherRecherchePossessionMafate(client);

    const telechargement1 = await demanderTelechargement(client);
    assertAucunFichierAvecMessage(telechargement1);

    // -------------------------------------------------------------------------
    // Situation 2 — S2 désactivé ; validation sans confirmation →
    // « confirmation requise » ; téléchargement toujours refusé ; session vide
    // -------------------------------------------------------------------------
    await desactiverS2ParRegleRadier();
    await afficherRecherchePossessionMafate(client);

    const validationSansConfirmation = await client.fetch(
      "/api/gpx/validation",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          type: TYPE_TRAJET_CHOISI,
          // Données CASE : demande sans confirmation
        }),
      },
    );
    expect(validationSansConfirmation.status).toBe(200);
    const corpsValidation = (await validationSansConfirmation.json()) as unknown;
    const issue = lireIssueValidation(corpsValidation) ?? "";
    expect(issue.toLowerCase()).toMatch(/confirmation/);
    // « confirmation requise » ne valide rien
    expect(contientTraceValideEnSession(corpsValidation)).toBe(false);

    const telechargement2 = await demanderTelechargement(client);
    assertAucunFichierAvecMessage(telechargement2);

    // Résultat attendu : 0 fichier / 2, 0 pièce jointe / 2, 2 messages non vides
    expect(estContenuGpx(telechargement1.texte)).toBe(false);
    expect(estContenuGpx(telechargement2.texte)).toBe(false);
    expect(
      (telechargement1.contentDisposition ?? "")
        .toLowerCase()
        .includes("attachment"),
    ).toBe(false);
    expect(
      (telechargement2.contentDisposition ?? "")
        .toLowerCase()
        .includes("attachment"),
    ).toBe(false);
  });
});
