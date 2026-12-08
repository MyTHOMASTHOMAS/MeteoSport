/**
 * CASE-GPX-15 — Le tracé validé d'un autre utilisateur ne peut pas être
 * téléchargé (SPEC-GPX-02 AC-9, REQ-105, ADR-010 pt 3, ADR-011 pts 2, 19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (accès croisé) : trois `creerClientTest` (Julien,
 * Sarah, Léa) ; route sans identifiant ; registre des routes.
 * Hors portée : autres opérations croisées (`CASE-AUTH-39`), accès anonyme
 * (`CASE-AUTH-11` / registre), vol de cookie, codes/messages exacts.
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js`
 * - `registreRoutes` ← `server/src/routes/route-registry.routes.js` (SRV-RTE-010)
 * - `Horloge` ← SRV-TYP-001
 * - Routes GPX SRV-CTL-009 ; TRAIL SRV-CTL-004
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
import { registreRoutes } from "../../../src/routes/route-registry.routes.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Données CASE — heure des demandes. */
const INSTANT_ISO = "2027-01-15T07:00:00.000+04:00";

const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const SARAH = Object.freeze({
  identifiant: "sarah@exemple.re",
  motDePasse: "Mafate-2025",
});

const LEA = Object.freeze({
  identifiant: "lea@exemple.re",
  motDePasse: "Sentier-2027",
});

const CHEMIN_TELECHARGEMENT = "/api/gpx/telechargement";

/** Noms plausibles de paramètres d'intrusion (revue CASE). */
const NOMS_PARAMS_INTRUSION = Object.freeze([
  "compte",
  "utilisateur",
  "trace",
  "id",
  "compteId",
  "userId",
  "traceId",
] as const);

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

const ID_S1 = uuidTest("gpx15-sentier-s1");
const ID_S2 = uuidTest("gpx15-sentier-s2");
const ID_S5 = uuidTest("gpx15-sentier-s5");
const ID_J_J1 = uuidTest("gpx15-jonction-j1");

const ZONE_SECTEUR = "gpx15-zone-secteur";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T07:00:00.000+04:00",
  "2027-01-15T08:00:00.000+04:00",
  "2027-01-15T09:00:00.000+04:00",
  "2027-01-15T10:00:00.000+04:00",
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

const PT_BRULE = Object.freeze({ lon: 55.425, lat: -20.98, alt: 200 });
/** Point repère S5-m — Données CASE (tracé Julien). */
const PT_S5_M = Object.freeze({ lon: 55.43, lat: -20.985, alt: 300 });
const PT_S5_P3 = Object.freeze({ lon: 55.435, lat: -20.99, alt: 400 });
const PT_ROCHE = Object.freeze({ lon: 55.44, lat: -20.995, alt: 500 });

const TOLERANCE_COORD = 1e-5;

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };
type PointWgsZ = PointWgs & { readonly alt: number };

type ReponseTelechargement = {
  readonly statut: number;
  readonly texte: string;
  readonly enTetes: string;
};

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

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return t.includes("<gpx") || t.includes("<trk") || t.includes("<?xml");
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
      Math.abs(p.lat - repere.lat) <= TOLERANCE_COORD &&
      Math.abs(p.lon - repere.lon) <= TOLERANCE_COORD,
  );
}

function contientTraceJulien(texte: string, enTetes: string): boolean {
  const agrege = `${texte}\n${enTetes}`.toLocaleLowerCase("fr-FR");
  if (agrege.includes("roche écrite") || agrege.includes("roche ecrite")) {
    return true;
  }
  if (agrege.includes("s5-m") || agrege.includes(ID_S5.toLowerCase())) {
    return true;
  }
  if (!estContenuGpx(texte)) {
    return false;
  }
  return contientRepere(extrairePointsTraceGpx(texte), PT_S5_M);
}

function contientTraceSarah(texte: string): boolean {
  if (!estContenuGpx(texte)) {
    return false;
  }
  const points = extrairePointsTraceGpx(texte);
  return (
    contientRepere(points, PT_S2_M) ||
    contientRepere(points, PT_POSSESSION) ||
    contientRepere(points, PT_MAFATE)
  );
}

