/**
 * CASE-METEO-08 — Nouveau découpage appliqué au redémarrage
 * (SPEC-METEO-02 AC-2, REQ-108, contrainte 7 ; P-13 ; ADR-003, ADR-007,
 * ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + `db-test` (TZ=UTC) ; seul le fichier
 * GeoJSON de découpage change ; même base / référentiel aux 3 étapes.
 *
 * Frontière : autres params → ARCH-16 ; chevauchement → METEO-09 / ARCH-17 ;
 * zone retirée → METEO-33 / ARCH-18 ; limite ponctuelle → METEO-07 / 38 ;
 * historique pluies → METEO-42.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← `server/src/app.js` (SRV-ROOT, `signature-server-src.md`)
 * - `Horloge` ← SRV-TYP-001 ; `SourceExterne` ← SRV-TYP-008 ;
 *   `LecteurDonneesDemarrage` ← SRV-TYP-013 (`signature-server-fondations.md`)
 * - Collecte ← SRV-SVC-021 ; lecture cache ← SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Routes trail / spot / zone ← SRV-CTL-004, SRV-CTL-007, SRV-CTL-006
 *   (`signature-server-controllers.md`)
 * - Schéma découpage ← SRV-CFG-003 (`signature-server-config.md`)
 * - Helpers test ← `creerClientTest`, `creerDependancesTest`,
 *   `reinitialiserBaseTest` (ADR-011 pt 2)
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type {
  SecteurCollecte,
  SourceExterne,
} from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Horloge — Données CASE (15/01/2027 08h00 La Réunion, processus TZ=UTC). */
const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const HEURE_HORLOGE = "08:00";
const HEURE_PASSAGE = "09:00";
const INSTANT_ISO = `${JOUR}T${HEURE_HORLOGE}:00.000${FUSEAU}`;
const MAJ_ISO = INSTANT_ISO;

const FUSEAU_PROCESSUS = "UTC";
const AGE_MAX_HEURES = 6;
const ID_SOURCE = "src-previsions-meteo08";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo08@exemple.re",
  motDePasse: "Sentier-2027",
});

function uuidTest(cle: string): string {
  let h0 = 0x811c9dc5;
  let h1 = 0x9e3779b1;
  let h2 = 0x85ebca6b;
  let h3 = 0xc2b2ae35;
  for (let i = 0; i < cle.length; i += 1) {
    const c = cle.charCodeAt(i);
    h0 = Math.imul(h0 ^ c, 0x01000193) >>> 0;
    h1 = Math.imul(h1 ^ (c + 131), 0x01000193) >>> 0;
    h2 = Math.imul(h2 ^ (c + 263), 0x01000193) >>> 0;
    h3 = Math.imul(h3 ^ (c + 397), 0x01000193) >>> 0;
  }
  const hex =
    h0.toString(16).padStart(8, "0") +
    h1.toString(16).padStart(8, "0") +
    h2.toString(16).padStart(8, "0") +
    h3.toString(16).padStart(8, "0");
  const variant = (
    (Number.parseInt(hex.slice(16, 17), 16) & 0x3) |
    0x8
  ).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** Sentiers / spots — Gherkin. */
const ID_S1 = uuidTest("meteo08-sentier-s1");
const ID_S2 = uuidTest("meteo08-sentier-s2");
const ID_P1 = uuidTest("meteo08-spot-p1");
const ID_P2 = uuidTest("meteo08-spot-p2");
const NOM_S1 = "S1";
const NOM_S2 = "S2";
const NOM_P1 = "P1";
const NOM_P2 = "P2";
const ID_J_S1_A = uuidTest("meteo08-jonction-s1-a");
const ID_J_S1_B = uuidTest("meteo08-jonction-s1-b");
const ID_J_S2_A = uuidTest("meteo08-jonction-s2-a");
const ID_J_S2_B = uuidTest("meteo08-jonction-s2-b");

const ALT_S1_M = 1400;
const ALT_S2_M = 1000;

const LAT_SUD = -21.05;
const LAT_NORD = -20.95;
const LON_P1 = 55.48;
const LON_P2 = 55.42;

/** Températures prévues à 09h00 — Gherkin / Résultat attendu. */
const TEMPS_DECOUPAGE_1 = Object.freeze({
  "bas-1": 24,
  "haut-1": 15,
  "ouest-1": 28,
  "est-1": 26,
});

const TEMPS_DECOUPAGE_2 = Object.freeze({
  "bas-2": 23,
  "haut-2": 14,
  "ouest-2": 27,
  "est-2": 25,
});

/** Attentes par étape — Gherkin. */
const ATTENTES = Object.freeze({
  etapes1et2: Object.freeze({
    S1: 24,
    S2: 24,
    P1: 28,
    P2: 28,
  }),
  etape3: Object.freeze({
    S1: 14,
    S2: 23,
    P1: 25,
    P2: 27,
  }),
});

const ANCIENS_IDS = Object.freeze([
  "bas-1",
  "haut-1",
  "ouest-1",
  "est-1",
] as const);

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type ClientTest = ReturnType<typeof creerClientTest>;

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureZoneGeoJson = {
  readonly type: "Feature";
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: PolygoneGeoJson;
};

type FeatureCollectionGeoJson = {
  readonly type: "FeatureCollection";
  readonly features: readonly FeatureZoneGeoJson[];
};

type FichierDecoupageMutable = {
  contenu: FeatureCollectionGeoJson;
};

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourcePrevisionsSimulee = Omit<
  SourceExterne,
  "collecter" | "typeDonnee"
> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  temperaturesParZone: Readonly<Record<string, number>>;
  repondre: (
    temperaturesParZone: Readonly<Record<string, number>>,
    dateProducteur: string,
  ) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  source: SourcePrevisionsSimulee;
  fichierDecoupage: FichierDecoupageMutable;
  dependances: Record<string, unknown>;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type TemperaturesConsultees = {
  readonly S1: number | null;
  readonly S2: number | null;
  readonly P1: number | null;
  readonly P2: number | null;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") {
    return valeur;
  }
  if (Object.isFrozen(valeur)) {
    return valeur;
  }
  for (const enfant of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(enfant);
  }
  return Object.freeze(valeur);
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (valeur: string) => {
      instant = new Date(valeur);
    },
  };
}

