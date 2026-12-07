/**
 * CASE-METEO-25 — Date de mise à jour de chaque information externe
 * (SPEC-METEO-06 AC-1, cas limite 10 ; REQ-104, R-07 ; extension équipe
 * vigilances et points d'eau ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9-11, 14) : `creerApplication` +
 * `Horloge` + cinq `SourceSimulee` + `db-test` (TZ=UTC) ; enregistrement
 * via collecte/import normal (pas d'écriture directe du cache externe).
 *
 * Frontière : âge maximal → METEO-26 ; panne après 1ʳᵉ réponse → METEO-27 ;
 * sans date producteur → METEO-44 ; multi-zones → METEO-12 ; forçage /
 * état → TRAIL-21 ; points d'eau REF-13 / CALC-18 / CALC-38 ; pêche /
 * comparateur → PECHE-02 / COMP-01 ; nom élément → METEO-30 ;
 * affichage → TRAIL-68 / METEO-43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 `app.js` (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; registre SRV-SVC-020 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 → SRV-DOM-016 (`signature-server-domain.md`)
 * - Routes trail / météo / spot / sentier ← SRV-CTL-004, 005, 006, 007
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_OUVERT` ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ETAT_SENTIER_OUVERT } from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import type { TypeDonneeSource } from "../../../src/types/weather-source.types.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_10 = "2027-01-10";
const JOUR_12 = "2027-01-12";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";

/** Horloge injectée — Données CASE (La Réunion UTC+4). */
const INSTANT_ISO = `${JOUR_15}T08:00:00.000${FUSEAU}`;

/** Âges maximaux — Données CASE (paramètres de test). */
const AGE_PREV_H = 6;
const AGE_MARINES_H = 6;
const AGE_VIG_H = 3;
const AGE_ETAT_H = 24;
const AGE_EAU_H = 30 * 24; // 30 jours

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

const ID_ZONE = "cote-ouest";
const NOM_ZONE = "Côte Ouest";
const ID_SENTIER = uuidTest("meteo25-sentier-s1");
const NOM_SENTIER = "S1";
const ID_SPOT = uuidTest("meteo25-spot-temoin");
const NOM_SPOT = "Spot témoin";
const ID_J_DEPART = uuidTest("meteo25-j-s1-a");
const ID_J_ARRIVEE = uuidTest("meteo25-j-s1-b");
const LAT = -21.1;
const LON = 55.3;
const ALT_M = 50;

const DEPART_ISO = `${JOUR_15}T09:00:00.000${FUSEAU}`;

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo25@exemple.re",
  motDePasse: "Sentier-2027",
});

/**
 * Cinq informations — Gherkin / Données (mise à jour ≠ réception ≠ horloge).
 */
const INFOS = Object.freeze({
  previsions: Object.freeze({
    typeDonnee: "previsions",
    idSource: "src-previsions-meteo25",
    majIso: `${JOUR_15}T07:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T07:05:00.000${FUSEAU}`,
    ageMaxH: AGE_PREV_H,
  }),
  vigilances: Object.freeze({
    typeDonnee: "vigilances",
    idSource: "src-vigilances-meteo25",
    majIso: `${JOUR_15}T07:30:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T07:35:00.000${FUSEAU}`,
    ageMaxH: AGE_VIG_H,
  }),
  marines: Object.freeze({
    typeDonnee: "marines",
    idSource: "src-marines-meteo25",
    majIso: `${JOUR_15}T06:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T06:10:00.000${FUSEAU}`,
    ageMaxH: AGE_MARINES_H,
  }),
  etat_sentiers: Object.freeze({
    typeDonnee: "etat_sentiers",
    idSource: "src-etat-meteo25",
    majIso: `${JOUR_14}T18:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T05:00:00.000${FUSEAU}`,
    ageMaxH: AGE_ETAT_H,
  }),
  points_eau: Object.freeze({
    typeDonnee: "points_eau",
    idSource: "src-points-eau-meteo25",
    majIso: `${JOUR_10}T12:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_12}T09:00:00.000${FUSEAU}`,
    ageMaxH: AGE_EAU_H,
  }),
} as const);

type CleInfo = keyof typeof INFOS;

