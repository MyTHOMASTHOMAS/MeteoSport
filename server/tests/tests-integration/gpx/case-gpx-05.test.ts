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
import type { AccesBdd } from "../../../src/types/database.types.js";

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

const ID_S5 = uuidTest("gpx05-sentier-s5");
const ID_S7 = uuidTest("gpx05-sentier-s7");
const ID_J_MILIEU = uuidTest("gpx05-jonction-milieu");
const ID_PARCOURS_PILOTE = uuidTest("gpx05-parcours-pilote");
const ID_CRITERE_S7 = uuidTest("gpx05-critere-securite-s7");

const ZONE_SECTEUR = "gpx05-zone-secteur";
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

/** Le Brûlé + géométrie S5 puis S7 (repères pour le fichier téléchargé). */
const PT_BRULE = Object.freeze({ lon: 55.425, lat: -20.98, alt: 200 });
const PT_S5_M = Object.freeze({ lon: 55.43, lat: -20.985, alt: 250 });
const PT_MILIEU = Object.freeze({ lon: 55.435, lat: -20.99, alt: 300 });
const PT_S7_M = Object.freeze({ lon: 55.44, lat: -20.993, alt: 350 });
const PT_ARRIVEE = Object.freeze({ lon: 55.445, lat: -20.996, alt: 400 });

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

function lireIssue(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["issue", "statut", "resultat"] as const) {
    if (typeof e[cle] === "string") {
      return e[cle];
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
  if (
    Array.isArray(liste) &&
    liste.length > 0 &&
    typeof liste[0] === "object"
  ) {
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

  async function insererSerieMeteoZone(pluieMm: number): Promise<void> {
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
        [ZONE_SECTEUR, creneau, pluieMm, SOURCE_METEO, INSTANT_ISO],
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
  }

  /**
   * Référentiel : S5 puis S7 (~9,2 km), aucun itinéraire ≤ 8 km.
   * Aligné sur le MPD (activite, sentier, point_jonction, jonction_sentier).
   */
  async function preparerReferentielParcoursProche(): Promise<void> {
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
       VALUES ($1, 'Secteur GPX 05', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(0);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S5', $3::timestamptz),
         ($2, 'sentier', 'S7', $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S5, ID_S7, INSTANT_ISO],
    );

    const demiLongueurM = Math.round((DISTANCE_PARCOURS_PROCHE_KM * 1000) / 2);
    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), $3, 100, 0),
         ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($5), 4326), $6, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S5,
        geoJsonLineStringZ([PT_BRULE, PT_S5_M, PT_MILIEU]),
        demiLongueurM,
        ID_S7,
        geoJsonLineStringZ([PT_MILIEU, PT_S7_M, PT_ARRIVEE]),
        demiLongueurM,
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [ID_J_MILIEU, PT_MILIEU.lon, PT_MILIEU.lat, PT_MILIEU.alt],
    );

    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $2), ($1, $3)
       ON CONFLICT DO NOTHING`,
      [ID_J_MILIEU, ID_S5, ID_S7],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES ($1, 'Parcours S5-S7')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_PILOTE],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES ($1, 1, $2), ($1, 2, $3)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_PILOTE, ID_S5, ID_S7],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $3, $4, $5::timestamptz),
         ($2, $3, $4, $5::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [ID_S5, ID_S7, SOURCE_ETATS_SENTIERS, ETAT_SENTIER_OUVERT, INSTANT_ISO],
    );
  }

  async function desactiverS7ParRegleSecurite(): Promise<void> {
    await insererSerieMeteoZone(50);

    await accesBdd.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_CRITERE_S7,
        ID_S7,
        "regle de securite",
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

  /** Recherche départ Le Brûlé limitée à 8 km — Données / Gherkin. */
  async function rechercherDepuisLeBrule(client: ClientTest): Promise<unknown> {
    const reponse = await client.fetch("/api/trail/suggestion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_BRULE.lat,
          longitude: PT_BRULE.lon,
          libelle: "Le Brûlé",
        },
        heureDepart: INSTANT_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        mode: "distance",
        distanceKm: DISTANCE_MAX_KM,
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
    await accesBdd.query(`DELETE FROM critere_securite`);
    await accesBdd.query(`DELETE FROM parcours_sentier`);
    await accesBdd.query(`DELETE FROM parcours_pilote`);
    await accesBdd.query(`DELETE FROM jonction_sentier`);
    await accesBdd.query(`DELETE FROM point_jonction`);
    await accesBdd.query(`DELETE FROM etat_sentier_recu`);
    await accesBdd.query(`DELETE FROM serie_meteo`);
    await accesBdd.query(`DELETE FROM sentier`);
    await accesBdd.query(`DELETE FROM activite`);

    const reponse = await client.fetch("/api/trail/suggestion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        depart: {
          latitude: PT_BRULE.lat,
          longitude: PT_BRULE.lon,
          libelle: "Le Brûlé",
        },
        heureDepart: INSTANT_ISO,
        heureModifiee: false,
        typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
        mode: "distance",
        distanceKm: DISTANCE_MAX_KM,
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
