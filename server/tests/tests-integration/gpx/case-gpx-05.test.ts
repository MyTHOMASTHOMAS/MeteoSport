/**
 * CASE-GPX-05 — Un parcours proche se valide comme un trajet choisi
 * (SPEC-GPX-01 AC-5, SPEC-TRAIL-03, cas limites 4 et 12).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge` ; recherche `SRV-CTL-004` (parcours proche obtenu, non fabriqué) ;
 * validation / téléchargement `SRV-CTL-009`.
 * Hors portée : construction parcours proche (`TRAIL`), affichage « aucun
 * itinéraire », contenu du rappel (`CASE-GPX-03`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

/** Instant de test (aligné jeux GPX, La Réunion). */
const INSTANT_ISO = "2027-01-15T06:00:00.000+04:00";

/** Compte — Données CASE. */
const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Critère de distance — Données CASE : 8 km au plus. */
const DISTANCE_MAX_KM = 8;
/** Longueur du parcours proche — Données CASE : 9,2 km. */
const DISTANCE_PARCOURS_PROCHE_KM = 9.2;

const ID_S5 = "gpx05-sentier-s5";
const ID_S7 = "gpx05-sentier-s7";
const ID_J_BRULE = "gpx05-jonction-le-brule";
const ID_J_MILIEU = "gpx05-jonction-milieu";
const ID_J_ARRIVEE = "gpx05-jonction-arrivee";
const ID_CRITERE_S7 = "gpx05-critere-securite-s7";

/** Le Brûlé + géométrie S5 puis S7 (repères pour le fichier téléchargé). */
const PT_BRULE = Object.freeze({ lon: 55.4250, lat: -20.9800 });
const PT_S5_M = Object.freeze({ lon: 55.4300, lat: -20.9850 });
const PT_MILIEU = Object.freeze({ lon: 55.4350, lat: -20.9900 });
const PT_S7_M = Object.freeze({ lon: 55.4400, lat: -20.9930 });
const PT_ARRIVEE = Object.freeze({ lon: 55.4450, lat: -20.9960 });

const TOLERANCE_COORD = 1e-5;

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

function extrairePointsTraceGpx(xml: string): PointWgs[] {
  const points: PointWgs[] = [];
  const motif =
    /<trkpt\b[^>]*\blat="([^"]+)"[^>]*\blon="([^"]+)"|<trkpt\b[^>]*\blon="([^"]+)"[^>]*\blat="([^"]+)"/gi;
  let m: RegExpExecArray | null;
  while ((m = motif.exec(xml)) !== null) {
    if (m[1] !== undefined && m[2] !== undefined) {
      points.push({ lat: Number(m[1]), lon: Number(m[2]) });
    } else if (m[3] !== undefined && m[4] !== undefined) {
      points.push({ lat: Number(m[4]), lon: Number(m[3]) });
    }
  }
  return points;
}

function contientRepere(
  points: readonly PointWgs[],
  repere: PointWgs,
): boolean {
  return points.some(
    (p) =>
      Math.abs(p.lat - repere.lat) < TOLERANCE_COORD &&
      Math.abs(p.lon - repere.lon) < TOLERANCE_COORD,
  );
}

function lireIssue(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["issue", "statut", "resultat"] as const) {
    if (typeof e[cle] === "string") {
      return e[cle] as string;
    }
  }
  return "";
}

function lireTraceValide(corps: unknown): Record<string, unknown> | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["traceValide", "trace_valide"] as const) {
    const t = e[cle];
    if (t !== null && typeof t === "object" && !Array.isArray(t)) {
      return t as Record<string, unknown>;
    }
  }
  return undefined;
}

function lireTypeTrace(trace: Record<string, unknown> | undefined): string {
  if (!trace) {
    return "";
  }
  if (typeof trace.type === "string") {
    return trace.type;
  }
  if (typeof trace.typeTrace === "string") {
    return trace.typeTrace;
  }
  return "";
}

function estConfirmationRequise(issue: string): boolean {
  return /confirmation/i.test(issue);
}

function estValide(issue: string): boolean {
  return /valid/i.test(issue) && !estConfirmationRequise(issue);
}

function estRefuse(issue: string): boolean {
  return /refus|reject|interdit|impossible/i.test(issue);
}

function contientRecalcul(corps: unknown): boolean {
  const texte = JSON.stringify(corps ?? {}).toLocaleLowerCase("fr-FR");
  return (
    texte.includes("recalcul") ||
    texte.includes("recalcule") ||
    texte.includes('"trajetconseille"') ||
    texte.includes("trajet_conseille")
  );
}