const CLES_INFO = Object.freeze([
  "previsions",
  "vigilances",
  "marines",
  "etat_sentiers",
  "points_eau",
] as const satisfies readonly CleInfo[]);

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureZone = {
  readonly type: "Feature";
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly geometry: PolygoneGeoJson;
};

type FeatureCollection = {
  readonly type: "FeatureCollection";
  readonly features: readonly FeatureZone[];
};

type SourceSimulee = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  mode: "repondre" | "panne";
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  compteurAppels: number;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  sources: ReadonlyArray<SourceSimulee>;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type BlocDate = {
  readonly presente: boolean;
  readonly valeur: unknown;
  readonly dateMiseAJour: string | null;
  readonly dateReception: string | null;
  readonly indisponible: boolean;
  readonly messageIndisponibilite: boolean;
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
    fixer: (v: string) => {
      instant = new Date(v);
    },
  };
}

function polygoneZone(): PolygoneGeoJson {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [LON - 0.05, LAT - 0.05],
        [LON + 0.05, LAT - 0.05],
        [LON + 0.05, LAT + 0.05],
        [LON - 0.05, LAT + 0.05],
        [LON - 0.05, LAT - 0.05],
      ],
    ],
  });
}

function decoupageCoteOuest(): FeatureCollection {
  const feature: FeatureZone = gelerProfond({
    type: "Feature" as const,
    id: ID_ZONE,
    properties: Object.freeze({
      identifiant: ID_ZONE,
      nom: NOM_ZONE,
      type: "secteur_altitude",
    }),
    geometry: polygoneZone(),
  });
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [feature],
  });
}