function polygoneRect(
  lonMin: number,
  latMin: number,
  lonMax: number,
  latMax: number,
): PolygoneGeoJson {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, latMin],
        [lonMax, latMin],
        [lonMax, latMax],
        [lonMin, latMax],
        [lonMin, latMin],
      ],
    ],
  });
}

function featureZone(options: {
  identifiant: string;
  geometry: PolygoneGeoJson;
  type: "commune" | "secteur_altitude" | "station";
  altitudeMin?: number | null;
  altitudeMax?: number | null;
}): FeatureZoneGeoJson {
  const properties: Record<string, unknown> = {
    identifiant: options.identifiant,
    nom: options.identifiant,
    type: options.type,
  };
  if (options.altitudeMin !== undefined) {
    properties.altitudeMin = options.altitudeMin;
  }
  if (options.altitudeMax !== undefined) {
    properties.altitudeMax = options.altitudeMax;
  }
  return gelerProfond({
    type: "Feature" as const,
    id: options.identifiant,
    properties,
    geometry: options.geometry,
  });
}

/** Premier découpage — Gherkin (limite 1 500 m, frontière 55,50°). */
function decoupage1(): FeatureCollectionGeoJson {
  const empriseSud = polygoneRect(55.4, -21.1, 55.6, -21.0);
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      featureZone({
        identifiant: "bas-1",
        type: "secteur_altitude",
        geometry: empriseSud,
        altitudeMin: null,
        altitudeMax: 1500,
      }),
      featureZone({
        identifiant: "haut-1",
        type: "secteur_altitude",
        geometry: structuredClone(empriseSud),
        altitudeMin: 1500,
        altitudeMax: null,
      }),
      featureZone({
        identifiant: "ouest-1",
        type: "commune",
        geometry: polygoneRect(55.4, -21.0, 55.5, -20.9),
        altitudeMin: null,
        altitudeMax: null,
      }),
      featureZone({
        identifiant: "est-1",
        type: "commune",
        geometry: polygoneRect(55.5, -21.0, 55.6, -20.9),
        altitudeMin: null,
        altitudeMax: null,
      }),
    ],
  });
}

