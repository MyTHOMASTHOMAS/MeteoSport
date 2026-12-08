/**
 * CASE-GPX-11 — Points d'eau indicatifs avec avertissement R-09, source
 * relue au téléchargement (SPEC-GPX-02 AC-5, REQ-014, REQ-103, R-07, R-09,
 * ADR-010, ADR-011 pts 2, 6, 9, 10, 14).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration service/API : `creerApplication` + `Horloge` pilotable +
 * `SourceSimulee` + `GET /api/gpx/telechargement` (`SRV-CTL-009`).
 * Hors portée : sélection affichage CALC (`SPEC-CALC-05`), simplification
 * (`CASE-GPX-19`), troncature montres (`CASE-GPX-18`), texte exact R-09
 * (recette), quantité d'eau CALC.
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js` (signature-server-src.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - Routes GPX `POST /api/gpx/validation`, `GET /api/gpx/telechargement`
 *   ← SRV-CTL-009 ; `POST /api/trail/recherche` ← SRV-CTL-004
 * - Service `gpx-export.service.ts` (SRV-SVC-035) ; domaine
 *   `construireDocumentGpx` / gabarits R-09 (SRV-DOM-028)
 * - `AVERTISSEMENT_R09_POINTS_EAU` ← `server/src/domain/gpx/index.js`
 * - Constantes SHD-CST-004 ; helpers ADR-011
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import { AVERTISSEMENT_R09_POINTS_EAU } from "../../../src/domain/gpx/index.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Données CASE — dernière MAJ source (La Réunion). */
const MAJ_SOURCE_POINTS_EAU_ISO = "2027-01-10T08:00:00.000+04:00";
const MAJ_SOURCE_POINTS_EAU_DATE = "2027-01-10";

/** Instant de validation / téléchargement « source à jour ». */
const INSTANT_FRAIS_ISO = "2027-01-10T09:00:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Paramètres lus en base (jamais hardcodés dans les assertions métier). */
const CLE_DISTANCE_MAX_POINT_EAU = "CALC.distance_max_point_eau_m";
const CLE_AGE_MAX_SOURCE_POINTS_EAU = "REF.age_max_source_points_eau_j";

/** Données CASE — distance max de test (100 m) : valeur attendue du paramètre. */
const DISTANCE_MAX_DONNEES_M = 100;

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

const ID_S1 = uuidTest("gpx11-sentier-s1");
const ID_S2 = uuidTest("gpx11-sentier-s2");
const ID_S5 = uuidTest("gpx11-sentier-s5");
const ID_S8 = uuidTest("gpx11-sentier-s8");
const ID_J_J1 = uuidTest("gpx11-jonction-j1");

const ID_E1 = uuidTest("gpx11-eau-e1");
const ID_E2 = uuidTest("gpx11-eau-e2");
const ID_E3 = uuidTest("gpx11-eau-e3");
const ID_E4 = uuidTest("gpx11-eau-e4");
const ID_E5 = uuidTest("gpx11-eau-e5");

const ZONE_SECTEUR = "gpx11-zone-secteur";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-10T09:00:00.000+04:00",
  "2027-01-10T10:00:00.000+04:00",
  "2027-01-10T11:00:00.000+04:00",
  "2027-01-10T12:00:00.000+04:00",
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

/** Géométrie S1/S2 (WGS 84) — placement relatif Données CASE. */
const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355, alt: 150 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const PT_S2_M = Object.freeze({ lon: 55.358, lat: -20.945, alt: 250 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });

/** E1 sur S1 ; E2 ≈ 40 m du tracé ; E3 ≈ 250 m ; E4 = J1. */
const PT_E1 = PT_S1_MID;
/** ~40 m au nord du tracé (≈ 0,00036°). */
const PT_E2 = Object.freeze({
  lon: 55.3427,
  lat: -20.9355 + 0.00036,
  alt: 150,
});
/** ~250 m au nord (≈ 0,00225°). */
const PT_E3 = Object.freeze({
  lon: 55.3427,
  lat: -20.9355 + 0.00225,
  alt: 150,
});
const PT_E4 = PT_J1;

const PT_BRULE = Object.freeze({ lon: 55.425, lat: -20.98, alt: 200 });
const PT_S5_P2 = Object.freeze({ lon: 55.43, lat: -20.985, alt: 300 });
const PT_S5_P3 = Object.freeze({ lon: 55.435, lat: -20.99, alt: 400 });
const PT_ROCHE = Object.freeze({ lon: 55.44, lat: -20.995, alt: 500 });
const PT_E5 = PT_S5_P2;