function creerLecteur(fichier: FeatureCollection): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo25-valide-pour-tests",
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
        chemin.includes("geojson")
      ) {
        return Promise.resolve(JSON.stringify(fichier));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson")
      ) {
        return Promise.resolve(structuredClone(fichier));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function debutCreneau(jour: string, heure: number): string {
  return `${jour}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

/** Prévisions 3 jours — Données CASE (couvrent l'itinéraire). */
function payloadPrevisions(): unknown {
  const jours = [JOUR_15, "2027-01-16", "2027-01-17"] as const;
  const heures: Record<string, unknown>[] = [];
  for (const jour of jours) {
    for (let h = 0; h < 24; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: debutCreneau(jour, h),
          heure: `${String(h).padStart(2, "0")}:00`,
          temperatureC: 24,
          pluieMm: 0,
          ventMoyenKmh: 12,
          rafalesKmh: 18,
        }),
      );
    }
  }
  return gelerProfond({
    zoneId: ID_ZONE,
    nomZone: NOM_ZONE,
    previsionsHoraires: heures,
  });
}

function payloadVigilances(): unknown {
  return gelerProfond({
    zoneId: ID_ZONE,
    nomZone: NOM_ZONE,
    vigilanceMajeure: false,
    niveau: "vert",
  });
}

function payloadMarines(): unknown {
  return gelerProfond({
    spotId: ID_SPOT,
    // Créneaux horaires des trois jours, comme les prévisions : la donnée
    // marine reçue porte des valeurs pour l'heure de la consultation.
    creneaux: [JOUR_15, "2027-01-16", "2027-01-17"].flatMap((jour) =>
      Array.from({ length: 24 }, (_, h) => ({
        debutIso: debutCreneau(jour, h),
        houleM: 1.2,
        ventMoyenKmh: 15,
        hauteurMerM: 0.8,
      })),
    ),
  });
}

function payloadEtat(): unknown {
  return gelerProfond({
    sentierId: ID_SENTIER,
    etat: ETAT_SENTIER_OUVERT,
  });
}

function payloadPointsEau(): unknown {
  return gelerProfond({
    sentierId: ID_SENTIER,
    points: Object.freeze([
      Object.freeze({
        id: "PE-S1-depart",
        nom: "Point d'eau de départ",
        latitude: LAT,
        longitude: LON,
        surTrace: true,
      }),
    ]),
  });
}

function creerSourceSimulee(
  id: string,
  typeDonnee: TypeDonneeSource,
): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "panne",
    payload: null,
    dateMaj: "",
    dateReception: "",
    compteurAppels: 0,
    repondre(payload, dateMaj, dateReception) {
      source.mode = "repondre";
      source.payload = payload;
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    etreEnPanne() {
      source.mode = "panne";
      source.payload = null;
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter() {
      source.compteurAppels += 1;
      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error(`source ${id} en panne`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: source.payload,
        }),
      );
    },
  };
  return source;
}

function creerCinqSources(): SourceSimulee[] {
  return CLES_INFO.map((cle) =>
    creerSourceSimulee(INFOS[cle].idSource, INFOS[cle].typeDonnee),
  );
}

function configurerSourcesAJour(sources: SourceSimulee[]): void {
  const parType = new Map(sources.map((s) => [s.typeDonnee, s]));
  parType
    .get("previsions")!
    .repondre(
      payloadPrevisions(),
      INFOS.previsions.majIso,
      INFOS.previsions.receptionIso,
    );
  parType
    .get("vigilances")!
    .repondre(
      payloadVigilances(),
      INFOS.vigilances.majIso,
      INFOS.vigilances.receptionIso,
    );
  parType
    .get("marines")!
    .repondre(
      payloadMarines(),
      INFOS.marines.majIso,
      INFOS.marines.receptionIso,
    );
  parType
    .get("etat_sentiers")!
    .repondre(
      payloadEtat(),
      INFOS.etat_sentiers.majIso,
      INFOS.etat_sentiers.receptionIso,
    );
  parType
    .get("points_eau")!
    .repondre(
      payloadPointsEau(),
      INFOS.points_eau.majIso,
      INFOS.points_eau.receptionIso,
    );
}

function mettreSourcesEnPanne(sources: SourceSimulee[]): void {
  for (const source of sources) {
    source.etreEnPanne();
  }
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_DEPART, LON, LAT, ALT_M, ID_J_ARRIVEE, LON + 0.02],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', $2, $5::timestamptz),
       ($3, 'spot_peche', $4, $5::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_SENTIER, NOM_SENTIER, ID_SPOT, NOM_SPOT, INSTANT_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     )
     VALUES (
       $1, 'sentier', 'T2',
       ST_SetSRID(ST_GeomFromGeoJSON($2), 4326),
       2000, 50, 50
     )
     ON CONFLICT (id) DO UPDATE SET trace = EXCLUDED.trace`,
    [
      ID_SENTIER,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON, LAT, ALT_M],
          [LON + 0.02, LAT, ALT_M],
        ],
      }),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_DEPART, ID_J_ARRIVEE, ID_SENTIER],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position`,
    [ID_SPOT, LON, LAT],
  );
}

async function demarrerApplication(options: {
  sources: SourceSimulee[];
  cacheExterneVide: boolean;
  garderReferentiel?: boolean;
  accesBddExistant?: AccesBdd;
}): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT_ISO);
  const lecteur = creerLecteur(decoupageCoteOuest());

  const catalogue: Record<
    string,
    { sourceGratuite: boolean; typesDonnees: readonly string[] }
  > = {};
  for (const source of options.sources) {
    catalogue[source.id] = Object.freeze({
      sourceGratuite: true,
      typesDonnees: Object.freeze([source.typeDonnee]),
    });
  }

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: decoupageCoteOuest(),
    registreSources: options.sources,
    cacheExterneVide: options.cacheExterneVide,
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_PREV_H,
      "age_max.marines": AGE_MARINES_H,
      "age_max.vigilances": AGE_VIG_H,
      "age_max.etat_sentiers": AGE_ETAT_H,
      "age_max.points_eau": AGE_EAU_H,
    }),
    catalogueSources: gelerProfond(catalogue),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  const accesBdd = options.accesBddExistant ?? dependances.accesBdd;

  if (!options.garderReferentiel) {
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentiel(accesBdd);
  } else {
    // Seconde partie : nouvelle base sans donnée externe ; sentiers,
    // spots, zones et compte gardés (Données CASE).
    await accesBdd.query(
      `DELETE FROM serie_meteo;
       DELETE FROM historique_pluie;
       DELETE FROM etat_sentier_recu;
       DELETE FROM point_eau_sentier;
       DELETE FROM point_eau;
       DELETE FROM vigilance;
       DELETE FROM donnees_marines`,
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
    accesBdd,
    sources: options.sources,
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

async function consulterTroisReponses(client: ClientTest): Promise<{
  itineraire: unknown;
  previsionsZone: unknown;
  spot: unknown;
  statuts: readonly number[];
}> {
  const { statut: s1, corps: itineraire } = await lireJson(
    client,
    "/api/trail/recherche",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departId: ID_J_DEPART,
        arriveeId: ID_J_ARRIVEE,
        heureDepart: DEPART_ISO,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    },
  );

  const { statut: s2, corps: previsionsZone } = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE}/previsions`,
  );

  const { statut: s3, corps: spot } = await lireJson(
    client,
    `/api/spots/${ID_SPOT}`,
  );

  return {
    itineraire,
    previsionsZone,
    spot,
    statuts: Object.freeze([s1, s2, s3]),
  };
}

