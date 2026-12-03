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
import type { DefinitionRoute } from "../../../src/types/http.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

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

const ID_S1 = "gpx15-sentier-s1";
const ID_S2 = "gpx15-sentier-s2";
const ID_S5 = "gpx15-sentier-s5";
const ID_J_POSSESSION = "gpx15-jonction-la-possession";
const ID_J_J1 = "gpx15-jonction-j1";
const ID_J_MAFATE = "gpx15-jonction-mafate";
const ID_J_BRULE = "gpx15-jonction-le-brule";
const ID_J_ROCHE = "gpx15-jonction-roche-ecrite";

const PT_POSSESSION = Object.freeze({ lon: 55.3352, lat: -20.9305 });
const PT_S1_MID = Object.freeze({ lon: 55.3427, lat: -20.9355 });
const PT_J1 = Object.freeze({ lon: 55.3502, lat: -20.9405 });
const PT_S2_M = Object.freeze({ lon: 55.3580, lat: -20.9450 });
const PT_MAFATE = Object.freeze({ lon: 55.3658, lat: -20.9495 });

const PT_BRULE = Object.freeze({ lon: 55.4250, lat: -20.9800 });
/** Point repère S5-m — Données CASE (tracé Julien). */
const PT_S5_M = Object.freeze({ lon: 55.4300, lat: -20.9850 });
const PT_S5_P3 = Object.freeze({ lon: 55.4350, lat: -20.9900 });
const PT_ROCHE = Object.freeze({ lon: 55.4400, lat: -20.9950 });

const TOLERANCE_COORD = 1e-5;

type AccesBdd = {
  query: (
    texte: string,
    valeurs?: readonly unknown[],
  ) => Promise<{ rows: Record<string, unknown>[]; rowCount?: number }>;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type PointWgs = { readonly lon: number; readonly lat: number };

type ReponseTelechargement = {
  readonly statut: number;
  readonly texte: string;
  readonly enTetes: string;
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

function contientRepere(points: readonly PointWgs[], repere: PointWgs): boolean {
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

  async function preparerReferentiels(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude)
       VALUES
         ($1, 'La Possession', $2, $3),
         ($4, 'J1', $5, $6),
         ($7, 'Mafate', $8, $9),
         ($10, 'Le Brûlé', $11, $12),
         ($13, 'Roche Écrite', $14, $15)`,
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
        ID_J_BRULE,
        PT_BRULE.lat,
        PT_BRULE.lon,
        ID_J_ROCHE,
        PT_ROCHE.lat,
        PT_ROCHE.lon,
      ],
    );
    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, jonction_depart_id, jonction_arrivee_id, geometrie
       ) VALUES
         ($1, 'S1', $2, $3, ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)),
         ($5, 'S2', $3, $6, ST_SetSRID(ST_GeomFromGeoJSON($7), 4326)),
         ($8, 'S5', $9, $10, ST_SetSRID(ST_GeomFromGeoJSON($11), 4326))`,
      [
        ID_S1,
        ID_J_POSSESSION,
        ID_J_J1,
        geoJsonLineString([PT_POSSESSION, PT_S1_MID, PT_J1]),
        ID_S2,
        ID_J_MAFATE,
        geoJsonLineString([PT_J1, PT_S2_M, PT_MAFATE]),
        ID_S5,
        ID_J_BRULE,
        ID_J_ROCHE,
        geoJsonLineString([PT_BRULE, PT_S5_M, PT_S5_P3, PT_ROCHE]),
      ],
    );
    await accesBdd.query(
      `INSERT INTO etats_sources_sentiers (sentier_id, etat, recue_le)
       VALUES ($1, $2, $3), ($4, $2, $3), ($5, $2, $3)`,
      [ID_S1, ETAT_SENTIER_OUVERT, INSTANT_ISO, ID_S2, ID_S5],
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
      `SELECT id::text AS id FROM comptes
        WHERE identifiant = $1 OR email = $1 OR courriel = $1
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
    reponse.headers.forEach((valeur, cle) => {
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
    const registre = registreRoutes as readonly DefinitionRoute[];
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
        (route as { schema?: unknown; schemaParams?: unknown; parametres?: unknown })
          .schemaParams ??
        (route as { parametres?: unknown }).parametres ??
        (route as { schema?: { params?: unknown } }).schema?.params;

      const texteParams = JSON.stringify(schemaParams ?? {});
      expect(texteParams).not.toMatch(MOTIF_PARAM_COMPTE_OU_TRACE);
      for (const nom of ["compte", "utilisateur", "trace", "userId", "compteId"]) {
        expect(
          new RegExp(`"${nom}"`, "i").test(texteParams),
          `registre : pas de paramètre « ${nom} » sur le téléchargement`,
        ).toBe(false);
      }
    }
  });
});
