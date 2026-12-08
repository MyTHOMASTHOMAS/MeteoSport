/**
 * CASE-GPX-12 — Aucune donnée personnelle ni temps estimé dans le fichier
 * ou son nom (SPEC-GPX-02 AC-6, REQ-015..017, Contrainte 9, ADR-010 pt 6,
 * ADR-011 pts 2, 6, 14, 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (valeurs marqueurs) : deux sessions Julien / Sarah,
 * même horloge, même tracé, comparaison octet à octet.
 * Hors portée : accès croisé GPX (`CASE-GPX-15`), export RGPD (`CASE-AUTH-41`),
 * auteur/motif forçage (`CASE-GPX-14`), `time` metadata de préparation
 * (`CASE-GPX-10`).
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js` (signature-server-src.md)
 * - `Horloge` ← SRV-TYP-001 (signature-server-fondations.md)
 * - Routes GPX SRV-CTL-009 ; TRAIL SRV-CTL-004 ; profil `/api/moi/profil` SRV-CTL-002
 * - Service SRV-SVC-035 ; domaine SRV-DOM-028 (aucune donnée profil en entrée)
 * - Constantes SHD-CST-004 ; helpers ADR-011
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
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Données CASE — heure des téléchargements (La Réunion). */
const INSTANT_TELECHARGEMENT_ISO = "2027-01-15T05:00:00.000+04:00";

/** Données CASE — départ du tracé à 06h00. */
const HEURE_DEPART_ISO = "2027-01-15T06:00:00.000+04:00";

/** Compte Julien — Données CASE (valeurs marqueurs). */
const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
  age: 31,
  poids: 61.3,
  taille: 161.4,
  vma: 13.1,
  classementSports: Object.freeze(["peche", "trail"] as const),
});

/** Compte Sarah — Données CASE (profil vide, classement inverse). */
const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
  classementSports: Object.freeze(["trail", "peche"] as const),
});

/** Résultat attendu — durée / arrivée calculées avec VMA Julien (ne doivent pas figurer). */
const DUREE_AFFICHEE_JULIEN = "5 h 40";
const HEURE_ARRIVEE_ESTIMEE = "11h40";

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

const ID_S1 = uuidTest("gpx12-sentier-s1");
const ID_S2 = uuidTest("gpx12-sentier-s2");
const ID_J_J1 = uuidTest("gpx12-jonction-j1");

const ZONE_SECTEUR = "gpx12-zone-secteur";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T06:00:00.000+04:00",
  "2027-01-15T07:00:00.000+04:00",
  "2027-01-15T08:00:00.000+04:00",
  "2027-01-15T09:00:00.000+04:00",
  "2027-01-15T10:00:00.000+04:00",
  "2027-01-15T11:00:00.000+04:00",
  "2027-01-15T12:00:00.000+04:00",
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

type TelechargementGpx = {
  readonly statut: number;
  readonly corps: Buffer;
  readonly texte: string;
  readonly contentDisposition: string | null;
  readonly nomFichier: string;
};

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

function nomDepuisContentDisposition(valeur: string | null): string {
  if (!valeur) {
    return "";
  }
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(valeur);
  if (utf8?.[1]) {
    return decodeURIComponent(utf8[1].trim());
  }
  const simple = /filename="([^"]+)"|filename=([^;]+)/i.exec(valeur);
  return (simple?.[1] ?? simple?.[2] ?? "").trim();
}

/**
 * Écritures texte des marqueurs (virgule et point) — revue CASE.
 * Âge et classement trop courts : couverts par l'égalité octet avec Sarah.
 */
function marqueursJulien(identifiantInterne: string): readonly string[] {
  return Object.freeze([
    "julien",
    "exemple.re",
    String(identifiantInterne),
    "61.3",
    "61,3",
    "161.4",
    "161,4",
    "13.1",
    "13,1",
  ]);
}

function contientSousChaineInsensible(
  haystack: string,
  aiguille: string,
): boolean {
  return haystack.toLowerCase().includes(aiguille.toLowerCase());
}

/** Aucun `<time>` sur trkpt / wpt (metadata `time` de préparation hors portée). */
function pointsAvecElementTime(xml: string): number {
  const blocs = [
    ...xml.matchAll(/<trkpt\b[^>]*>[\s\S]*?<\/trkpt>/gi),
    ...xml.matchAll(/<wpt\b[^>]*>[\s\S]*?<\/wpt>/gi),
  ];
  let n = 0;
  for (const bloc of blocs) {
    if (/<time\b/i.test(bloc[0])) {
      n += 1;
    }
  }
  return n;
}

