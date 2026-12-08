/**
 * CASE-GPX-04 — Toute modification après validation annule la validation
 * (SPEC-GPX-01 AC-4, REQ-011, cas limite 11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 14) : `creerApplication` +
 * `Horloge` ; validation/téléchargement `SRV-CTL-009` ; annulation via
 * routes `TRAIL` `SRV-CTL-004` (jamais en écrivant la session).
 * Hors portée : refus générique sans tracé (`CASE-GPX-02`), relecture état
 * (`CASE-GPX-06`/`14`), recalcul trajet conseillé (`TRAIL`), UI store.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_RETOUR,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Départ de la recherche validée — Données CASE : 16/01/2027 à 06h00. */
const HEURE_DEPART_06H_ISO = "2027-01-16T06:00:00.000+04:00";
/** Nouvelle heure — situations 3 et 4 : 07h00. */
const HEURE_DEPART_07H_ISO = "2027-01-16T07:00:00.000+04:00";
/** Heure de la validation — jour même avant 06h00 (La Réunion, R-18). */
const INSTANT_VALIDATION_ISO = "2027-01-16T05:00:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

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

const ID_S1 = uuidTest("gpx04-sentier-s1");
const ID_S2 = uuidTest("gpx04-sentier-s2");
const ID_S3 = uuidTest("gpx04-sentier-s3");
const ID_S6 = uuidTest("gpx04-sentier-s6");
const ID_J_POSSESSION = uuidTest("gpx04-jonction-la-possession");
const ID_J_J1 = uuidTest("gpx04-jonction-j1");
const ID_J_MAFATE = uuidTest("gpx04-jonction-mafate");
const ID_PARCOURS_1 = uuidTest("gpx04-parcours-1");
const ID_PARCOURS_2 = uuidTest("gpx04-parcours-2");
const ID_CRITERE_RADIER = uuidTest("gpx04-critere-radier-s2");

const ZONE_SECTEUR = "gpx04-zone-secteur";
const ZONE_CRITERE_S2 = "gpx04-zone-radier-s2";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-16T06:00:00.000+04:00",
  "2027-01-16T07:00:00.000+04:00",
  "2027-01-16T08:00:00.000+04:00",
  "2027-01-16T09:00:00.000+04:00",
  "2027-01-16T10:00:00.000+04:00",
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

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355, alt: 150 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const PT_S2_M = Object.freeze({ lon: 55.358, lat: -20.945, alt: 250 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });
const PT_S3_M = Object.freeze({ lon: 55.352, lat: -20.955, alt: 250 });
const PT_S6_M = Object.freeze({ lon: 55.34, lat: -20.928, alt: 150 });

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgsZ = {
  readonly lon: number;
  readonly lat: number;
  readonly alt: number;
};

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly annulationAttendue: boolean;
  readonly action:
    | "ajustement_s2_s3"
    | "ajustement_s1_s6"
    | "heure_07h"
    | "aller_retour"
    | "recherche_memes_criteres"
    | "suggestion_distance"
    | "consultations";
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "ajustement_s2_s3",
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    annulationAttendue: true,
    action: "ajustement_s1_s6",
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "heure_07h",
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    annulationAttendue: true,
    action: "heure_07h",
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "aller_retour",
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "recherche_memes_criteres",
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: true,
    action: "suggestion_distance",
  }),
  Object.freeze({
    n: 8,
    typeTrace: TYPE_TRAJET_CHOISI,
    annulationAttendue: false,
    action: "consultations",
  }),
]);

const CORPS_RECHERCHE_BASE = Object.freeze({
  depart: Object.freeze({
    latitude: PT_POSSESSION.lat,
    longitude: PT_POSSESSION.lon,
    libelle: "La Possession",
  }),
  arrivee: Object.freeze({
    latitude: PT_MAFATE.lat,
    longitude: PT_MAFATE.lon,
    libelle: "Mafate",
  }),
  heureDepart: HEURE_DEPART_06H_ISO,
  heureModifiee: false,
  typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
  deniveleAccepte: 1500,
});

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

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return (
    t.includes("<gpx") ||
    t.includes("<trk") ||
    t.includes("<trkpt") ||
    (t.includes("<?xml") && t.includes("gpx"))
  );
}