function commeObjet(valeur: unknown): Record<string, unknown> | null {
  if (valeur !== null && typeof valeur === "object" && !Array.isArray(valeur)) {
    return valeur as Record<string, unknown>;
  }
  return null;
}

function chaine(valeur: unknown): string {
  return typeof valeur === "string" ? valeur : "";
}

function estDateVideOuInventee(date: string | null): boolean {
  if (date === null) return false;
  const t = date.trim();
  if (t.length === 0) return true;
  if (t === "0" || t.startsWith("0001-") || t.startsWith("1970-01-01")) {
    return true;
  }
  if (memeInstant(t, INSTANT_ISO)) {
    return true; // égale à l'horloge
  }
  return false;
}

function chercherNoeuds(
  racine: unknown,
  predicat: (o: Record<string, unknown>) => boolean,
): Record<string, unknown>[] {
  const trouves: Record<string, unknown>[] = [];
  const parcours = (noeud: unknown): void => {
    if (noeud === null || typeof noeud !== "object") return;
    if (Array.isArray(noeud)) {
      for (const e of noeud) parcours(e);
      return;
    }
    const o = noeud as Record<string, unknown>;
    if (predicat(o)) trouves.push(o);
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(racine);
  return trouves;
}

function extraireDateDepuisObjet(o: Record<string, unknown>): string | null {
  const candidats = [
    o.dateMiseAJour,
    o.miseAJour,
    o.dateProducteur,
    o.dateMaj,
    (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    (o.dateDonnee as { valeur?: unknown } | undefined)?.valeur,
    // Contrat partagé : `DateDonnee` ({ date, nature }) dans la fraîcheur,
    // l'état (`miseAJour`) ou la source des points d'eau (`dateSource`).
    (o.fraicheur as { dateDonnee?: { date?: unknown } | null } | undefined)
      ?.dateDonnee?.date,
    (o.miseAJour as { date?: unknown } | null | undefined)?.date,
    (o.dateSource as { date?: unknown } | null | undefined)?.date,
    (o.dateDonnee as { date?: unknown } | null | undefined)?.date,
  ];
  for (const c of candidats) {
    if (typeof c === "string" && c.trim().length > 0) return c;
  }
  return null;
}

/** Même instant, quel que soit le décalage horaire écrit (Données CASE). */
function memeInstant(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
}

function extraireDateReception(o: Record<string, unknown>): string | null {
  const candidats = [
    o.dateReception,
    o.reception,
    o.recueA,
    (o.fraicheur as { dateReception?: unknown } | undefined)?.dateReception,
  ];
  for (const c of candidats) {
    if (typeof c === "string" && c.trim().length > 0) return c;
  }
  return null;
}

function signalIndisponible(o: Record<string, unknown>): boolean {
  const statut = chaine(
    o.statut ?? o.etatFraicheur ?? o.fraicheur ?? o.etat ?? o.disponibilite,
  ).toLowerCase();
  const motif = chaine(
    o.motif ?? o.message ?? o.libelle ?? o.code,
  ).toLowerCase();
  const texte = JSON.stringify(o).toLowerCase();
  return (
    statut.includes("indisponible") ||
    statut.includes("unavailable") ||
    motif.includes("indisponible") ||
    texte.includes("indisponible") ||
    o.disponible === false ||
    // Contrat des points d'eau : source indisponible, aucun point affiché.
    o.sourceDisponible === false ||
    o.indisponible === true
  );
}

function aValeurMetier(o: Record<string, unknown>, cle: CleInfo): boolean {
  if (cle === "previsions") {
    return (
      Array.isArray(o.previsionsHoraires) ||
      Array.isArray(o.heures) ||
      Array.isArray(o.jours) ||
      typeof o.temperatureC === "number" ||
      typeof o.temperature === "number"
    );
  }
  if (cle === "vigilances") {
    return (
      o.vigilanceMajeure !== undefined ||
      o.niveau !== undefined ||
      o.vigilance !== undefined ||
      o.vigilances !== undefined
    );
  }
  if (cle === "marines") {
    return (
      typeof o.houleM === "number" ||
      typeof o.houle === "number" ||
      typeof o.ventCotierKmh === "number" ||
      typeof o.hauteurMerM === "number" ||
      o.donneesMarines !== undefined ||
      // Bloc marin du contrat : valeurs portées par ses créneaux.
      (Array.isArray(o.creneaux) &&
        o.creneaux.some(
          (c) =>
            typeof (c as { houleM?: unknown }).houleM === "number" ||
            typeof (c as { mareeM?: unknown }).mareeM === "number",
        ))
    );
  }
  if (cle === "etat_sentiers") {
    const etat = chaine(o.etat ?? o.libelle ?? o.etatSentier);
    return etat.length > 0 && !signalIndisponible(o);
  }
  // points_eau
  return (
    (Array.isArray(o.points) && o.points.length > 0) ||
    (Array.isArray(o.pointsEau) && (o.pointsEau as unknown[]).length > 0) ||
    typeof o.nom === "string"
  );
}

/** Localise le bloc de chaque type dans une ou plusieurs réponses. */
function extraireBloc(reponses: readonly unknown[], cle: CleInfo): BlocDate {
  const type = INFOS[cle].typeDonnee;
  const noeuds = reponses.flatMap((rep) =>
    chercherNoeuds(rep, (o) => {
      const typeLocal = chaine(
        o.typeDonnee ?? o.type ?? o.nature ?? o.genre ?? o.information,
      );
      if (typeLocal === type || typeLocal === cle) return true;

      if (cle === "previsions") {
        return (
          o.previsionsHoraires !== undefined ||
          o.previsions !== undefined ||
          (o.jours !== undefined && o.dateMiseAJour !== undefined)
        );
      }
      if (cle === "vigilances") {
        return (
          o.vigilanceMajeure !== undefined ||
          o.vigilances !== undefined ||
          o.vigilance !== undefined ||
          o.vigilanceOfficielle !== undefined
        );
      }
      if (cle === "marines") {
        return (
          o.donneesMarines !== undefined ||
          o.marines !== undefined ||
          o.houleM !== undefined ||
          o.houle !== undefined
        );
      }
      if (cle === "etat_sentiers") {
        return (
          o.etatSentier !== undefined ||
          (o.etat !== undefined &&
            (chaine(o.sentierId) === ID_SENTIER ||
              chaine(o.sentier) === ID_SENTIER ||
              o.etat === ETAT_SENTIER_OUVERT ||
              // Contrat : état d'un sentier d'itinéraire, quel qu'il soit.
              (typeof o.etat === "string" && "miseAJour" in o)))
        );
      }
      return (
        o.pointsEau !== undefined ||
        (Array.isArray(o.points) &&
          (chaine(o.sentierId) === ID_SENTIER ||
            chaine(o.typeDonnee) === "points_eau"))
      );
    }),
  );

  if (noeuds.length === 0) {
    return {
      presente: false,
      valeur: null,
      dateMiseAJour: null,
      dateReception: null,
      indisponible: false,
      messageIndisponibilite: false,
    };
  }

  // Préférer un nœud qui porte déjà une date ou un signal d'indispo.
  const choisi =
    noeuds.find((n) => extraireDateDepuisObjet(n) !== null) ??
    noeuds.find((n) => signalIndisponible(n)) ??
    noeuds[0]!;

  // Sous-bloc de l'information cherchée d'abord : un même nœud (prévisions
  // d'un spot) porte à la fois les vigilances et les données marines.
  const sous =
    (cle === "marines" ? commeObjet(choisi.marines) : null) ??
    commeObjet(choisi.previsions) ??
    commeObjet(choisi.vigilances) ??
    commeObjet(choisi.donneesMarines) ??
    commeObjet(choisi.marines) ??
    commeObjet(choisi.etatSentier) ??
    commeObjet(choisi.pointsEau) ??
    choisi;

  const dateMiseAJour =
    extraireDateDepuisObjet(sous) ?? extraireDateDepuisObjet(choisi);
  const dateReception =
    extraireDateReception(sous) ?? extraireDateReception(choisi);
  const indisponible = signalIndisponible(sous) || signalIndisponible(choisi);
  const presente = !indisponible && aValeurMetier(sous, cle);

  return {
    presente,
    valeur: sous,
    dateMiseAJour,
    dateReception,
    indisponible,
    messageIndisponibilite: indisponible,
  };
}

/** Toutes les dates de prévisions / vigilances dans les réponses. */
function datesDansReponses(
  reponses: readonly unknown[],
  cle: "previsions" | "vigilances",
): string[] {
  const type = INFOS[cle].typeDonnee;
  const dates: string[] = [];
  for (const rep of reponses) {
    const noeuds = chercherNoeuds(rep, (o) => {
      const typeLocal = chaine(o.typeDonnee ?? o.type ?? o.nature);
      if (typeLocal === type) return true;
      if (cle === "previsions") {
        return (
          o.previsionsHoraires !== undefined ||
          o.previsions !== undefined ||
          (Array.isArray(o.jours) && o.dateMiseAJour !== undefined)
        );
      }
      return (
        o.vigilanceMajeure !== undefined ||
        o.vigilances !== undefined ||
        o.vigilance !== undefined
      );
    });
    for (const n of noeuds) {
      const d =
        extraireDateDepuisObjet(n) ??
        extraireDateDepuisObjet(commeObjet(n.previsions) ?? {}) ??
        extraireDateDepuisObjet(commeObjet(n.vigilances) ?? {});
      if (d) dates.push(d);
    }
  }
  return dates;
}

function ageHeures(majIso: string, maintenantIso: string): number {
  return (
    (new Date(maintenantIso).getTime() - new Date(majIso).getTime()) /
    (1000 * 60 * 60)
  );
}

describe("CASE-METEO-25 — date de chaque information externe", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_25_date_de_chaque_information_externe", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // ── Partie 1 : données à jour reçues via collecte ─────────────────
    const sources = creerCinqSources();
    configurerSourcesAJour(sources);

    ctx = await demarrerApplication({
      sources,
      cacheExterneVide: true,
    });
    await ctx.declencherCollecte();

    // Collecte a bien contacté les cinq sources (pas d'écriture SQL directe).
    for (const source of sources) {
      expect(
        source.compteurAppels,
        `collecte ${source.typeDonnee}`,
      ).toBeGreaterThan(0);
    }

    const client = await creerEtConnecter(ctx.adresse);
    const partie1 = await consulterTroisReponses(client);

    for (const statut of partie1.statuts) {
      expect(statut).toBeLessThan(500);
      expect(statut).not.toBe(401);
    }

    const reponses1 = [
      partie1.itineraire,
      partie1.previsionsZone,
      partie1.spot,
    ] as const;

    const blocs1: Record<CleInfo, BlocDate> = {
      previsions: extraireBloc(reponses1, "previsions"),
      vigilances: extraireBloc(reponses1, "vigilances"),
      marines: extraireBloc(reponses1, "marines"),
      etat_sentiers: extraireBloc(reponses1, "etat_sentiers"),
      points_eau: extraireBloc(reponses1, "points_eau"),
    };

    // Chaque information présente AVANT vérification de sa date (revue CASE).
    for (const cle of CLES_INFO) {
      expect(blocs1[cle].presente, `${cle} présente`).toBe(true);
    }

    // 5 dates distinctes, ≠ réception, ≠ horloge (Résultat attendu).
    const datesMaj: string[] = [];
    for (const cle of CLES_INFO) {
      const bloc = blocs1[cle];
      const attendu = INFOS[cle];
      expect(bloc.dateMiseAJour, `${cle} a une date`).not.toBeNull();
      expect(
        memeInstant(bloc.dateMiseAJour!, attendu.majIso),
        `${cle} date = producteur ${attendu.majIso}`,
      ).toBe(true);

      // ≠ date de réception
      expect(
        memeInstant(bloc.dateMiseAJour!, attendu.receptionIso),
        `${cle} ≠ réception ${attendu.receptionIso}`,
      ).toBe(false);

      // ≠ horloge 08h00
      expect(
        memeInstant(bloc.dateMiseAJour!, INSTANT_ISO),
        `${cle} ≠ horloge 08h00`,
      ).toBe(false);

      // Âge ≤ âge maximal (calcul manuel CASE)
      const age = ageHeures(attendu.majIso, INSTANT_ISO);
      expect(age, `${cle} âge ≤ max`).toBeLessThanOrEqual(attendu.ageMaxH);

      datesMaj.push(bloc.dateMiseAJour!);
    }

    expect(
      new Set(datesMaj.map((d) => Date.parse(d))).size,
      "5 dates distinctes",
    ).toBe(5);
    expect(datesMaj.length, "5 informations datées").toBe(5);

    // Prévisions et vigilances : même date dans toutes les réponses qui les
    // contiennent (Gherkin).
    const datesPrev = datesDansReponses(reponses1, "previsions");
    expect(
      datesPrev.length,
      "prévisions présentes ≥ 1 réponse",
    ).toBeGreaterThan(0);
    expect(
      new Set(datesPrev.map((d) => Date.parse(d))).size,
      "prévisions : une seule date partout",
    ).toBe(1);
    expect(memeInstant(datesPrev[0]!, INFOS.previsions.majIso)).toBe(true);

    const datesVig = datesDansReponses(reponses1, "vigilances");
    expect(datesVig.length, "vigilances présentes ≥ 1 réponse").toBeGreaterThan(
      0,
    );
    expect(
      new Set(datesVig.map((d) => Date.parse(d))).size,
      "vigilances : une seule date partout",
    ).toBe(1);
    expect(memeInstant(datesVig[0]!, INFOS.vigilances.majIso)).toBe(true);

    // Âges attendus calculés à la main
    expect(ageHeures(INFOS.previsions.majIso, INSTANT_ISO)).toBe(1);
    expect(ageHeures(INFOS.vigilances.majIso, INSTANT_ISO)).toBe(0.5);
    expect(ageHeures(INFOS.marines.majIso, INSTANT_ISO)).toBe(2);
    expect(ageHeures(INFOS.etat_sentiers.majIso, INSTANT_ISO)).toBe(14);
    expect(ageHeures(INFOS.points_eau.majIso, INSTANT_ISO)).toBe(4 * 24 + 20);

    await ctx.fermer();
    ctx = undefined;

    // ── Partie 2 : base sans info externe, cinq sources déjà en panne ─
    const sourcesPanne = creerCinqSources();
    mettreSourcesEnPanne(sourcesPanne);

    ctx = await demarrerApplication({
      sources: sourcesPanne,
      cacheExterneVide: true,
      garderReferentiel: false,
    });
    // Sources déjà en panne avant toute collecte (revue CASE).
    await ctx.declencherCollecte();

    const client2 = await creerEtConnecter(ctx.adresse);
    const partie2 = await consulterTroisReponses(client2);

    // Consultations réussissent (Gherkin).
    for (const statut of partie2.statuts) {
      expect(statut, "consultation réussit").toBeLessThan(500);
      expect(statut).not.toBe(401);
      expect(statut).toBeGreaterThanOrEqual(200);
    }

    const reponses2 = [
      partie2.itineraire,
      partie2.previsionsZone,
      partie2.spot,
    ] as const;

    let messages = 0;
    for (const cle of CLES_INFO) {
      const bloc = extraireBloc(reponses2, cle);

      expect(
        bloc.messageIndisponibilite || bloc.indisponible,
        `${cle} signalée indisponible`,
      ).toBe(true);
      messages += 1;

      // Aucune valeur
      expect(bloc.presente, `${cle} sans valeur`).toBe(false);

      // Aucune date de mise à jour inventée (cas limite 10, R-07)
      expect(
        bloc.dateMiseAJour,
        `${cle} sans date de mise à jour inventée`,
      ).toBeNull();
      expect(
        estDateVideOuInventee(bloc.dateMiseAJour),
        `${cle} pas de date vide / minimale / horloge`,
      ).toBe(false);

      // Aucune date de réception
      expect(bloc.dateReception, `${cle} sans date de réception`).toBeNull();
      expect(
        estDateVideOuInventee(bloc.dateReception),
        `${cle} pas de réception inventée`,
      ).toBe(false);
    }

    expect(messages, "5 messages d'indisponibilité").toBe(5);
  });
});