/** S8 hors zone des points E1–E4. */
const PT_S8_A = Object.freeze({ lon: 55.5, lat: -21.05, alt: 100 });
const PT_S8_B = Object.freeze({ lon: 55.51, lat: -21.06, alt: 200 });

const TOLERANCE_COORD = 1e-4;

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

type PointWgs = { readonly lon: number; readonly lat: number };
type PointWgsZ = PointWgs & { readonly alt: number };

type WptGpx = {
  readonly lat: number;
  readonly lon: number;
  readonly name: string;
  readonly desc: string;
};

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

function creerSourceSimulee(id: string): SourceSimulee {
  let mode: "ok" | "panne" | "quota" = "ok";
  let donnees: unknown = null;
  let dateProducteur: string | null = null;
  return {
    id,
    repondre(d, date) {
      mode = "ok";
      donnees = d;
      dateProducteur = date;
      void mode;
      void donnees;
      void dateProducteur;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      donnees = null;
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
  };
}

function geoJsonLineStringZ(points: readonly PointWgsZ[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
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
  return undefined;
}

function extraireWpt(xml: string): WptGpx[] {
  const resultats: WptGpx[] = [];
  const reWpt =
    /<wpt\b[^>]*\blat="([^"]+)"[^>]*\blon="([^"]+)"[^>]*>([\s\S]*?)<\/wpt>/gi;
  let m: RegExpExecArray | null;
  while ((m = reWpt.exec(xml)) !== null) {
    const corps = m[3] ?? "";
    const name = /<name>([\s\S]*?)<\/name>/i.exec(corps)?.[1]?.trim() ?? "";
    const desc = /<desc>([\s\S]*?)<\/desc>/i.exec(corps)?.[1]?.trim() ?? "";
    resultats.push({
      lat: Number(m[1]),
      lon: Number(m[2]),
      name,
      desc,
    });
  }
  return resultats;
}

function mentionMetadata(xml: string): string {
  const m = /<metadata[\s\S]*?<desc>([\s\S]*?)<\/desc>/i.exec(xml);
  return m?.[1] ?? "";
}

function proche(a: PointWgs, b: PointWgs): boolean {
  return (
    Math.abs(a.lat - b.lat) <= TOLERANCE_COORD &&
    Math.abs(a.lon - b.lon) <= TOLERANCE_COORD
  );
}

function trouverWpt(wpts: readonly WptGpx[], pt: PointWgs): WptGpx | undefined {
  return wpts.find((w) => proche({ lat: w.lat, lon: w.lon }, pt));
}

describe("CASE-GPX-11 — points d'eau indicatifs, source relue au téléchargement", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;
  let sourcePointsEau: SourceSimulee;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_FRAIS_ISO);
    sourcePointsEau = creerSourceSimulee("points-eau");
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);

    const dependances = creerDependancesTest({
      horloge,
      registreSources: { [sourcePointsEau.id]: sourcePointsEau },
    });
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
    horloge.fixer(INSTANT_FRAIS_ISO);
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);
  });

  async function lireParametreNumerique(cle: string): Promise<number> {
    const { rows } = await accesBdd.query(
      `SELECT valeur FROM parametre WHERE cle = $1 LIMIT 1`,
      [cle],
    );
    const brut = rows[0]?.valeur;
    const n = typeof brut === "number" ? brut : Number(brut);
    expect(Number.isFinite(n), `paramètre ${cle} lisible`).toBe(true);
    return n;
  }

  async function assurerDistanceMax100m(): Promise<number> {
    await accesBdd.query(
      `INSERT INTO parametre (cle, domaine, valeur, unite, libelle)
       VALUES ($1, 'CALC', $2::jsonb, 'm', 'Distance maximale point d''eau – tracé')
       ON CONFLICT (cle) DO UPDATE SET valeur = EXCLUDED.valeur`,
      [CLE_DISTANCE_MAX_POINT_EAU, JSON.stringify(DISTANCE_MAX_DONNEES_M)],
    );
    const lue = await lireParametreNumerique(CLE_DISTANCE_MAX_POINT_EAU);
    expect(lue).toBe(DISTANCE_MAX_DONNEES_M);
    return lue;
  }

  async function assurerSourcesEtZone(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ($1, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test'),
         ($2, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', '10000 appels/j', 'CC BY 4.0', 'Source test'),
         ($3, 'Points eau test', 'Disponibilité points d''eau', 'quotidienne', NULL, 'Licence ouverte test', 'Source test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_ETATS_SENTIERS, SOURCE_METEO, sourcePointsEau.id],
    );

    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur GPX 11', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );

    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', 0, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'vent', 10, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
           SET valeur = EXCLUDED.valeur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_FRAIS_ISO],
      );
    }
    const finHistMs = new Date(INSTANT_FRAIS_ISO).getTime();
    for (let k = 1; k <= 48; k += 1) {
      const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, INSTANT_FRAIS_ISO],
      );
    }
  }

  async function preparerPossessionMafateAvecPointsEau(): Promise<void> {
    await assurerSourcesEtZone();

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $3::timestamptz),
         ($2, 'sentier', 'S2', $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, INSTANT_FRAIS_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        geoJsonLineStringZ([PT_J1, PT_S2_M, PT_MAFATE]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [ID_J_J1, PT_J1.lon, PT_J1.lat, PT_J1.alt],
    );

    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $2), ($1, $3)
       ON CONFLICT DO NOTHING`,
      [ID_J_J1, ID_S1, ID_S2],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $3, $4, $5::timestamptz),
         ($2, $3, $4, $5::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_FRAIS_ISO,
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_eau (id, position, nom, source_maj_le)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326), 'E1', $5::date),
         ($6, ST_SetSRID(ST_MakePoint($7, $8, $9), 4326), 'E2', $5::date),
         ($10, ST_SetSRID(ST_MakePoint($11, $12, $13), 4326), 'E3', $5::date),
         ($14, ST_SetSRID(ST_MakePoint($15, $16, $17), 4326), 'E4', $5::date)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_E1,
        PT_E1.lon,
        PT_E1.lat,
        PT_E1.alt,
        MAJ_SOURCE_POINTS_EAU_DATE,
        ID_E2,
        PT_E2.lon,
        PT_E2.lat,
        PT_E2.alt,
        ID_E3,
        PT_E3.lon,
        PT_E3.lat,
        PT_E3.alt,
        ID_E4,
        PT_E4.lon,
        PT_E4.lat,
        PT_E4.alt,
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
       VALUES
         ($1, $2),
         ($3, $2),
         ($4, $2),
         ($5, $2),
         ($5, $6)
       ON CONFLICT DO NOTHING`,
      [ID_E1, ID_S1, ID_E2, ID_E3, ID_E4, ID_S2],
    );
  }

  async function preparerRocheEcriteAllerRetourAvecE5(): Promise<void> {
    await assurerSourcesEtZone();

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'S5', $2::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S5, INSTANT_FRAIS_ISO],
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
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [ID_S5, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_FRAIS_ISO],
    );

    await accesBdd.query(
      `INSERT INTO point_eau (id, position, nom, source_maj_le)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326), 'E5', $5::date)
       ON CONFLICT (id) DO NOTHING`,
      [ID_E5, PT_E5.lon, PT_E5.lat, PT_E5.alt, MAJ_SOURCE_POINTS_EAU_DATE],
    );

    await accesBdd.query(
      `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [ID_E5, ID_S5],
    );
  }

  async function preparerS8SansPointEau(): Promise<void> {
    await assurerSourcesEtZone();

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', 'S8', $2::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S8, INSTANT_FRAIS_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES (
         $1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1500, 100, 0
       ) ON CONFLICT (id) DO NOTHING`,
      [ID_S8, geoJsonLineStringZ([PT_S8_A, PT_S8_B])],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [ID_S8, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_FRAIS_ISO],
    );
  }

  async function creerEtConnecterJulien(client: ClientTest): Promise<void> {
    await client.fetch("/api/auth/inscription", {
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

  async function rechercher(
    client: ClientTest,
    corps: Record<string, unknown>,
  ): Promise<void> {
    const reponse = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    expect(reponse.status).toBe(200);
  }

  async function validerEtTelecharger(
    client: ClientTest,
  ): Promise<{ statut: number; texte: string }> {
    const validation = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: TYPE_TRAJET_CHOISI }),
    });
    expect(validation.status).toBe(200);
    const corps = await validation.json();
    expect(lireIssueValidation(corps)).toMatch(/valid/i);

    const telechargement = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    return {
      statut: telechargement.status,
      texte: await telechargement.text(),
    };
  }

  function assertWptIndicatifAvecR09(wpt: WptGpx): void {
    expect(wpt.name.toLowerCase()).toContain("indicatif");
    expect(wpt.desc).toContain(AVERTISSEMENT_R09_POINTS_EAU);
  }

  it("test_CASE_GPX_11_points_eau_indicatifs_source_relue", async () => {
    const distanceMaxM = await assurerDistanceMax100m();
    const ageMaxJours = await lireParametreNumerique(
      CLE_AGE_MAX_SOURCE_POINTS_EAU,
    );
    expect(distanceMaxM).toBe(DISTANCE_MAX_DONNEES_M);
    expect(ageMaxJours).toBeGreaterThan(0);
    expect(AVERTISSEMENT_R09_POINTS_EAU.trim().length).toBeGreaterThan(0);

    // -------------------------------------------------------------------------
    // Situation 1 — source à jour : E1, E2, E4 (pas E3) ; noms « indicatif » ; R-09
    // -------------------------------------------------------------------------
    await preparerPossessionMafateAvecPointsEau();
    const client1 = creerClientTest(adresse);
    await creerEtConnecterJulien(client1);
    await rechercher(client1, {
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
      heureDepart: INSTANT_FRAIS_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const dl1 = await validerEtTelecharger(client1);
    expect(dl1.statut).toBe(200);
    const wpts1 = extraireWpt(dl1.texte);
    expect(wpts1.length).toBe(3);

    const wE1 = trouverWpt(wpts1, PT_E1);
    const wE2 = trouverWpt(wpts1, PT_E2);
    const wE4 = trouverWpt(wpts1, PT_E4);
    expect(wE1, "E1 présent à sa position").toBeDefined();
    expect(wE2, "E2 présent à sa position (40 m ≤ distance max)").toBeDefined();
    expect(wE4, "E4 présent à J1").toBeDefined();
    expect(
      trouverWpt(wpts1, PT_E3),
      "E3 exclu (250 m > distance max)",
    ).toBeUndefined();

    // E4 dédoublonné (une seule occurrence).
    const occurrencesE4 = wpts1.filter((w) =>
      proche({ lat: w.lat, lon: w.lon }, PT_E4),
    ).length;
    expect(occurrencesE4).toBe(1);

    assertWptIndicatifAvecR09(wE1!);
    assertWptIndicatifAvecR09(wE2!);
    assertWptIndicatifAvecR09(wE4!);

    // -------------------------------------------------------------------------
    // Situation 2 — aller-retour S5 : E5 une seule fois
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await assurerDistanceMax100m();
    horloge.fixer(INSTANT_FRAIS_ISO);
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);
    await preparerRocheEcriteAllerRetourAvecE5();

    const client2 = creerClientTest(adresse);
    await creerEtConnecterJulien(client2);
    await rechercher(client2, {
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
      heureDepart: INSTANT_FRAIS_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_RETOUR,
      deniveleAccepte: 1500,
    });

    const dl2 = await validerEtTelecharger(client2);
    expect(dl2.statut).toBe(200);
    const wpts2 = extraireWpt(dl2.texte);
    expect(wpts2.length).toBe(1);
    expect(trouverWpt(wpts2, PT_E5)).toBeDefined();
    assertWptIndicatifAvecR09(wpts2[0]!);

    // -------------------------------------------------------------------------
    // Situation 3 — validation source à jour, puis horloge > âge max + 1 min
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await assurerDistanceMax100m();
    horloge.fixer(INSTANT_FRAIS_ISO);
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);
    await preparerPossessionMafateAvecPointsEau();

    const client3 = creerClientTest(adresse);
    await creerEtConnecterJulien(client3);
    await rechercher(client3, {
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
      heureDepart: INSTANT_FRAIS_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const validation3 = await client3.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: TYPE_TRAJET_CHOISI }),
    });
    expect(validation3.status).toBe(200);
    expect(lireIssueValidation(await validation3.json())).toMatch(/valid/i);

    // Péremption par l'horloge seule (ADR-011 pt 10) — pas de date fabriquée.
    const majMs = new Date(MAJ_SOURCE_POINTS_EAU_ISO).getTime();
    const ageMaxMs = ageMaxJours * 24 * 60 * 60 * 1000;
    const instantPerime = new Date(majMs + ageMaxMs + 60_000);
    horloge.fixer(instantPerime.toISOString());
    // « La première situation » : seuls les points d'eau sont périmés ; l'état
    // des sentiers et la météo restent à jour (reçus à l'instant avancé).
    const decalageHeuresMs =
      Math.round(
        (instantPerime.getTime() - new Date(INSTANT_FRAIS_ISO).getTime()) /
          3_600_000,
      ) * 3_600_000;
    await accesBdd.query(
      `UPDATE etat_sentier_recu SET maj_le = $1::timestamptz`,
      [instantPerime.toISOString()],
    );
    await accesBdd.query(
      `UPDATE serie_meteo
          SET creneau = creneau + ($2 * interval '1 millisecond'),
              maj_le = $1::timestamptz`,
      [instantPerime.toISOString(), decalageHeuresMs],
    );
    const finHistPerimeMs =
      Math.floor(instantPerime.getTime() / 3_600_000) * 3_600_000;
    await accesBdd.query(`DELETE FROM historique_pluie WHERE zone_id = $1`, [
      ZONE_SECTEUR,
    ]);
    for (let k = 0; k <= 49; k += 1) {
      const creneauHist = new Date(
        finHistPerimeMs - k * 3_600_000,
      ).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, instantPerime.toISOString()],
      );
    }

    const dl3 = await client3.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    expect(dl3.status).toBe(200);
    const xml3 = await dl3.text();
    expect(extraireWpt(xml3).length).toBe(0);
    const mention3 = mentionMetadata(xml3).toLowerCase();
    expect(mention3).toMatch(/points?\s*d['']?eau|disponib/);
    expect(mention3).toContain(AVERTISSEMENT_R09_POINTS_EAU.toLowerCase());

    // -------------------------------------------------------------------------
    // Situation 4 — source indisponible au téléchargement
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await assurerDistanceMax100m();
    horloge.fixer(INSTANT_FRAIS_ISO);
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);
    await preparerPossessionMafateAvecPointsEau();

    const client4 = creerClientTest(adresse);
    await creerEtConnecterJulien(client4);
    await rechercher(client4, {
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
      heureDepart: INSTANT_FRAIS_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const validation4 = await client4.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: TYPE_TRAJET_CHOISI }),
    });
    expect(validation4.status).toBe(200);
    expect(lireIssueValidation(await validation4.json())).toMatch(/valid/i);

    sourcePointsEau.etreEnPanne(MAJ_SOURCE_POINTS_EAU_ISO);
    await accesBdd.query(
      `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
       VALUES
         ($1, 'points_eau', $2, $4::timestamptz, 'panne'),
         ($1, 'points_eau', $3, $4::timestamptz, 'panne')
       ON CONFLICT (source, secteur_id) DO UPDATE
         SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
      [sourcePointsEau.id, ID_S1, ID_S2, MAJ_SOURCE_POINTS_EAU_ISO],
    );

    const dl4 = await client4.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    expect(dl4.status).toBe(200);
    const xml4 = await dl4.text();
    expect(extraireWpt(xml4).length).toBe(0);
    const mention4 = mentionMetadata(xml4).toLowerCase();
    expect(mention4).toMatch(/points?\s*d['']?eau|disponib/);
    expect(mention4).toContain(AVERTISSEMENT_R09_POINTS_EAU.toLowerCase());

    // -------------------------------------------------------------------------
    // Situation 5 — tracé S8 sans point d'eau dans le rayon : 0 wpt + rappel réserve
    // -------------------------------------------------------------------------
    await reinitialiserBaseTest(accesBdd);
    await assurerDistanceMax100m();
    horloge.fixer(INSTANT_FRAIS_ISO);
    sourcePointsEau.repondre({ disponibles: true }, MAJ_SOURCE_POINTS_EAU_ISO);
    await preparerS8SansPointEau();

    const client5 = creerClientTest(adresse);
    await creerEtConnecterJulien(client5);
    await rechercher(client5, {
      depart: {
        latitude: PT_S8_A.lat,
        longitude: PT_S8_A.lon,
        libelle: "S8-A",
      },
      arrivee: {
        latitude: PT_S8_B.lat,
        longitude: PT_S8_B.lon,
        libelle: "S8-B",
      },
      heureDepart: INSTANT_FRAIS_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const dl5 = await validerEtTelecharger(client5);
    expect(dl5.statut).toBe(200);
    expect(extraireWpt(dl5.texte).length).toBe(0);
    const mention5 = mentionMetadata(dl5.texte).toLowerCase();
    expect(mention5).toMatch(/emporter|r[eé]serve/);
  });
});
