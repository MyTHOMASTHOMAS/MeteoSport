/**
 * CASE-GPX-01 — Un seul tracé validé à la fois, trajet choisi ou trajet conseillé
 * (SPEC-GPX-01 AC-1, REQ-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14, 16) : `creerApplication` +
 * `Horloge` injectée + routes `POST /api/gpx/validation` et
 * `GET /api/gpx/telechargement` (`SRV-CTL-009`) avec session Julien.
 * Hors portée : confirmation elle-même (`CASE-GPX-03`), annulation
 * (`CASE-GPX-04`), forme aller-retour dans le fichier (`CASE-GPX-08`),
 * fidélité point par point (`CASE-GPX-07`), affichage UI.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Heure de préparation — Données CASE : 15/01/2027 à 06h00 (La Réunion). */
const INSTANT_PREPARATION_ISO = "2027-01-15T06:00:00.000+04:00";

/** Compte — Données CASE. */
const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Plafond de points — Données CASE (lu dans les paramètres, jamais en dur métier). */
const CLE_PLAFOND_POINTS_GPX = "gpx.plafond_points";
const PLAFOND_POINTS = 500;

function uuidTest(cle: string): string {
  const graines = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const;
  const hex = graines
    .map((graine, idx) => {
      let acc: number = graine;
      for (let i = 0; i < cle.length; i += 1) {
        acc ^= cle.charCodeAt(i) + idx * 131;
        acc = Math.imul(acc, 0x01000193);
      }
      acc ^= acc >>> 16;
      acc = Math.imul(acc, 0x85ebca6b);
      acc ^= acc >>> 13;
      return (acc >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
  const v = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${v}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_S1 = uuidTest("gpx01-sentier-s1");
const ID_S2 = uuidTest("gpx01-sentier-s2");
const ID_S3 = uuidTest("gpx01-sentier-s3");
const ID_S5 = uuidTest("gpx01-sentier-s5");

const ID_J_J1 = uuidTest("gpx01-jonction-j1");
const ID_J_MAFATE = uuidTest("gpx01-jonction-mafate");

const ID_PARCOURS_LPM = uuidTest("gpx01-parcours-lpm");
const ID_PARCOURS_CONSEILLE = uuidTest("gpx01-parcours-lpm-s3");
const ID_PARCOURS_RE = uuidTest("gpx01-parcours-re");
const ID_CRITERE_RADIER = uuidTest("gpx01-critere-radier-s2");

const ZONE_SECTEUR = "gpx01-zone-secteur";
const ZONE_CRITERE_S2 = "gpx01-zone-radier-s2";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T06:00:00.000+04:00",
  "2027-01-15T07:00:00.000+04:00",
  "2027-01-15T08:00:00.000+04:00",
  "2027-01-15T09:00:00.000+04:00",
]);

const GEOJSON_EMPRISE_REUNION = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.2, -21.4],
        [55.85, -21.4],
        [55.85, -20.85],
        [55.2, -20.85],
        [55.2, -21.4],
      ],
    ],
  ],
});

/**
 * Positions WGS 84 (lon, lat, alt) — Données CASE (3 pts S1/S2/S3, 4 pts S5).
 * Repères `S2-m` et `S3-m` distincts pour reconnaître le tracé exporté
 * par coordonnées (revue CASE), pas par un nom.
 */
const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355, alt: 150 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
/** Point repère S2-m (milieu S2). */
const PT_S2_M = Object.freeze({ lon: 55.358, lat: -20.945, alt: 250 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });
/** Point repère S3-m (milieu S3, autre versant). */
const PT_S3_M = Object.freeze({ lon: 55.352, lat: -20.955, alt: 250 });
const PT_BRULE = Object.freeze({ lon: 55.425, lat: -20.98, alt: 200 });
const PT_S5_P2 = Object.freeze({ lon: 55.43, lat: -20.985, alt: 300 });
const PT_S5_P3 = Object.freeze({ lon: 55.435, lat: -20.99, alt: 400 });
const PT_ROCHE = Object.freeze({ lon: 55.44, lat: -20.995, alt: 500 });