describe("CASE-GPX-12 — aucune donnée personnelle ni temps estimé", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_TELECHARGEMENT_ISO),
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

  async function preparerReferentielPossessionMafate(): Promise<void> {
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
       VALUES ($1, 'Secteur GPX 12', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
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
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_TELECHARGEMENT_ISO],
      );
    }
    const finHistMs = new Date(INSTANT_TELECHARGEMENT_ISO).getTime();
    for (let k = 1; k <= 48; k += 1) {
      const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, INSTANT_TELECHARGEMENT_ISO],
      );
    }

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $3::timestamptz),
         ($2, 'sentier', 'S2', $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, INSTANT_TELECHARGEMENT_ISO],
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
        INSTANT_TELECHARGEMENT_ISO,
      ],
    );
  }

  async function creerCompte(
    client: ClientTest,
    compte: {
      identifiant: string;
      motDePasse: string;
      classementSports: readonly string[];
    },
  ): Promise<void> {
    const inscription = await client.fetch("/api/auth/inscription", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: [...compte.classementSports],
      }),
    });
    expect(inscription.status).toBeLessThan(500);

    const connexion = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  async function remplirProfilJulien(client: ClientTest): Promise<void> {
    const reponse = await client.fetch("/api/moi/profil", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        age: JULIEN.age,
        poids: JULIEN.poids,
        taille: JULIEN.taille,
        vma: JULIEN.vma,
      }),
    });
    expect(reponse.status).toBe(200);

    const classement = await client.fetch("/api/moi/classement", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ classementSports: [...JULIEN.classementSports] }),
    });
    expect(classement.status).toBeLessThan(500);
  }

  async function lireIdentifiantInterneJulien(): Promise<string> {
    const { rows } = await accesBdd.query(
      `SELECT id::text AS id FROM compte
        WHERE lower(email) = lower($1)
        LIMIT 1`,
      [JULIEN.identifiant],
    );
    const id = rows[0]?.id;
    expect(typeof id === "string" && id.length > 0).toBe(true);
    return String(id);
  }

  async function rechercherEtValider(client: ClientTest): Promise<void> {
    const recherche = await client.fetch("/api/trail/recherche", {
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
        heureDepart: HEURE_DEPART_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        deniveleAccepte: 1500,
      }),
    });
    expect(recherche.status).toBe(200);

    const validation = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ type: TYPE_TRAJET_CHOISI }),
    });
    expect(validation.status).toBe(200);
    expect(lireIssueValidation(await validation.json())).toMatch(/valid/i);
  }

  async function telechargerGpx(
    client: ClientTest,
  ): Promise<TelechargementGpx> {
    const reponse = await client.fetch("/api/gpx/telechargement", {
      method: "GET",
    });
    const buffer = Buffer.from(await reponse.arrayBuffer());
    const contentDisposition = reponse.headers.get("content-disposition");
    return {
      statut: reponse.status,
      corps: buffer,
      texte: buffer.toString("utf8"),
      contentDisposition,
      nomFichier: nomDepuisContentDisposition(contentDisposition),
    };
  }

  it("test_CASE_GPX_12_aucune_donnee_personnelle_ni_temps_estime", async () => {
    await preparerReferentielPossessionMafate();

    // --- Julien : consentement + profil marqueurs ---
    const clientJulien = creerClientTest(adresse);
    await creerCompte(clientJulien, JULIEN);
    await remplirProfilJulien(clientJulien);
    const idInterneJulien = await lireIdentifiantInterneJulien();
    await rechercherEtValider(clientJulien);
    const gpxJulien = await telechargerGpx(clientJulien);
    expect(gpxJulien.statut).toBe(200);

    // --- Sarah : profil vide, même tracé, même horloge ---
    const clientSarah = creerClientTest(adresse);
    await creerCompte(clientSarah, SARAH);
    await rechercherEtValider(clientSarah);
    const gpxSarah = await telechargerGpx(clientSarah);
    expect(gpxSarah.statut).toBe(200);

    const marqueurs = marqueursJulien(idInterneJulien);

    // Contrôle : les marqueurs n'apparaissent pas dans les géométries (fichier Sarah).
    for (const marqueur of marqueurs) {
      expect(
        contientSousChaineInsensible(gpxSarah.texte, marqueur),
        `marqueur « ${marqueur} » ne doit pas venir du référentiel (fichier Sarah)`,
      ).toBe(false);
      expect(contientSousChaineInsensible(gpxSarah.nomFichier, marqueur)).toBe(
        false,
      );
    }

    // Fichier / nom / en-tête de Julien sans valeurs marqueurs.
    const zonesJulien = [
      gpxJulien.texte,
      gpxJulien.nomFichier,
      gpxJulien.contentDisposition ?? "",
    ];
    for (const marqueur of marqueurs) {
      for (const zone of zonesJulien) {
        expect(
          contientSousChaineInsensible(zone, marqueur),
          `marqueur « ${marqueur} » trouvé dans le téléchargement de Julien`,
        ).toBe(false);
      }
    }

    // Aucun `time` sur points de trace ni points de passage.
    expect(pointsAvecElementTime(gpxJulien.texte)).toBe(0);
    expect(pointsAvecElementTime(gpxSarah.texte)).toBe(0);

    // Ni durée « 5 h 40 » ni heure d'arrivée « 11h40 ».
    expect(
      contientSousChaineInsensible(gpxJulien.texte, DUREE_AFFICHEE_JULIEN),
    ).toBe(false);
    expect(
      contientSousChaineInsensible(gpxJulien.texte, HEURE_ARRIVEE_ESTIMEE),
    ).toBe(false);
    expect(contientSousChaineInsensible(gpxJulien.texte, "5h40")).toBe(false);
    expect(contientSousChaineInsensible(gpxJulien.texte, "11:40")).toBe(false);

    // Identité octet pour octet + mêmes noms de fichier.
    expect(gpxJulien.corps.equals(gpxSarah.corps)).toBe(true);
    expect(gpxJulien.nomFichier).toBe(gpxSarah.nomFichier);
    expect(gpxJulien.nomFichier.length).toBeGreaterThan(0);
  });
});