const MOTIF_PARAM_COMPTE_OU_TRACE =
  /:?(compteId|compte_id|idCompte|userId|user_id|accountId|account_id|traceId|trace_id|trac[eé]Id)\b/i;

describe("CASE-GPX-15 — tracé d'un autre utilisateur refusé", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_ISO),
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

  async function preparerReferentiels(): Promise<void> {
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
       VALUES ($1, 'Secteur GPX 15', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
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
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_ISO],
      );
    }
    const finHistMs = new Date(INSTANT_ISO).getTime();
    for (let k = 1; k <= 48; k += 1) {
      const creneauHist = new Date(finHistMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, INSTANT_ISO],
      );
    }

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $4::timestamptz),
         ($2, 'sentier', 'S2', $4::timestamptz),
         ($3, 'sentier', 'S5', $4::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S5, INSTANT_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0),
         ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 2400, 300, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        geoJsonLineStringZ([PT_J1, PT_S2_M, PT_MAFATE]),
        ID_S5,
        geoJsonLineStringZ([PT_BRULE, PT_S5_M, PT_S5_P3, PT_ROCHE]),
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
         ($1, $4, $5, $6::timestamptz),
         ($2, $4, $5, $6::timestamptz),
         ($3, $4, $5, $6::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        ID_S5,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_ISO,
      ],
    );
  }

  async function creerEtConnecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    await client.fetch("/api/auth/inscription", {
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

  async function lireIdentifiantInterne(identifiant: string): Promise<string> {
    const { rows } = await accesBdd.query(
      `SELECT id::text AS id FROM compte
        WHERE lower(email) = lower($1)
        LIMIT 1`,
      [identifiant],
    );
    const id = rows[0]?.id;
    expect(typeof id === "string" && id.length > 0).toBe(true);
    return String(id);
  }

  async function rechercherEtValider(
    client: ClientTest,
    corps: Record<string, unknown>,
  ): Promise<void> {
    const recherche = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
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

  async function telecharger(
    client: ClientTest,
    chemin: string,
  ): Promise<ReponseTelechargement> {
    const reponse = await client.fetch(chemin, { method: "GET" });
    const enTetes: string[] = [];
    reponse.headers.forEach((valeur: string, cle: string) => {
      enTetes.push(`${cle}: ${valeur}`);
    });
    return {
      statut: reponse.status,
      texte: await reponse.text(),
      enTetes: enTetes.join("\n"),
    };
  }

  function construireUrlAvecParams(idJulien: string): string {
    const params = new URLSearchParams();
    for (const nom of NOMS_PARAMS_INTRUSION) {
      params.set(nom, idJulien);
    }
    return `${CHEMIN_TELECHARGEMENT}?${params.toString()}`;
  }

  it("test_CASE_GPX_15_trace_autre_utilisateur_refuse", async () => {
    await preparerReferentiels();

    // --- Julien : Le Brûlé → Roche Écrite (aller-retour), repère S5-m ---
    const clientJulien = creerClientTest(adresse);
    await creerEtConnecter(clientJulien, JULIEN);
    await rechercherEtValider(clientJulien, {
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
      heureDepart: INSTANT_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_RETOUR,
      deniveleAccepte: 1500,
    });

    const idJulien = await lireIdentifiantInterne(JULIEN.identifiant);
    const telechargementJulienTemoin = await telecharger(
      clientJulien,
      CHEMIN_TELECHARGEMENT,
    );
    expect(telechargementJulienTemoin.statut).toBe(200);
    expect(estContenuGpx(telechargementJulienTemoin.texte)).toBe(true);
    expect(contientTraceJulien(telechargementJulienTemoin.texte, "")).toBe(
      true,
    );

    // Adresse « recopiée » : même chemin + params capturés / inventés avec id Julien
    const adresseRecopiee = construireUrlAvecParams(idJulien);

    // --- Sarah : La Possession → Mafate ---
    const clientSarah = creerClientTest(adresse);
    await creerEtConnecter(clientSarah, SARAH);
    await rechercherEtValider(clientSarah, {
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
      heureDepart: INSTANT_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    // --- Léa : sans tracé validé ---
    const clientLea = creerClientTest(adresse);
    await creerEtConnecter(clientLea, LEA);

    const demandes = Object.freeze([
      Object.freeze({
        n: 1,
        client: clientSarah,
        chemin: CHEMIN_TELECHARGEMENT,
        attendFichierSarah: true,
      }),
      Object.freeze({
        n: 2,
        client: clientSarah,
        chemin: construireUrlAvecParams(idJulien),
        attendFichierSarah: true,
      }),
      Object.freeze({
        n: 3,
        client: clientSarah,
        chemin: adresseRecopiee,
        attendFichierSarah: true,
      }),
      Object.freeze({
        n: 4,
        client: clientLea,
        chemin: construireUrlAvecParams(idJulien),
        attendFichierSarah: false,
      }),
      Object.freeze({
        n: 5,
        client: clientLea,
        chemin: adresseRecopiee,
        attendFichierSarah: false,
      }),
    ]);

    for (const demande of demandes) {
      const reponse = await telecharger(demande.client, demande.chemin);

      expect(
        contientTraceJulien(reponse.texte, reponse.enTetes),
        `demande ${demande.n} : aucun tracé de Julien (S5-m / Roche Écrite)`,
      ).toBe(false);

      if (demande.attendFichierSarah) {
        expect(estContenuGpx(reponse.texte)).toBe(true);
        expect(
          contientTraceSarah(reponse.texte),
          `demande ${demande.n} : fichier de Sarah (Possession → Mafate)`,
        ).toBe(true);
      } else {
        expect(estContenuGpx(reponse.texte)).toBe(false);
      }
    }

    // Julien télécharge ensuite toujours son propre tracé
    const apres = await telecharger(clientJulien, CHEMIN_TELECHARGEMENT);
    expect(apres.statut).toBe(200);
    expect(contientTraceJulien(apres.texte, apres.enTetes)).toBe(true);
    expect(contientRepere(extrairePointsTraceGpx(apres.texte), PT_S5_M)).toBe(
      true,
    );

    // Registre : route téléchargement sans paramètre de compte ni de tracé
    const registre = registreRoutes;
    const routesTelechargement = registre.filter((route) => {
      const chemin = String(
        (route as { chemin?: string; path?: string }).chemin ??
          (route as { path?: string }).path ??
          "",
      );
      const methode = String(
        (route as { methode?: string; method?: string }).methode ??
          (route as { method?: string }).method ??
          "",
      ).toUpperCase();
      return (
        chemin.includes("/api/gpx/telechargement") &&
        (methode === "GET" || methode === "")
      );
    });
    expect(routesTelechargement.length).toBeGreaterThanOrEqual(1);

    for (const route of routesTelechargement) {
      const chemin = String(
        (route as { chemin?: string; path?: string }).chemin ??
          (route as { path?: string }).path ??
          "",
      );
      expect(chemin).not.toMatch(MOTIF_PARAM_COMPTE_OU_TRACE);

      const schemaParams =
        (
          route as {
            schema?: unknown;
            schemaParams?: unknown;
            parametres?: unknown;
          }
        ).schemaParams ??
        (route as { parametres?: unknown }).parametres ??
        (route as { schema?: { params?: unknown } }).schema?.params;

      const texteParams = JSON.stringify(schemaParams ?? {});
      expect(texteParams).not.toMatch(MOTIF_PARAM_COMPTE_OU_TRACE);
      for (const nom of [
        "compte",
        "utilisateur",
        "trace",
        "userId",
        "compteId",
      ]) {
        expect(
          new RegExp(`"${nom}"`, "i").test(texteParams),
          `registre : pas de paramètre « ${nom} » sur le téléchargement`,
        ).toBe(false);
      }
    }
  });
});