/** Second découpage — Gherkin (limite 1 300 m, frontière 55,45° ; nouveaux ids P-13). */
function decoupage2(): FeatureCollectionGeoJson {
  const empriseSud = polygoneRect(55.4, -21.1, 55.6, -21.0);
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      featureZone({
        identifiant: "bas-2",
        type: "secteur_altitude",
        geometry: empriseSud,
        altitudeMin: null,
        altitudeMax: 1300,
      }),
      featureZone({
        identifiant: "haut-2",
        type: "secteur_altitude",
        geometry: structuredClone(empriseSud),
        altitudeMin: 1300,
        altitudeMax: null,
      }),
      featureZone({
        identifiant: "ouest-2",
        type: "commune",
        geometry: polygoneRect(55.4, -21.0, 55.45, -20.9),
        altitudeMin: null,
        altitudeMax: null,
      }),
      featureZone({
        identifiant: "est-2",
        type: "commune",
        geometry: polygoneRect(55.45, -21.0, 55.6, -20.9),
        altitudeMin: null,
        altitudeMax: null,
      }),
    ],
  });
}

function creerLecteurDecoupageMutable(
  fichier: FichierDecoupageMutable,
): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo08-valide-pour-tests",
    COOKIE_SECURE: "false",
    LOG_LEVEL: "info",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_MODEL: "stub",
    IA_ACTIVE: "false",
    METEO_FRANCE_API_KEY: "stub-mf",
    CHEMIN_DECOUPAGE_METEO: "server/data/weather-zones.geojson",
  });

  return {
    lireEnvironnementBrut: () => ({ ...env }),
    lireFichierTexte: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return Promise.resolve(JSON.stringify(fichier.contenu));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson") ||
        chemin.endsWith(".geojson")
      ) {
        return Promise.resolve(structuredClone(fichier.contenu));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function creerSourcePrevisions(): SourcePrevisionsSimulee {
  const source: SourcePrevisionsSimulee = {
    id: ID_SOURCE,
    temperaturesParZone: {},
    repondre(temperaturesParZone, _dateProducteur) {
      source.temperaturesParZone = temperaturesParZone;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const temperatureC = source.temperaturesParZone[zoneId];
      if (temperatureC === undefined) {
        return Promise.reject(
          Object.assign(new Error(`zone inconnue ${zoneId}`), {
            code: "ZONE_INCONNUE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: MAJ_ISO,
          dateReception: MAJ_ISO,
          donnees: Object.freeze({
            zoneId,
            previsionsHoraires: Object.freeze([
              Object.freeze({
                heure: HEURE_PASSAGE,
                temperatureC,
              }),
            ]),
          }),
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test prévisions', 'Prévisions horaires', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    [ID_SOURCE],
  );

  // Sentiers S1 / S2 entièrement dans l'emprise sud — altitudes constantes.
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint(55.42, $2, $3), 4326)),
       ($4, ST_SetSRID(ST_MakePoint(55.58, $2, $3), 4326)),
       ($5, ST_SetSRID(ST_MakePoint(55.42, $2, $6), 4326)),
       ($7, ST_SetSRID(ST_MakePoint(55.58, $2, $6), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_S1_A, LAT_SUD, ALT_S1_M, ID_J_S1_B, ID_J_S2_A, ALT_S2_M, ID_J_S2_B],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $9::timestamptz),
       ($3, 'sentier', $4, $9::timestamptz),
       ($5, 'spot_peche', $6, $9::timestamptz),
       ($7, 'spot_peche', $8, $9::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, NOM_S1, ID_S2, NOM_S2, ID_P1, NOM_P1, ID_P2, NOM_P2, INSTANT_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES
       ($1, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 16000, 0, 0),
       ($3, 'sentier', 'T2', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 16000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [55.42, LAT_SUD, ALT_S1_M],
          [55.58, LAT_SUD, ALT_S1_M],
        ],
      }),
      ID_S2,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [55.42, LAT_SUD, ALT_S2_M],
          [55.58, LAT_SUD, ALT_S2_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $5), ($2, $5), ($3, $6), ($4, $6)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_S1_A, ID_J_S1_B, ID_J_S2_A, ID_J_S2_B, ID_S1, ID_S2],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($3, $2, 0), 4326), NULL, NULL),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($6, $5, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [ID_P1, LAT_NORD, LON_P1, ID_P2, LAT_NORD, LON_P2],
  );
}