describe("CASE-GPX-04 — modification après validation annule", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge & { fixer?: (iso: string) => void };

  beforeAll(async () => {
    let instant = new Date(INSTANT_VALIDATION_ISO);
    horloge = {
      maintenant: () => new Date(instant.getTime()),
      fixer: (iso: string) => {
        instant = new Date(iso);
      },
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
    if (horloge.fixer) {
      horloge.fixer(INSTANT_VALIDATION_ISO);
    }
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
        [zoneId, creneau, pluieMm, SOURCE_METEO, INSTANT_VALIDATION_ISO],
      );
    }
    const finHistMs = new Date(INSTANT_VALIDATION_ISO).getTime();
    for (let k = 1; k <= 48; k += 1) {
      const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [zoneId, creneauHist, SOURCE_METEO, INSTANT_VALIDATION_ISO],
      );
    }
  }

  async function preparerReferentiel(avecS2Desactive: boolean): Promise<void> {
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
       VALUES ($1, 'Secteur GPX 04', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $5::timestamptz),
         ($2, 'sentier', 'S2', $5::timestamptz),
         ($3, 'sentier', 'S3', $5::timestamptz),
         ($4, 'sentier', 'S6', $5::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S3, ID_S6, INSTANT_VALIDATION_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0),
         ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 2800, 100, 0),
         ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 2500, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        geoJsonLineStringZ([PT_J1, PT_S2_M, PT_MAFATE]),
        ID_S3,
        geoJsonLineStringZ([PT_J1, PT_S3_M, PT_MAFATE]),
        ID_S6,
        geoJsonLineStringZ([PT_POSSESSION, PT_S6_M, PT_J1]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326)),
         ($9, ST_SetSRID(ST_MakePoint($10, $11, $12), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_J_POSSESSION,
        PT_POSSESSION.lon,
        PT_POSSESSION.lat,
        PT_POSSESSION.alt,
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
         ($1, $4),
         ($1, $7),
         ($2, $4),
         ($2, $5),
         ($2, $6),
         ($2, $7),
         ($3, $5),
         ($3, $6)
       ON CONFLICT DO NOTHING`,
      [ID_J_POSSESSION, ID_J_J1, ID_J_MAFATE, ID_S1, ID_S2, ID_S3, ID_S6],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES
         ($1, 'La Possession → Mafate'),
         ($2, 'La Possession → Mafate (S3)')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_1, ID_PARCOURS_2],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES
         ($1, 1, $3),
         ($1, 2, $4),
         ($2, 1, $3),
         ($2, 2, $5)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_1, ID_PARCOURS_2, ID_S1, ID_S2, ID_S3],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $5, $6, $7::timestamptz),
         ($2, $5, $6, $7::timestamptz),
         ($3, $5, $6, $7::timestamptz),
         ($4, $5, $6, $7::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        ID_S3,
        ID_S6,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_VALIDATION_ISO,
      ],
    );

    if (avecS2Desactive) {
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
    const contentType = reponse.headers.get("content-type") ?? "";
    let parsed: unknown = null;
    if (contentType.includes("json")) {
      parsed = await reponse.json();
    } else {
      const texte = await reponse.text();
      try {
        parsed = JSON.parse(texte) as unknown;
      } catch {
        parsed = { brut: texte };
      }
    }
    return { statut: reponse.status, corps: parsed };
  }

  async function preparerRechercheEtValidation(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    const besoinConseillé = situation.typeTrace === TYPE_TRAJET_CONSEILLE;
    await preparerReferentiel(besoinConseillé);

    const recherche = await postJson(
      client,
      "/api/trail/recherche",
      CORPS_RECHERCHE_BASE,
    );
    expect(recherche.statut).toBe(200);

    if (besoinConseillé) {
      const conseille = await postJson(
        client,
        "/api/trail/trajet-conseille",
        CORPS_RECHERCHE_BASE,
      );
      expect(conseille.statut).toBe(200);
    }

    const validation = await postJson(client, "/api/gpx/validation", {
      type: situation.typeTrace,
      confirmation: besoinConseillé ? true : undefined,
    });
    expect(validation.statut).toBe(200);
  }

  async function telecharger(client: ClientTest): Promise<{
    statut: number;
    texte: string;
    contentDisposition: string | null;
    contentType: string | null;
    corpsJson: unknown;
  }> {
    const reponse = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    const contentType = reponse.headers.get("content-type");
    const contentDisposition = reponse.headers.get("content-disposition");
    const texte = await reponse.text();
    let corpsJson: unknown = null;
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

  function assertFichierRemis(telechargement: {
    texte: string;
    contentDisposition: string | null;
  }): void {
    const disposition = (telechargement.contentDisposition ?? "").toLowerCase();
    expect(
      disposition.includes("attachment") || estContenuGpx(telechargement.texte),
    ).toBe(true);
    expect(estContenuGpx(telechargement.texte)).toBe(true);
  }

  function assertAucunFichierAvecMessage(telechargement: {
    texte: string;
    contentDisposition: string | null;
    corpsJson: unknown;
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

  async function executerAction(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    switch (situation.action) {
      case "ajustement_s2_s3": {
        // Situation 1 : S2 remplacé par S3 — route TRAIL ajustement
        const r = await postJson(client, "/api/trail/ajustement", {
          ...CORPS_RECHERCHE_BASE,
          sentierRemplaceId: ID_S2,
          sentierRemplacantId: ID_S3,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "ajustement_s1_s6": {
        // Situation 2 : trajet conseillé validé ; ajustement du trajet choisi S1→S6
        const r = await postJson(client, "/api/trail/ajustement", {
          ...CORPS_RECHERCHE_BASE,
          sentierRemplaceId: ID_S1,
          sentierRemplacantId: ID_S6,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "heure_07h": {
        // Situations 3 et 4 : critère heure via recherche TRAIL
        const r = await postJson(client, "/api/trail/recherche", {
          ...CORPS_RECHERCHE_BASE,
          heureDepart: HEURE_DEPART_07H_ISO,
          heureModifiee: true,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "aller_retour": {
        // Situation 5 : critère type de sortie
        const r = await postJson(client, "/api/trail/recherche", {
          ...CORPS_RECHERCHE_BASE,
          typeSortie: TYPE_SORTIE_ALLER_RETOUR,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "recherche_memes_criteres": {
        // Situation 6 : nouvelle recherche aux mêmes critères (cas limite 11)
        const r = await postJson(
          client,
          "/api/trail/recherche",
          CORPS_RECHERCHE_BASE,
        );
        expect(r.statut).toBe(200);
        break;
      }
      case "suggestion_distance": {
        // Situation 7 : suggestion de trace par distance
        const r = await postJson(client, "/api/trail/suggestion", {
          depart: CORPS_RECHERCHE_BASE.depart,
          heureDepart: HEURE_DEPART_06H_ISO,
          mode: "distance",
          distanceKm: 12,
        });
        expect(r.statut).toBe(200);
        break;
      }
      case "consultations": {
        // Situation 8 témoin : profil puis page sentier S1 — pas de route TRAIL mutante
        const profil = await client.fetch("/api/moi/profil", { method: "GET" });
        expect(profil.status).toBeLessThan(500);
        const sentier = await client.fetch(`/api/sentiers/${ID_S1}`, {
          method: "GET",
        });
        expect(sentier.status).toBe(200);
        break;
      }
      default: {
        const _e: never = situation.action;
        void _e;
      }
    }
  }

  it.each(SITUATIONS)(
    "test_CASE_GPX_04_modification_apres_validation_annule_situation_$n",
    async (situation) => {
      const client = creerClientTest(adresse);
      await creerEtConnecterJulien(client);
      await preparerRechercheEtValidation(client, situation);

      // Tracé téléchargeable juste avant l'action (revue CASE)
      const avant = await telecharger(client);
      assertFichierRemis(avant);

      // Action via route TRAIL (ou consultations témoin) — pas d'écriture session
      await executerAction(client, situation);

      const apres = await telecharger(client);
      if (situation.annulationAttendue) {
        // Situations 1 à 7 : validation annulée → aucun fichier + message
        assertAucunFichierAvecMessage(apres);
      } else {
        // Situation 8 : consultations sans modification → fichier toujours remis
        assertFichierRemis(apres);
      }
    },
  );
});