const TOLERANCE_COORD = 1e-5;

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };
type PointWgsZ = PointWgs & { readonly alt: number };

function geoJsonLineStringZ(points: readonly PointWgsZ[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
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

function lireTraceValide(corps: unknown): Record<string, unknown> | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  const candidats = [e.traceValide, e.trace_valide, e.tracéValidé, e];
  for (const c of candidats) {
    if (c !== null && typeof c === "object" && !Array.isArray(c)) {
      const t = c as Record<string, unknown>;
      if (
        typeof t.type === "string" ||
        typeof t.typeTrace === "string" ||
        typeof t.typeSortie === "string" ||
        typeof t.allerRetour === "boolean"
      ) {
        return t;
      }
    }
  }
  return undefined;
}

function lireTypeTrace(trace: Record<string, unknown>): string | undefined {
  if (typeof trace.type === "string") {
    return trace.type;
  }
  if (typeof trace.typeTrace === "string") {
    return trace.typeTrace;
  }
  return undefined;
}

function estAllerRetour(trace: Record<string, unknown>): boolean {
  if (trace.allerRetour === true) {
    return true;
  }
  if (trace.typeSortie === TYPE_SORTIE_ALLER_RETOUR) {
    return true;
  }
  if (
    trace.typeSortie === "aller-retour" ||
    trace.typeSortie === "aller_retour"
  ) {
    return true;
  }
  return false;
}

describe("CASE-GPX-01 — un seul tracé validé, choisi ou conseillé", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_PREPARATION_ISO),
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

  async function fixerPlafondPoints(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO parametre (cle, domaine, valeur, unite, libelle)
       VALUES ($1, 'GPX', $2::jsonb, 'points', 'Plafond de points GPX')
       ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
      [CLE_PLAFOND_POINTS_GPX, JSON.stringify(PLAFOND_POINTS)],
    );
  }

  async function assurerSourcesBase(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ($1, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test'),
         ($2, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', '10000 appels/j', 'CC BY 4.0', 'Source test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_ETATS_SENTIERS, SOURCE_METEO],
    );
  }

  async function insererSerieMeteoZone(
    zoneId: string,
    pluieMm: number,
  ): Promise<void> {
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', $3, $4, $5::timestamptz),
           ($1, $2::timestamptz, 'vent', 10, $4, $5::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $4, $5::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $4, $5::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
           SET valeur = EXCLUDED.valeur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [zoneId, creneau, pluieMm, SOURCE_METEO, INSTANT_PREPARATION_ISO],
      );
    }
    const finHistMs = new Date(INSTANT_PREPARATION_ISO).getTime();
    for (let k = 1; k <= 48; k += 1) {
      const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [zoneId, creneauHist, SOURCE_METEO, INSTANT_PREPARATION_ISO],
      );
    }
  }

  /**
   * Référentiel CASE : S1/S2/S3 (Possession→Mafate) + S5 (Roche Écrite),
   * géométries PostGIS (ADR-002 / SRV-LIB-011).
   */
  async function preparerReferentielPossessionMafate(): Promise<void> {
    await assurerSourcesBase();

    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur GPX 01', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $4::timestamptz),
         ($2, 'sentier', 'S2', $4::timestamptz),
         ($3, 'sentier', 'S3', $4::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S3, INSTANT_PREPARATION_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0),
         ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 2800, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        geoJsonLineStringZ([PT_J1, PT_S2_M, PT_MAFATE]),
        ID_S3,
        geoJsonLineStringZ([PT_J1, PT_S3_M, PT_MAFATE]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_J_J1,
        PT_J1.lon,
        PT_J1.lat,
        PT_J1.alt,
        ID_J_MAFATE,
        PT_MAFATE.lon,
        PT_MAFATE.lat,
        PT_MAFATE.alt,
      ],
    );

    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES
         ($1, $3),
         ($1, $4),
         ($1, $5),
         ($2, $4),
         ($2, $5)
       ON CONFLICT DO NOTHING`,
      [ID_J_J1, ID_J_MAFATE, ID_S1, ID_S2, ID_S3],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES
         ($1, 'La Possession → Mafate'),
         ($2, 'La Possession → Mafate (S3)')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_LPM, ID_PARCOURS_CONSEILLE],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES
         ($1, 1, $3),
         ($1, 2, $4),
         ($2, 1, $3),
         ($2, 2, $5)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_LPM, ID_PARCOURS_CONSEILLE, ID_S1, ID_S2, ID_S3],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $4, $5, $6::timestamptz),
         ($2, $4, $5, $6::timestamptz),
         ($3, $4, $5, $6::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        ID_S3,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_PREPARATION_ISO,
      ],
    );
  }

  async function preparerReferentielRocheEcrite(): Promise<void> {
    await assurerSourcesBase();

    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur GPX 01', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'S5', $2::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S5, INSTANT_PREPARATION_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES (
         $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2400, 300, 0
       ) ON CONFLICT (id) DO NOTHING`,
      [ID_S5, geoJsonLineStringZ([PT_BRULE, PT_S5_P2, PT_S5_P3, PT_ROCHE])],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES ($1, 'Roche Écrite')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_RE],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES ($1, 1, $2)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_RE, ID_S5],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S5,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_PREPARATION_ISO,
      ],
    );
  }

  /**
   * S2 désactivé par sa règle « radier submersible » (Données / Gherkin).
   * Le critère déclenché rend S2 indisponible pour le trajet conseillé.
   */
  async function desactiverS2ParRegleRadier(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur radier S2', 'secteur_altitude', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 3000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_CRITERE_S2, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_CRITERE_S2, 50);

    await accesBdd.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_CRITERE_RADIER,
        ID_S2,
        "radier submersible",
        JSON.stringify({
          donnee: "pluie",
          agregation: "valeur_a_heure_passage",
          operateur: ">",
          seuil: 10,
          unite: "mm",
          resultat: "desactive",
        }),
        ZONE_CRITERE_S2,
      ],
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

  async function rechercherPossessionMafate(
    client: ClientTest,
  ): Promise<unknown> {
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
    return reponse.json();
  }

  async function demanderTrajetConseille(client: ClientTest): Promise<unknown> {
    const reponse = await client.fetch("/api/trail/trajet-conseille", {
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
    return reponse.json();
  }

  async function rechercherRocheEcriteAllerRetour(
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
        arrivee: {
          latitude: PT_ROCHE.lat,
          longitude: PT_ROCHE.lon,
          libelle: "Roche Écrite",
        },
        heureDepart: INSTANT_PREPARATION_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        deniveleAccepte: 1500,
      }),
    });
    expect(reponse.status).toBe(200);
    return reponse.json();
  }

  async function validerTrace(
    client: ClientTest,
    corps: { type: string; confirmation?: boolean },
  ): Promise<{ statut: number; corps: unknown }> {
    const reponse = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    return { statut: reponse.status, corps: await reponse.json() };
  }

  async function telechargerGpx(
    client: ClientTest,
  ): Promise<{ statut: number; texte: string; contentType: string | null }> {
    const reponse = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    const texte = await reponse.text();
    return {
      statut: reponse.status,
      texte,
      contentType: reponse.headers.get("content-type"),
    };
  }

  it("test_CASE_GPX_01_un_seul_trace_valide_choisi_ou_conseille", async () => {
    await fixerPlafondPoints();
    const client = creerClientTest(adresse);
    await creerEtConnecterJulien(client);

    // -------------------------------------------------------------------------
    // Situation 1 — trajet choisi S1 puis S2, aucun trajet conseillé
    // -------------------------------------------------------------------------
    await preparerReferentielPossessionMafate();
    await rechercherPossessionMafate(client);

    const validationChoisi1 = await validerTrace(client, {
      type: TYPE_TRAJET_CHOISI,
    });
    expect(validationChoisi1.statut).toBe(200);
    expect(lireIssueValidation(validationChoisi1.corps)).toMatch(/valid/i);

    const trace1 = lireTraceValide(validationChoisi1.corps);
    expect(trace1).toBeDefined();
    // Résultat attendu : 1 tracé validé = trajet choisi
    expect(lireTypeTrace(trace1!)).toBe(TYPE_TRAJET_CHOISI);

    const telechargement1 = await telechargerGpx(client);
    expect(telechargement1.statut).toBe(200);
    expect(telechargement1.contentType ?? "").toMatch(/gpx|xml|octet/i);
    const points1 = extrairePointsTraceGpx(telechargement1.texte);
    // 3 (S1) + 3 (S2) − 1 (J1 partagé) = 5
    expect(points1.length).toBe(5);
    expect(contientRepere(points1, PT_S2_M)).toBe(true);

    // -------------------------------------------------------------------------
    // Situation 2 — S2 désactivé (radier), trajet conseillé S1+S3 affiché ;
    // validation choisi (avec confirmation) puis conseillé, sans nouvelle recherche
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await fixerPlafondPoints();
    await preparerReferentielPossessionMafate();
    await desactiverS2ParRegleRadier();

    // Julien reste connecté : nouveau client / reconnexion après reset session DB
    const client2 = creerClientTest(adresse);
    await creerEtConnecterJulien(client2);

    await rechercherPossessionMafate(client2);
    await demanderTrajetConseille(client2);

    const validationChoisiAvecConfirmation = await validerTrace(client2, {
      type: TYPE_TRAJET_CHOISI,
      confirmation: true,
    });
    expect(validationChoisiAvecConfirmation.statut).toBe(200);
    expect(lireIssueValidation(validationChoisiAvecConfirmation.corps)).toMatch(
      /valid/i,
    );
    expect(
      lireTypeTrace(lireTraceValide(validationChoisiAvecConfirmation.corps)!),
    ).toBe(TYPE_TRAJET_CHOISI);

    // Puis valide le trajet conseillé — même session, sans nouvelle recherche
    const validationConseille = await validerTrace(client2, {
      type: TYPE_TRAJET_CONSEILLE,
    });
    expect(validationConseille.statut).toBe(200);
    expect(lireIssueValidation(validationConseille.corps)).toMatch(/valid/i);

    const traceConseille = lireTraceValide(validationConseille.corps);
    expect(traceConseille).toBeDefined();
    // Résultat attendu : 1 seul tracé validé = trajet conseillé (remplace le précédent)
    expect(lireTypeTrace(traceConseille!)).toBe(TYPE_TRAJET_CONSEILLE);

    const telechargement2 = await telechargerGpx(client2);
    expect(telechargement2.statut).toBe(200);
    const points2 = extrairePointsTraceGpx(telechargement2.texte);
    // Suit S1 puis S3 : S3-m présent, S2-m absent (échec si export du trajet choisi)
    expect(contientRepere(points2, PT_S3_M)).toBe(true);
    expect(contientRepere(points2, PT_S2_M)).toBe(false);

    // -------------------------------------------------------------------------
    // Situation 3 — Roche Écrite aller-retour sur S5 : sortie entière
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await fixerPlafondPoints();
    await preparerReferentielRocheEcrite();

    const client3 = creerClientTest(adresse);
    await creerEtConnecterJulien(client3);
    await rechercherRocheEcriteAllerRetour(client3);

    const validationAllerRetour = await validerTrace(client3, {
      type: TYPE_TRAJET_CHOISI,
    });
    expect(validationAllerRetour.statut).toBe(200);
    expect(lireIssueValidation(validationAllerRetour.corps)).toMatch(/valid/i);

    const traceAllerRetour = lireTraceValide(validationAllerRetour.corps);
    expect(traceAllerRetour).toBeDefined();
    // Type de sortie aller-retour dans l'issue de validation (pas la forme fichier)
    expect(estAllerRetour(traceAllerRetour!)).toBe(true);
  });
});