async function demarrerApplication(options: {
  horloge: HorlogePilotable;
  source: SourcePrevisionsSimulee;
  fichierDecoupage: FichierDecoupageMutable;
  accesBddExistant?: AccesBdd;
  reinitialiser?: boolean;
}): Promise<ContexteApp> {
  const { horloge, source, fichierDecoupage } = options;
  const lecteur = creerLecteurDecoupageMutable(fichierDecoupage);

  const dependances = creerDependancesTest({
    horloge,
    accesBdd: options.accesBddExistant,
    lecteurDonnees: lecteur,
    decoupageMeteo: fichierDecoupage.contenu,
    registreSources: [source],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
    }),
    catalogueSources: Object.freeze({
      [ID_SOURCE]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  if (options.reinitialiser !== false && !options.accesBddExistant) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerReferentiel(dependances.accesBdd);
  }

  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge,
    source,
    fichierDecoupage,
    dependances,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const inscription = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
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
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
  return client;
}

async function lireJson(
  client: ClientTest,
  chemin: string,
  init?: RequestInit,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, init);
  const texte = await reponse.text();
  let corps: unknown = null;
  if (texte.length > 0) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

function collecterNombres(valeur: unknown, acc: number[] = []): number[] {
  if (typeof valeur === "number" && Number.isFinite(valeur)) {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const e of valeur) collecterNombres(e, acc);
    return acc;
  }
  if (valeur !== null && typeof valeur === "object") {
    for (const x of Object.values(valeur as Record<string, unknown>)) {
      collecterNombres(x, acc);
    }
  }
  return acc;
}

/**
 * Température à 09h00 dans une réponse (itinéraire, spot ou zone).
 * Cherche un créneau dont l'heure commence par 09:00 / 09h00.
 */
function extraireTemperature09h(corps: unknown): number | null {
  if (corps === null || typeof corps !== "object") {
    return null;
  }

  const parcours = (noeud: unknown): number | null => {
    if (noeud === null || typeof noeud !== "object") {
      return null;
    }
    if (Array.isArray(noeud)) {
      for (const e of noeud) {
        const t = parcours(e);
        if (t !== null) return t;
      }
      return null;
    }
    const o = noeud as Record<string, unknown>;
    const heureBrute =
      o.heure ??
      o.heurePassage ??
      o.creneau ??
      o.debut ??
      o.time ??
      // Contrat partagé des créneaux horaires (`debutIso` à +04:00).
      o.debutIso;
    const heure =
      typeof heureBrute === "string"
        ? heureBrute
        : heureBrute instanceof Date
          ? heureBrute.toISOString()
          : null;
    const est09h =
      heure !== null &&
      (heure.includes("09:00") ||
        heure.includes("09h00") ||
        heure.startsWith("09"));

    if (est09h) {
      const temp =
        o.temperatureC ??
        o.temperature ??
        o.tempC ??
        o.temperaturePrevueC ??
        (o.meteo as { temperatureC?: unknown } | undefined)?.temperatureC;
      if (typeof temp === "number") {
        return temp;
      }
    }

    for (const enfant of Object.values(o)) {
      const t = parcours(enfant);
      if (t !== null) return t;
    }
    return null;
  };

  return parcours(corps);
}

async function temperatureSentier(
  client: ClientTest,
  sentierId: string,
): Promise<number | null> {
  const jonctionDepart = sentierId === ID_S1 ? ID_J_S1_A : ID_J_S2_A;
  const jonctionArrivee = sentierId === ID_S1 ? ID_J_S1_B : ID_J_S2_B;
  const { statut, corps } = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      departId: jonctionDepart,
      arriveeId: jonctionArrivee,
      heureDepart: `${JOUR}T${HEURE_PASSAGE}:00.000${FUSEAU}`,
      typeSortie: "aller_simple",
      // Dénivelé large : la contrainte de dénivelé est hors du cas.
      deniveleAccepte: 5000,
    }),
  });
  expect(statut).toBeLessThan(500);
  expect(statut).not.toBe(401);
  return extraireTemperature09h(corps);
}

async function temperatureSpot(
  client: ClientTest,
  spotId: string,
): Promise<number | null> {
  const { statut, corps } = await lireJson(client, `/api/spots/${spotId}`);
  expect(statut).toBeLessThan(500);
  expect(statut).not.toBe(401);
  return extraireTemperature09h(corps);
}

