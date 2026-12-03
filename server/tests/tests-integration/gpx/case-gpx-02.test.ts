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

function uuidTest(cle: string): string {
  const graines = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const;
  const hex = graines
    .map((graine, idx) => {
      let acc = graine;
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

const ID_S1 = uuidTest("gpx02-sentier-s1");
const ID_S2 = uuidTest("gpx02-sentier-s2");
const ID_J_J1 = uuidTest("gpx02-jonction-j1");
const ID_PARCOURS_LPM = uuidTest("gpx02-parcours-lpm");
const ID_CRITERE_RADIER = uuidTest("gpx02-critere-radier-s2");

const ZONE_SECTEUR = "gpx02-zone-secteur";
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

/** Trajet choisi S1 puis S2 — Données CASE (positions WGS 84). */
const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355, alt: 150 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450, alt: 250 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgsZ = {
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
};

function geoJsonLineStringZ(points: readonly PointWgsZ[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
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
  }

  /** Référentiel : trajet choisi S1 puis S2 (Données CASE). */
  async function preparerReferentielS1S2(): Promise<void> {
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

    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur GPX 02', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $3::timestamptz),
         ($2, 'sentier', 'S2', $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, INSTANT_PREPARATION_ISO],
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
      `INSERT INTO parcours_pilote (id, nom)
       VALUES ($1, 'La Possession → Mafate')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_LPM],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES ($1, 1, $2), ($1, 2, $3)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_LPM, ID_S1, ID_S2],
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
        INSTANT_PREPARATION_ISO,
      ],
    );
  }

  /**
   * S2 désactivé par sa règle « radier submersible » (Données CASE).
   * Critère validé en base + série météo déclenchante (MPD).
   */
  async function desactiverS2ParRegleRadier(): Promise<void> {
    await insererSerieMeteoZone(ZONE_SECTEUR, 50);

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
        ZONE_SECTEUR,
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
