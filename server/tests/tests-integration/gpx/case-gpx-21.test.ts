/**
 * CASE-GPX-21 — Session expirée : aucun fichier, tracé validé perdu
 * (SPEC-GPX-02 AC-10, R-16, SPEC-AUTH-02, ADR-010 pt 2, ADR-011 pts 2, 6).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API : deux `creerClientTest` (appareils A et B) pour
 * Julien ; durée d'inactivité lue dans les paramètres ; expiration via
 * colonne `expire` + `vi.setSystemTime` (ADR-011 §6), sans attente réelle.
 * Hors portée : expiration à la validation (`CASE-AUTH-14`), UI connexion
 * (`CASE-AUTH-74`), perte à la déconnexion volontaire (ADR-010 pt 2).
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js` (signature-server-src.md)
 * - `Horloge` ← `server/src/types/clock.types.js` (SRV-TYP-001)
 * - Routes GPX `POST /api/gpx/validation`, `GET /api/gpx/telechargement`
 *   ← SRV-CTL-009 ; `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - Tracé validé rangé en session uniquement (SRV-TYP-015, ADR-010 pt 2)
 * - Constantes SHD-CST-004 ; helpers ADR-011 + `alignerExpirationSessions`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import {
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { alignerExpirationSessions } from "../../helpers/aligner-expiration-sessions.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Dernière activité A et B — validation (Données CASE, La Réunion). */
const INSTANT_VALIDATION_ISO = "2027-01-15T10:00:00.000+04:00";

/** Durée d'inactivité fixée par les paramètres du test (7 jours). */
const DUREE_INACTIVITE_JOURS = 7;
const MINUTE_MS = 60_000;
const JOUR_MS = 24 * 60 * MINUTE_MS;

const JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const CHEMIN_INSCRIPTION = "/api/auth/inscription";
const CHEMIN_CONNEXION = "/api/auth/connexion";
const CHEMIN_TELECHARGEMENT = "/api/gpx/telechargement";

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

const ID_S1 = uuidTest("gpx21-sentier-s1");
const ID_S2 = uuidTest("gpx21-sentier-s2");
const ID_J_J1 = uuidTest("gpx21-jonction-j1");

const ZONE_SECTEUR = "gpx21-zone-secteur";
const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T10:00:00.000+04:00",
  "2027-01-15T11:00:00.000+04:00",
  "2027-01-15T12:00:00.000+04:00",
  "2027-01-15T13:00:00.000+04:00",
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

type ServiceParametresTest = {
  lire?: (cle: string) => unknown;
  obtenir?: (cle: string) => unknown;
  ecrire?: (cle: string, valeur: unknown) => unknown;
  definir?: (cle: string, valeur: unknown) => unknown;
};

type ReponseTelechargement = {
  readonly statut: number;
  readonly texte: string;
};