async function consulterQuatre(
  client: ClientTest,
): Promise<TemperaturesConsultees> {
  const S1 = await temperatureSentier(client, ID_S1);
  const S2 = await temperatureSentier(client, ID_S2);
  const P1 = await temperatureSpot(client, ID_P1);
  const P2 = await temperatureSpot(client, ID_P2);
  return Object.freeze({ S1, S2, P1, P2 });
}

function expectTemperatures(
  obtenues: TemperaturesConsultees,
  attendues: Readonly<{ S1: number; S2: number; P1: number; P2: number }>,
  etiquette: string,
): void {
  expect(obtenues.S1, `${etiquette} S1`).toBe(attendues.S1);
  expect(obtenues.S2, `${etiquette} S2`).toBe(attendues.S2);
  expect(obtenues.P1, `${etiquette} P1`).toBe(attendues.P1);
  expect(obtenues.P2, `${etiquette} P2`).toBe(attendues.P2);
}

/** Nombre de valeurs de température exploitables pour un ancien id de zone. */
async function compterValeursAncienId(
  client: ClientTest,
  zoneId: string,
): Promise<number> {
  const { statut, corps } = await lireJson(
    client,
    `/api/meteo/zones/${zoneId}/previsions`,
  );
  if (statut === 404) {
    return 0;
  }
  if (statut >= 400) {
    return 0;
  }
  const nombres = collecterNombres(corps).filter(
    (n) =>
      n === 24 ||
      n === 15 ||
      n === 28 ||
      n === 26 ||
      n === 14 ||
      n === 23 ||
      n === 25 ||
      n === 27,
  );
  // Ancien id : aucune température des découpages ne doit rester exposée.
  return nombres.length;
}

describe("CASE-METEO-08 — nouveau découpage au redémarrage", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_08_nouveau_decoupage_au_redemarrage", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // Même point d'entrée applicatif aux trois étapes (Gherkin / revue).
    const fabriqueApplication = creerApplication;
    expect(typeof fabriqueApplication).toBe("function");

    const horloge = creerHorlogePilotable(INSTANT_ISO);
    const source = creerSourcePrevisions();
    const fichierDecoupage: FichierDecoupageMutable = {
      contenu: decoupage1(),
    };

    // --- Étape 1 : démarrage découpage 1 + collecte ---
    source.repondre(TEMPS_DECOUPAGE_1, MAJ_ISO);
    ctx = await demarrerApplication({
      horloge,
      source,
      fichierDecoupage,
      reinitialiser: true,
    });
    await ctx.declencherCollecte();

    const client1 = await creerEtConnecter(ctx.adresse);
    const tempsEtape1 = await consulterQuatre(client1);
    expectTemperatures(tempsEtape1, ATTENTES.etapes1et2, "étape 1");

    // --- Étape 2 : fichier → découpage 2, sans redémarrage ---
    fichierDecoupage.contenu = decoupage2();
    source.repondre(TEMPS_DECOUPAGE_2, MAJ_ISO);

    const tempsEtape2 = await consulterQuatre(client1);
    expectTemperatures(tempsEtape2, ATTENTES.etapes1et2, "étape 2");

    // --- Étape 3 : redémarrage (même base) + collecte nouvelles zones ---
    const accesBdd = ctx.accesBdd;
    await ctx.fermer();
    ctx = undefined;

    expect(creerApplication).toBe(fabriqueApplication);

    source.repondre(TEMPS_DECOUPAGE_2, MAJ_ISO);
    ctx = await demarrerApplication({
      horloge,
      source,
      fichierDecoupage,
      accesBddExistant: accesBdd,
      reinitialiser: false,
    });
    await ctx.declencherCollecte();

    const client3 = await creerEtConnecter(ctx.adresse);
    const tempsEtape3 = await consulterQuatre(client3);
    expectTemperatures(tempsEtape3, ATTENTES.etape3, "étape 3");

    // Anciens identifiants : 0 valeur exploitable (Résultat attendu).
    let totalAnciens = 0;
    for (const id of ANCIENS_IDS) {
      totalAnciens += await compterValeursAncienId(client3, id);
    }
    expect(totalAnciens).toBe(0);

    expect(creerApplication).toBe(fabriqueApplication);
  });
});