/**
 * Extrait la description du parcours proche renvoyée par la recherche
 * (non fabriquée par le test — revue CASE).
 */
function extraireDescriptionParcoursProche(
  corpsRecherche: unknown,
): Record<string, unknown> {
  if (corpsRecherche === null || typeof corpsRecherche !== "object") {
    throw new Error("réponse recherche invalide");
  }
  const e = corpsRecherche as Record<string, unknown>;
  const candidats = [
    e.parcoursProche,
    e.parcours_proche,
    e.proche,
    (e.itineraire as Record<string, unknown> | undefined)?.parcoursProche,
  ];
  for (const c of candidats) {
    if (c !== null && typeof c === "object" && !Array.isArray(c)) {
      return c as Record<string, unknown>;
    }
  }
  // Liste éventuelle
  const liste = e.parcoursProches ?? e.propositions;
  if (Array.isArray(liste) && liste.length > 0 && typeof liste[0] === "object") {
    return liste[0] as Record<string, unknown>;
  }
  throw new Error("parcours proche absent de la réponse recherche");
}

describe("CASE-GPX-05 — parcours proche validé comme trajet choisi", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_ISO),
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

  /**
   * Référentiel : S5 puis S7 (~9,2 km), aucun itinéraire ≤ 8 km.
   * Tables déduites d'ADR-002 / ADR-007 / SRV-LIB-011.
   */
  async function preparerReferentielParcoursProche(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'Le Brûlé', $2, $3),
         ($4, 'Milieu', $5, $6),
         ($7, 'Arrivée', $8, $9)`,
      [
        ID_J_BRULE,
        PT_BRULE.lat,
        PT_BRULE.lon,
        ID_J_MILIEU,
        PT_MILIEU.lat,
        PT_MILIEU.lon,
        ID_J_ARRIVEE,
        PT_ARRIVEE.lat,
        PT_ARRIVEE.lon,
      ],
    );

    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie, longueur_m
       ) VALUES
         ($1, 'S5', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $5),
         ($6, 'S7', $3, $7, ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), $9)`,
      [
        ID_S5,
        ID_J_BRULE,
        ID_J_MILIEU,
        geoJsonLineString([PT_BRULE, PT_S5_M, PT_MILIEU]),
        Math.round((DISTANCE_PARCOURS_PROCHE_KM * 1000) / 2),
        ID_S7,
        ID_J_ARRIVEE,
        geoJsonLineString([PT_MILIEU, PT_S7_M, PT_ARRIVEE]),
        Math.round((DISTANCE_PARCOURS_PROCHE_KM * 1000) / 2),
      ],
    );

    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3)`,
      [ID_S5, ETAT_SENTIER_OUVERT, INSTANT_ISO, ID_S7],
    );
  }

  async function desactiverS7ParRegleSecurite(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO criteres_securite_sentiers (
         id, sentier_id, nom, desactive_si_declenche, statut_validation
       ) VALUES ($1, $2, $3, TRUE, 'valide')
       ON CONFLICT DO NOTHING`,
      [ID_CRITERE_S7, ID_S7, "regle de securite"],
    );
    await accesBdd.query(
      `INSERT INTO evaluations_criteres_sentiers (
         sentier_id, critere_id, issue, evalue_le
       ) VALUES ($1, $2, 'declenchee', $3)
       ON CONFLICT DO NOTHING`,
      [ID_S7, ID_CRITERE_S7, INSTANT_ISO],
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

  /** Recherche départ Le Brûlé limitée à 8 km — Données / Gherkin. */
  async function rechercherDepuisLeBrule(
    client: ClientTest,
  ): Promise<unknown> {
    const reponse = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_BRULE.lat,
          longitude: PT_BRULE.lon,
          libelle: "Le Brûlé",
        },
        arrivee: null,
        heureDepart: INSTANT_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        distanceMaxKm: DISTANCE_MAX_KM,
        deniveleAccepte: 1500,
      }),
    });
    expect(reponse.status).toBe(200);
    return reponse.json();
  }

  /**
   * Troisième recherche : aucun itinéraire ni parcours proche
   * (référentiel vidé / critères impossibles).
   */
  async function rechercherSansParcoursProche(
    client: ClientTest,
  ): Promise<unknown> {
    await accesBdd.query(`DELETE FROM evaluations_criteres_sentiers`);
    await accesBdd.query(`DELETE FROM criteres_securite_sentiers`);
    await accesBdd.query(`DELETE FROM etats_sources_sentiers`);
    await accesBdd.query(`DELETE FROM sentiers`);
    await accesBdd.query(`DELETE FROM jonctions`);

    const reponse = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_BRULE.lat,
          longitude: PT_BRULE.lon,
          libelle: "Le Brûlé",
        },
        arrivee: null,
        heureDepart: INSTANT_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        distanceMaxKm: DISTANCE_MAX_KM,
        deniveleAccepte: 1500,
      }),
    });
    expect(reponse.status).toBeLessThan(500);
    return reponse.json();
  }

  async function valider(
    client: ClientTest,
    corps: Record<string, unknown>,
  ): Promise<unknown> {
    const reponse = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    expect(reponse.status).toBe(200);
    return reponse.json();
  }

  it("test_CASE_GPX_05_parcours_proche_valide_comme_trajet_choisi", async () => {
    const client = creerClientTest(adresse);
    await preparerReferentielParcoursProche();
    await creerEtConnecterJulien(client);

    // -------------------------------------------------------------------------
    // Situation 1 — parcours proche affiché (S5 puis S7, 9,2 km), favorable
    // -------------------------------------------------------------------------
    const corpsRecherche1 = await rechercherDepuisLeBrule(client);
    const descriptionParcoursProche =
      extraireDescriptionParcoursProche(corpsRecherche1);

    const validation1 = await valider(client, {
      type: TYPE_PARCOURS_PROCHE,
    });
    const issue1 = lireIssue(validation1);
    expect(estValide(issue1)).toBe(true);

    const trace1 = lireTraceValide(validation1);
    expect(trace1).toBeDefined();
    // Type du tracé validé = parcours proche (Résultat attendu)
    expect(lireTypeTrace(trace1)).toBe(TYPE_PARCOURS_PROCHE);

    const telechargement1 = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    expect(telechargement1.status).toBe(200);
    const xml1 = await telechargement1.text();
    const points1 = extrairePointsTraceGpx(xml1);
    // Fichier suit S5 puis S7 (repères milieux)
    expect(contientRepere(points1, PT_S5_M)).toBe(true);
    expect(contientRepere(points1, PT_S7_M)).toBe(true);

    // -------------------------------------------------------------------------
    // Situation 2 — S7 désactivé : confirmation comme trajet choisi, pas recalcul
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielParcoursProche();
    await desactiverS7ParRegleSecurite();

    const client2 = creerClientTest(adresse);
    await creerEtConnecterJulien(client2);
    await rechercherDepuisLeBrule(client2);

    const validationSansConfirmation = await valider(client2, {
      type: TYPE_PARCOURS_PROCHE,
    });
    const issueSans = lireIssue(validationSansConfirmation);
    expect(estConfirmationRequise(issueSans)).toBe(true);
    expect(lireTraceValide(validationSansConfirmation)).toBeUndefined();
    // Pas de refus + recalcul (traitement trajet conseillé — CASE-GPX-06)
    expect(contientRecalcul(validationSansConfirmation)).toBe(false);
    expect(estRefuse(issueSans)).toBe(false);

    const validationConfirmee = await valider(client2, {
      type: TYPE_PARCOURS_PROCHE,
      confirmation: true,
    });
    expect(estValide(lireIssue(validationConfirmee))).toBe(true);
    expect(lireTypeTrace(lireTraceValide(validationConfirmee))).toBe(
      TYPE_PARCOURS_PROCHE,
    );
    expect(contientRecalcul(validationConfirmee)).toBe(false);

    // -------------------------------------------------------------------------
    // Situation 3 — recherche sans parcours proche ; reprise description sit. 1
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    const client3 = creerClientTest(adresse);
    await creerEtConnecterJulien(client3);
    await rechercherSansParcoursProche(client3);

    const validationAbsente = await valider(client3, {
      type: TYPE_PARCOURS_PROCHE,
      // Description du parcours proche de la situation 1 (hors dernière recherche)
      trace: descriptionParcoursProche,
      description: descriptionParcoursProche,
      parcoursProche: descriptionParcoursProche,
    });
    const issue3 = lireIssue(validationAbsente);
    expect(estRefuse(issue3) || !estValide(issue3)).toBe(true);
    expect(lireTraceValide(validationAbsente)).toBeUndefined();
    expect(estValide(issue3)).toBe(false);
  });
});