function geoJsonLineStringZ(
  points: readonly {
    readonly lon: number;
    readonly lat: number;
    readonly alt: number;
  }[],
): string {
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

function inviteReconnecter(texte: string): boolean {
  return /reconnect|se\s+connecter|connectez[-\s]?vous|session\s+expir/i.test(
    texte,
  );
}

function inviteValiderTrace(texte: string): boolean {
  return /valid(er|ation).*trac[eé]|trac[eé].*valid/i.test(texte);
}

async function lireDureeInactiviteMs(
  serviceParametres: ServiceParametresTest | undefined,
  accesBdd: AccesBdd,
  dependances: Record<string, unknown>,
): Promise<number> {
  const cles = Object.freeze([
    "AUTH.duree_inactivite_session_j",
    "duree_inactivite_session_jours",
    "session.duree_inactivite_jours",
    "auth.duree_inactivite_jours",
    "session.maxAge_jours",
    "duree_inactivite_session_ms",
    "session.duree_inactivite_ms",
  ]);

  const candidats: unknown[] = [
    dependances.dureeInactiviteSessionMs,
    dependances.dureeInactiviteSessionJours,
    (
      dependances.configSession as
        { dureeInactiviteJours?: unknown } | undefined
    )?.dureeInactiviteJours,
    (dependances.configSession as { maxAgeMs?: unknown } | undefined)?.maxAgeMs,
  ];

  if (serviceParametres) {
    const lecteur = serviceParametres.lire ?? serviceParametres.obtenir;
    if (lecteur) {
      for (const cle of cles) {
        candidats.push(await lecteur.call(serviceParametres, cle));
      }
    }
  }

  for (const cle of cles) {
    try {
      const resultat = await accesBdd.query(
        `SELECT valeur FROM parametre WHERE cle = $1 LIMIT 1`,
        [cle],
      );
      candidats.push(resultat.rows[0]?.valeur);
    } catch {
      // table absente en phase rouge : on continue sur les autres sources
    }
  }

  for (const brut of candidats) {
    if (brut === null || brut === undefined) {
      continue;
    }
    const objet =
      typeof brut === "object" && brut !== null && "valeur" in brut
        ? brut.valeur
        : brut;
    const nombre =
      typeof objet === "number"
        ? objet
        : typeof objet === "string"
          ? Number(objet)
          : Number.NaN;
    if (!Number.isFinite(nombre) || nombre <= 0) {
      continue;
    }
    if (nombre <= 366) {
      return nombre * JOUR_MS;
    }
    return nombre;
  }

  throw new Error(
    "durée d'inactivité de session introuvable dans les paramètres du test",
  );
}

describe("CASE-GPX-21 — session expirée : aucun fichier, tracé perdu", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let instantCourant: Date;
  let horloge: Horloge;
  let serviceParametres: ServiceParametresTest | undefined;
  let dependances: Record<string, unknown>;

  beforeAll(async () => {
    instantCourant = new Date(INSTANT_VALIDATION_ISO);
    vi.useFakeTimers({ shouldAdvanceTime: false });
    vi.setSystemTime(instantCourant);

    horloge = {
      maintenant: () => new Date(instantCourant.getTime()),
    };

    dependances = creerDependancesTest({
      horloge,
      dureeInactiviteSessionJours: DUREE_INACTIVITE_JOURS,
      configSession: Object.freeze({
        dureeInactiviteJours: DUREE_INACTIVITE_JOURS,
      }),
    }) as unknown as Record<string, unknown>;

    accesBdd = dependances.accesBdd as AccesBdd;
    serviceParametres = dependances.serviceParametres as
      ServiceParametresTest | undefined;

    const ecrivain = serviceParametres?.ecrire ?? serviceParametres?.definir;
    if (ecrivain && serviceParametres) {
      await ecrivain.call(
        serviceParametres,
        "duree_inactivite_session_jours",
        DUREE_INACTIVITE_JOURS,
      );
    }

    const application = creerApplication(
      dependances as unknown as Parameters<typeof creerApplication>[0],
    );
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
    vi.useRealTimers();
  });

  beforeEach(async () => {
    instantCourant = new Date(INSTANT_VALIDATION_ISO);
    vi.setSystemTime(instantCourant);
    await reinitialiserBaseTest(accesBdd);
  });

  afterEach(() => {
    vi.setSystemTime(instantCourant);
  });

  function avancerHorloge(vers: Date): void {
    instantCourant = new Date(vers.getTime());
    vi.setSystemTime(instantCourant);
  }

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
       VALUES ($1, 'Secteur GPX 21', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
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
        [ZONE_SECTEUR, creneau, SOURCE_METEO, INSTANT_VALIDATION_ISO],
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
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, INSTANT_VALIDATION_ISO],
      );
    }

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $3::timestamptz),
         ($2, 'sentier', 'S2', $3::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, INSTANT_VALIDATION_ISO],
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
        INSTANT_VALIDATION_ISO,
      ],
    );
  }

  async function inscrireJulien(): Promise<void> {
    const clientSetup = creerClientTest(adresse);
    const inscription = await clientSetup.fetch(CHEMIN_INSCRIPTION, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
        attestationAge: true,
        acceptationCgu: true,
        consentement: true,
        classementSports: ["trail", "peche"],
      }),
    });
    expect(inscription.status).toBeGreaterThanOrEqual(200);
    expect(inscription.status).toBeLessThan(300);
  }

  async function connecter(client: ClientTest): Promise<void> {
    const connexion = await client.fetch(CHEMIN_CONNEXION, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: JULIEN.identifiant,
        motDePasse: JULIEN.motDePasse,
      }),
    });
    expect(connexion.status).toBe(200);
  }

  async function rechercherEtValiderPossessionMafate(
    client: ClientTest,
  ): Promise<void> {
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
        heureDepart: INSTANT_VALIDATION_ISO,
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

  async function telecharger(
    client: ClientTest,
  ): Promise<ReponseTelechargement> {
    const reponse = await client.fetch(CHEMIN_TELECHARGEMENT, {
      method: "GET",
    });
    return {
      statut: reponse.status,
      texte: await reponse.text(),
    };
  }

  it("test_CASE_GPX_21_session_expiree_aucun_fichier_trace_perdu", async () => {
    await preparerReferentiels();

    // Étant donné — durée d'inactivité fixée / lue (7 jours → 10 080 min)
    const dureeMs = await lireDureeInactiviteMs(
      serviceParametres,
      accesBdd,
      dependances,
    );
    expect(dureeMs).toBe(DUREE_INACTIVITE_JOURS * JOUR_MS);
    expect(dureeMs / MINUTE_MS).toBe(10_080);

    const instantValidation = new Date(INSTANT_VALIDATION_ISO);
    const instantA = new Date(
      instantValidation.getTime() + dureeMs - MINUTE_MS,
    );
    const instantB = new Date(
      instantValidation.getTime() + dureeMs + MINUTE_MS,
    );
    // Contrôle des dates CASE (22/01/2027 09:59 et 10:01 La Réunion)
    expect(instantA.toISOString()).toBe(
      new Date("2027-01-22T09:59:00.000+04:00").toISOString(),
    );
    expect(instantB.toISOString()).toBe(
      new Date("2027-01-22T10:01:00.000+04:00").toISOString(),
    );

    await inscrireJulien();

    // Julien connecté sur A et B à 10h00 — même tracé validé, aucune activité ensuite
    const clientA = creerClientTest(adresse);
    const clientB = creerClientTest(adresse);

    await connecter(clientA);
    await rechercherEtValiderPossessionMafate(clientA);

    await connecter(clientB);
    await rechercherEtValiderPossessionMafate(clientB);

    // Aligne expire = dernière activité + durée (ADR-011 §6) — pas de DELETE
    await alignerExpirationSessions(accesBdd, {
      maintenant: horloge.maintenant(),
      dureeMs,
    });

    // Quand — A demande le fichier 1 minute avant l'échéance (10 079 min)
    avancerHorloge(instantA);
    const decalageHeuresAMs =
      Math.round(
        (instantA.getTime() - instantValidation.getTime()) / 3_600_000,
      ) * 3_600_000;
    await accesBdd.query(
      `UPDATE etat_sentier_recu SET maj_le = $1::timestamptz`,
      [instantA.toISOString()],
    );
    await accesBdd.query(
      `UPDATE serie_meteo
          SET creneau = creneau + ($2 * interval '1 millisecond'),
              maj_le = $1::timestamptz`,
      [instantA.toISOString(), decalageHeuresAMs],
    );
    const finHistAMs = Math.floor(instantA.getTime() / 3_600_000) * 3_600_000;
    await accesBdd.query(`DELETE FROM historique_pluie WHERE zone_id = $1`, [
      ZONE_SECTEUR,
    ]);
    for (let k = 0; k <= 49; k += 1) {
      const creneauHist = new Date(finHistAMs - k * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau) DO UPDATE
           SET hauteur = EXCLUDED.hauteur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [ZONE_SECTEUR, creneauHist, SOURCE_METEO, instantA.toISOString()],
      );
    }
    const dlA = await telecharger(clientA);
    // Alors — le fichier est remis
    expect(dlA.statut).toBe(200);
    expect(estContenuGpx(dlA.texte)).toBe(true);

    // Quand — B demande le fichier 1 minute après l'échéance (10 081 min)
    avancerHorloge(instantB);
    const dlBExpire = await telecharger(clientB);
    // Alors — aucun fichier ; invitation à se reconnecter (R-16)
    // (CASE : pas de code HTTP inventé — seulement refus + message)
    expect(estContenuGpx(dlBExpire.texte)).toBe(false);
    expect(
      dlBExpire.statut < 200 || dlBExpire.statut >= 300,
      "téléchargement session expirée doit être refusé",
    ).toBe(true);
    expect(inviteReconnecter(dlBExpire.texte)).toBe(true);

    // Quand — Julien se reconnecte sur B et redemande le fichier
    await connecter(clientB);
    const dlBApres = await telecharger(clientB);
    // Alors — aucun fichier (tracé validé perdu avec la session) ; invitation à valider
    expect(estContenuGpx(dlBApres.texte)).toBe(false);
    expect(dlBApres.statut).not.toBe(200);
    expect(inviteValiderTrace(dlBApres.texte)).toBe(true);
  });
});
