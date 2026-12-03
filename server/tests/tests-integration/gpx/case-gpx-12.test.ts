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

const ID_S1 = "gpx12-sentier-s1";
const ID_S2 = "gpx12-sentier-s2";
const ID_J_POSSESSION = "gpx12-jonction-la-possession";
const ID_J_J1 = "gpx12-jonction-j1";
const ID_J_MAFATE = "gpx12-jonction-mafate";

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };

type TelechargementGpx = {
  readonly statut: number;
  readonly corps: Buffer;
  readonly texte: string;
  readonly contentDisposition: string | null;
  readonly nomFichier: string;
};

function geoJsonLineString(points: readonly PointWgs[]): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat]),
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
    if (/<time\b/i.test(bloc[0]!)) {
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

  async function preparerReferentielPossessionMafate(): Promise<void> {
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
      [ID_S1, ETAT_SENTIER_OUVERT, INSTANT_TELECHARGEMENT_ISO, ID_S2],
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
      `SELECT id::text AS id FROM comptes
        WHERE identifiant = $1 OR email = $1 OR courriel = $1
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

  async function telechargerGpx(client: ClientTest): Promise<TelechargementGpx> {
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
      expect(
        contientSousChaineInsensible(gpxSarah.nomFichier, marqueur),
      ).toBe(false);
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
    expect(contientSousChaineInsensible(gpxJulien.texte, DUREE_AFFICHEE_JULIEN)).toBe(
      false,
    );
    expect(contientSousChaineInsensible(gpxJulien.texte, HEURE_ARRIVEE_ESTIMEE)).toBe(
      false,
    );
    expect(contientSousChaineInsensible(gpxJulien.texte, "5h40")).toBe(false);
    expect(contientSousChaineInsensible(gpxJulien.texte, "11:40")).toBe(false);

    // Identité octet pour octet + mêmes noms de fichier.
    expect(gpxJulien.corps.equals(gpxSarah.corps)).toBe(true);
    expect(gpxJulien.nomFichier).toBe(gpxSarah.nomFichier);
    expect(gpxJulien.nomFichier.length).toBeGreaterThan(0);
  });
});
