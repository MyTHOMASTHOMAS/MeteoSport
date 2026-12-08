/**
 * CASE-METEO-26 — Donnée à jour jusqu'à l'âge maximal inclus
 * (SPEC-METEO-06 AC-2, cas limite 1 ; REQ-103, REQ-104, R-07 ;
 * ADR-005, ADR-011 point 10 : péremption par l'horloge, pas par statut
 * fabriqué).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9-11, 14) : `creerApplication` +
 * `Horloge` pilotable + cinq `SourceSimulee` (jamais en panne) + `db-test`
 * (TZ=UTC) ; même base toute la durée ; collectes arrêtées après l'init.
 *
 * Frontière : dates initiales → METEO-25 ; panne source → METEO-27/46 ;
 * autres zones → METEO-28 ; âge modifié → METEO-29 ; sans date →
 * METEO-44 ; états sentier → TRAIL-21 ; points d'eau R-09 → CALC-38 ;
 * verdict / pêche → CALC-25/27 / PECHE-02 ; affichage → METEO-43 /
 * TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 `app.js` (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; registre SRV-SVC-020 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 → SRV-DOM-016 (`signature-server-domain.md`)
 * - Routes trail / sentier / météo / spot ← SRV-CTL-004, 005, 006, 007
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
import type {
  SecteurCollecte,
  SourceExterne,
} from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import type { TypeDonneeSource } from "../../../src/types/weather-source.types.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR_16_12 = "2026-12-16";
const JOUR_14 = "2027-01-14";
const JOUR_15 = "2027-01-15";

/** Âges maximaux distincts — Données CASE (paramètres de test). */
const AGE_PREV_H = 6;
const AGE_MARINES_H = 4;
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

const ID_ZONE = "cirque-de-mafate";
const NOM_ZONE = "Cirque de Mafate";
const ID_SENTIER = uuidTest("meteo26-sentier-s1");
const NOM_SENTIER = "S1";
const ID_SPOT = uuidTest("meteo26-spot-temoin");
const NOM_SPOT = "Spot témoin";
const ID_J_DEPART = uuidTest("meteo26-j-s1-a");
const ID_J_ARRIVEE = uuidTest("meteo26-j-s1-b");
const LAT = -21.07;
const LON = 55.42;
const ALT_M = 900;

const LIBELLE_ETAT_PERIME = "inconnu — source indisponible";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo26@exemple.re",
  motDePasse: "Sentier-2027",
});

/**
 * Cinq informations — Gherkin (sources jamais en panne).
 * Réception = mise à jour + 10 min (Données CASE).
 */
const INFOS = Object.freeze({
  etat_sentiers: Object.freeze({
    typeDonnee: "etat_sentiers",
    idSource: "src-etat-meteo26",
    majIso: `${JOUR_14}T09:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_14}T09:10:00.000${FUSEAU}`,
    ageMaxH: AGE_ETAT_H,
    encoreAJour: `${JOUR_15}T09:00:00.000${FUSEAU}`,
    perimee: `${JOUR_15}T09:01:00.000${FUSEAU}`,
    element: NOM_SENTIER,
  }),
  points_eau: Object.freeze({
    typeDonnee: "points_eau",
    idSource: "src-points-eau-meteo26",
    majIso: `${JOUR_16_12}T10:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_16_12}T10:10:00.000${FUSEAU}`,
    ageMaxH: AGE_EAU_H,
    encoreAJour: `${JOUR_15}T10:00:00.000${FUSEAU}`,
    perimee: `${JOUR_15}T10:01:00.000${FUSEAU}`,
    element: NOM_SENTIER,
  }),
  marines: Object.freeze({
    typeDonnee: "marines",
    idSource: "src-marines-meteo26",
    majIso: `${JOUR_15}T07:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T07:10:00.000${FUSEAU}`,
    ageMaxH: AGE_MARINES_H,
    encoreAJour: `${JOUR_15}T11:00:00.000${FUSEAU}`,
    perimee: `${JOUR_15}T11:01:00.000${FUSEAU}`,
    element: NOM_SPOT,
  }),
  vigilances: Object.freeze({
    typeDonnee: "vigilances",
    idSource: "src-vigilances-meteo26",
    majIso: `${JOUR_15}T08:30:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T08:40:00.000${FUSEAU}`,
    ageMaxH: AGE_VIG_H,
    encoreAJour: `${JOUR_15}T11:30:00.000${FUSEAU}`,
    perimee: `${JOUR_15}T11:31:00.000${FUSEAU}`,
    element: NOM_ZONE,
  }),
  previsions: Object.freeze({
    typeDonnee: "previsions",
    idSource: "src-previsions-meteo26",
    majIso: `${JOUR_15}T06:00:00.000${FUSEAU}`,
    receptionIso: `${JOUR_15}T06:10:00.000${FUSEAU}`,
    ageMaxH: AGE_PREV_H,
    encoreAJour: `${JOUR_15}T12:00:00.000${FUSEAU}`,
    perimee: `${JOUR_15}T12:01:00.000${FUSEAU}`,
    element: NOM_ZONE,
  }),
} as const);

/** Ordre chronologique des consultations — revue CASE. */
const ORDRE_CONSULTATION = Object.freeze([
  "etat_sentiers",
  "points_eau",
  "marines",
  "vigilances",
  "previsions",
] as const);

type CleInfo = (typeof ORDRE_CONSULTATION)[number];

const NOUVELLE_PREV = Object.freeze({
  collecteIso: `${JOUR_15}T12:05:00.000${FUSEAU}`,
  majIso: `${JOUR_15}T12:00:00.000${FUSEAU}`,
  receptionIso: `${JOUR_15}T12:10:00.000${FUSEAU}`,
  temperature13h: 23,
});

const TEMP_13H_INITIALE = 18;
const HOULE_M = 1.2;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type PolygoneGeoJson = {
  readonly type: "Polygon";
  readonly coordinates: readonly (readonly (readonly [number, number])[])[];
};

type FeatureCollection = {
  readonly type: "FeatureCollection";
  readonly features: readonly {
    readonly type: "Feature";
    readonly id: string;
    readonly properties: Readonly<Record<string, unknown>>;
    readonly geometry: PolygoneGeoJson;
  }[];
};

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  mode: "repondre" | "arretee";
  payload: unknown;
  dateMaj: string;
  dateReception: string;
  compteurAppels: number;
  repondre: (payload: unknown, dateMaj: string, dateReception: string) => void;
  arreterCollecte: () => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  sources: ReadonlyArray<SourceSimulee>;
  horloge: HorlogePilotable;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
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

function decoupageMafate(): FeatureCollection {
  const geometry: PolygoneGeoJson = gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [LON - 0.08, LAT - 0.08],
        [LON + 0.08, LAT - 0.08],
        [LON + 0.08, LAT + 0.08],
        [LON - 0.08, LAT + 0.08],
        [LON - 0.08, LAT - 0.08],
      ],
    ],
  });
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_ZONE,
        properties: Object.freeze({
          identifiant: ID_ZONE,
          nom: NOM_ZONE,
          type: "secteur_altitude",
        }),
        geometry,
      },
    ],
  });
}

function creerLecteur(fichier: FeatureCollection): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo26-valide-pour-tests",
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

function payloadPrevisions(temp13h: number): unknown {
  const jours = [JOUR_15, "2027-01-16", "2027-01-17"] as const;
  const heures: Record<string, unknown>[] = [];
  for (const jour of jours) {
    for (let h = 0; h < 24; h += 1) {
      heures.push(
        gelerProfond({
          debutIso: debutCreneau(jour, h),
          heure: `${String(h).padStart(2, "0")}:00`,
          temperatureC: jour === JOUR_15 && h === 13 ? temp13h : 20,
          pluieMm: 0,
          ventMoyenKmh: 10,
          rafalesKmh: 15,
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
    absenceConfirmee: true,
  });
}

function payloadMarines(): unknown {
  return gelerProfond({
    spotId: ID_SPOT,
    houleM: HOULE_M,
    ventCotierKmh: 14,
    hauteurMerM: 0.7,
    // Créneaux horaires datés, de 07h00 à 14h00 le 15/01/2027.
    creneaux: Array.from({ length: 8 }, (_, i) => ({
      debutIso: `${JOUR_15}T${String(7 + i).padStart(2, "0")}:00:00.000${FUSEAU}`,
      houleM: HOULE_M,
    })),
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
        id: "PE-S1",
        nom: "Point d'eau S1",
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
    mode: "arretee",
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
    arreterCollecte() {
      // Arrêt sans erreur : aucune panne (revue CASE).
      source.mode = "arretee";
    },
    etreEnPanne() {
      /* ce CASE n'utilise jamais la panne */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter() {
      source.compteurAppels += 1;
      if (source.mode !== "repondre") {
        // Collecte arrêtée : ne pas répondre, sans signaler de panne.
        return Promise.resolve(
          Object.freeze({
            ignore: true,
            motif: "collecte_arretee",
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
  return ORDRE_CONSULTATION.map((cle) =>
    creerSourceSimulee(INFOS[cle].idSource, INFOS[cle].typeDonnee),
  );
}

function configurerSourcesInitiales(sources: SourceSimulee[]): void {
  const parType = new Map(sources.map((s) => [s.typeDonnee, s]));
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
  parType
    .get("marines")!
    .repondre(
      payloadMarines(),
      INFOS.marines.majIso,
      INFOS.marines.receptionIso,
    );
  parType
    .get("vigilances")!
    .repondre(
      payloadVigilances(),
      INFOS.vigilances.majIso,
      INFOS.vigilances.receptionIso,
    );
  parType
    .get("previsions")!
    .repondre(
      payloadPrevisions(TEMP_13H_INITIALE),
      INFOS.previsions.majIso,
      INFOS.previsions.receptionIso,
    );
}

function arreterToutesCollectes(sources: SourceSimulee[]): void {
  for (const s of sources) s.arreterCollecte();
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
    [
      ID_SENTIER,
      NOM_SENTIER,
      ID_SPOT,
      NOM_SPOT,
      `${JOUR_15}T08:00:00.000${FUSEAU}`,
    ],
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

async function demarrerApplication(
  sources: SourceSimulee[],
): Promise<ContexteApp> {
  // Horloge initiale avant les consultations (après réception des données).
  const horloge = creerHorlogePilotable(`${JOUR_15}T08:00:00.000${FUSEAU}`);
  const lecteur = creerLecteur(decoupageMafate());

  const catalogue: Record<
    string,
    { sourceGratuite: boolean; typesDonnees: readonly string[] }
  > = {};
  for (const source of sources) {
    catalogue[source.id] = Object.freeze({
      sourceGratuite: true,
      typesDonnees: Object.freeze([source.typeDonnee]),
    });
  }

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: decoupageMafate(),
    registreSources: sources,
    cacheExterneVide: true,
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

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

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
    sources,
    horloge,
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

/**
 * Consultation normale selon le type — Données CASE
 * (itinéraire, prévisions ou spot).
 */
async function consulterInformation(
  client: ClientTest,
  cle: CleInfo,
  heureDepartIso: string,
): Promise<unknown> {
  if (cle === "etat_sentiers" || cle === "points_eau") {
    const { statut, corps } = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departId: ID_J_DEPART,
        arriveeId: ID_J_ARRIVEE,
        heureDepart: heureDepartIso,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    });
    expect(statut).toBeLessThan(500);
    expect(statut).not.toBe(401);
    // Complément page sentier si besoin d'état / points d'eau.
    const page = await lireJson(client, `/api/sentiers/${ID_SENTIER}`);
    expect(page.statut).toBeLessThan(500);
    return Object.freeze({ itineraire: corps, sentier: page.corps });
  }

  if (cle === "marines") {
    const { statut, corps } = await lireJson(client, `/api/spots/${ID_SPOT}`);
    expect(statut).toBeLessThan(500);
    expect(statut).not.toBe(401);
    return corps;
  }

  // prévisions et vigilances : endpoint zone (+ spot éventuel pour vigilances)
  const { statut, corps } = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE}/previsions`,
  );
  expect(statut).toBeLessThan(500);
  expect(statut).not.toBe(401);

  if (cle === "vigilances") {
    const spot = await lireJson(client, `/api/spots/${ID_SPOT}`);
    expect(spot.statut).toBeLessThan(500);
    return Object.freeze({ previsions: corps, spot: spot.corps });
  }
  return corps;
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

/** Même instant, quel que soit le décalage horaire écrit. */
function memeInstant(a: string, b: string): boolean {
  return Date.parse(a) === Date.parse(b);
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

function extraireDate(o: Record<string, unknown>): string | null {
  const candidats = [
    o.dateMiseAJour,
    o.miseAJour,
    o.dateProducteur,
    o.dateMaj,
    o.derniereDateMiseAJour,
    (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    (o.dateDonnee as { valeur?: unknown } | undefined)?.valeur,
    // Contrat partagé : `DateDonnee` ({ date, nature }).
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

function signalIndisponible(o: Record<string, unknown>): boolean {
  // Contrat partagé : état de fraîcheur `{ etat, dateDonnee }`.
  const etatFraicheur = (o.fraicheur as { etat?: unknown } | undefined)?.etat;
  if (etatFraicheur === "perimee" || etatFraicheur === "indisponible") {
    return true;
  }
  const statut = chaine(
    o.statut ?? o.etatFraicheur ?? o.fraicheur ?? o.disponibilite,
  ).toLowerCase();
  const texte = JSON.stringify(o).toLowerCase();
  return (
    statut.includes("indisponible") ||
    statut.includes("perime") ||
    statut.includes("périmé") ||
    o.disponible === false ||
    // Contrat des points d'eau : `sourceDisponible`.
    o.sourceDisponible === false ||
    o.indisponible === true ||
    texte.includes("indisponible") ||
    texte.includes(LIBELLE_ETAT_PERIME.toLowerCase())
  );
}

function messageSignalePanne(corps: unknown): boolean {
  const texte = JSON.stringify(corps).toLowerCase();
  return (
    /panne\s+de\s+la\s+source/.test(texte) ||
    /source\s+en\s+panne/.test(texte) ||
    /source\s+coupée/.test(texte) ||
    /source\s+coupee/.test(texte) ||
    (texte.includes("panne") && texte.includes("source"))
  );
}

function messageNommeElement(corps: unknown, element: string): boolean {
  const texte = JSON.stringify(corps);
  return texte.includes(element);
}

function localiserBlocs(
  corps: unknown,
  cle: CleInfo,
): Record<string, unknown>[] {
  return chercherNoeuds(corps, (o) => {
    const typeLocal = chaine(
      o.typeDonnee ?? o.type ?? o.nature ?? o.information,
    );
    if (typeLocal === INFOS[cle].typeDonnee || typeLocal === cle) return true;

    if (cle === "previsions") {
      return (
        o.previsionsHoraires !== undefined ||
        o.previsions !== undefined ||
        (Array.isArray(o.jours) && o.dateMiseAJour !== undefined)
      );
    }
    if (cle === "vigilances") {
      return (
        o.vigilanceMajeure !== undefined ||
        o.vigilances !== undefined ||
        o.vigilance !== undefined ||
        o.absenceConfirmee !== undefined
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
        o.etat !== undefined ||
        chaine(o.libelle).includes("inconnu")
      );
    }
    return (
      o.pointsEau !== undefined ||
      (Array.isArray(o.points) && chaine(o.sentierId) === ID_SENTIER)
    );
  });
}

type LectureInfo = {
  readonly aJour: boolean;
  readonly valeurPresente: boolean;
  readonly dateMiseAJour: string | null;
  readonly messageIndisponibilite: boolean;
  readonly elementNomme: boolean;
  readonly panneSignalee: boolean;
  readonly temperature13h: number | null;
  readonly houleM: number | null;
  readonly etatLibelle: string | null;
  readonly nbPointsEau: number;
  readonly absenceVigilanceConfirmee: boolean | null;
  readonly sentierDesactive: boolean | null;
};

function lireInformation(corps: unknown, cle: CleInfo): LectureInfo {
  const blocs = localiserBlocs(corps, cle);
  const panneSignalee = messageSignalePanne(corps);
  const elementNomme = messageNommeElement(corps, INFOS[cle].element);

  if (blocs.length === 0) {
    return {
      aJour: false,
      valeurPresente: false,
      dateMiseAJour: null,
      messageIndisponibilite: false,
      elementNomme,
      panneSignalee,
      temperature13h: null,
      houleM: null,
      etatLibelle: null,
      nbPointsEau: 0,
      absenceVigilanceConfirmee: null,
      sentierDesactive: null,
    };
  }

  const choisi =
    blocs.find((b) => extraireDate(b) !== null) ??
    blocs.find((b) => signalIndisponible(b)) ??
    blocs[0]!;

  // Sous-bloc propre à l'information consultée, avant tout autre.
  const propre: Record<CleInfo, unknown> = {
    previsions: choisi.previsions,
    vigilances: choisi.vigilances,
    marines: choisi.marines ?? choisi.donneesMarines,
    etat_sentiers: choisi.etatSentier ?? choisi.etat,
    points_eau: choisi.pointsEau,
  };
  const sous =
    commeObjet(propre[cle]) ??
    commeObjet(choisi.previsions) ??
    commeObjet(choisi.vigilances) ??
    commeObjet(choisi.donneesMarines) ??
    commeObjet(choisi.marines) ??
    commeObjet(choisi.etatSentier) ??
    // Contrat d'un sentier d'itinéraire : objet d'état (`etat.etat`).
    commeObjet(choisi.etat) ??
    commeObjet(choisi.pointsEau) ??
    choisi;

  const indispo = signalIndisponible(sous) || signalIndisponible(choisi);
  const dateMiseAJour = extraireDate(sous) ?? extraireDate(choisi);

  let temperature13h: number | null = null;
  let houleM: number | null = null;
  let etatLibelle: string | null = null;
  let nbPointsEau = 0;
  let absenceVigilanceConfirmee: boolean | null = null;
  let sentierDesactive: boolean | null = null;
  let valeurPresente = false;

  if (cle === "previsions") {
    const parcours = (noeud: unknown): void => {
      if (
        temperature13h !== null ||
        noeud === null ||
        typeof noeud !== "object"
      ) {
        return;
      }
      if (Array.isArray(noeud)) {
        for (const e of noeud) parcours(e);
        return;
      }
      const o = noeud as Record<string, unknown>;
      const debut = chaine(o.debutIso ?? o.heure ?? o.creneau);
      // Contrat : heure locale de La Réunion en nombre ; `debutIso` en UTC.
      const est13h =
        typeof o.heureLocale === "number"
          ? o.heureLocale === 13 &&
            Date.parse(debut) < Date.parse(`2027-01-16T00:00:00.000${FUSEAU}`)
          : debut.includes("13:00") || debut.includes("T13:");
      if (est13h) {
        const t = o.temperatureC ?? o.temperature ?? o.tempC;
        if (typeof t === "number") temperature13h = t;
      }
      for (const e of Object.values(o)) parcours(e);
    };
    parcours(corps);
    valeurPresente = temperature13h !== null && !indispo;
  } else if (cle === "marines") {
    const h =
      sous.houleM ??
      sous.houle ??
      choisi.houleM ??
      commeObjet(choisi.donneesMarines)?.houleM ??
      // Contrat : houle par créneau horaire.
      (Array.isArray(sous.creneaux)
        ? commeObjet(sous.creneaux[0])?.houleM
        : undefined);
    if (typeof h === "number") houleM = h;
    valeurPresente = houleM !== null && !indispo;
  } else if (cle === "etat_sentiers") {
    // Contrat : `libelle` donne l'état lisible (« inconnu — source
    // indisponible »), `etat` son code.
    etatLibelle = chaine(
      sous.libelle ??
        sous.etat ??
        sous.etatSentier ??
        choisi.etat ??
        choisi.libelle,
    );
    const desactive =
      sous.desactive ??
      sous.sentierDesactive ??
      sous.desactivation ??
      choisi.desactive ??
      choisi.sentierDesactive;
    if (typeof desactive === "boolean") {
      sentierDesactive = desactive;
    } else if (etatLibelle.length > 0) {
      sentierDesactive = false;
    }
    valeurPresente = etatLibelle === ETAT_SENTIER_OUVERT && !indispo;
  } else if (cle === "points_eau") {
    const pts =
      (Array.isArray(sous.points) ? sous.points : null) ??
      (Array.isArray(sous.pointsEau) ? sous.pointsEau : null) ??
      (Array.isArray(choisi.points) ? choisi.points : null) ??
      (Array.isArray(choisi.pointsEau) ? choisi.pointsEau : null) ??
      [];
    nbPointsEau = pts.length;
    valeurPresente = nbPointsEau >= 1 && !indispo;
  } else {
    // vigilances — contrat : `{ fraicheur, vigilances[], message }`.
    const liste = Array.isArray(sous.vigilances) ? sous.vigilances : null;
    const courante =
      (sous.fraicheur as { etat?: unknown } | undefined)?.etat === "courante";
    const absenceContrat =
      liste === null
        ? undefined
        : courante && !liste.some((v) => commeObjet(v)?.majeure === true);
    const abs =
      absenceContrat ??
      sous.absenceConfirmee ??
      choisi.absenceConfirmee ??
      (sous.vigilanceMajeure === false && !indispo
        ? true
        : sous.vigilanceMajeure === undefined
          ? null
          : false);
    if (typeof abs === "boolean") absenceVigilanceConfirmee = abs;
    else if (abs === null) absenceVigilanceConfirmee = null;
    valeurPresente =
      !indispo &&
      (sous.vigilanceMajeure === false ||
        sous.niveau !== undefined ||
        (liste !== null && courante) ||
        absenceVigilanceConfirmee === true);
  }

  return {
    aJour: valeurPresente && !indispo,
    valeurPresente,
    dateMiseAJour,
    messageIndisponibilite: indispo,
    elementNomme,
    panneSignalee,
    temperature13h,
    houleM,
    etatLibelle: etatLibelle || null,
    nbPointsEau,
    absenceVigilanceConfirmee,
    sentierDesactive,
  };
}

function heureDepartPour(instantIso: string): string {
  // Départ du jour encore utilisable pour la recherche trail.
  const d = new Date(instantIso);
  const h = d.getUTCHours() + 4; // approx La Réunion pour construire un départ
  const heure = Math.min(Math.max(h, 9), 16);
  return `${JOUR_15}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

describe("CASE-METEO-26 — donnée à jour jusqu'à l'âge maximal", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_26_donnee_a_jour_jusqu_a_l_age_maximal", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // Âges distincts lus via paramètres (revue : pas le même pour tous).
    expect(AGE_PREV_H).not.toBe(AGE_MARINES_H);
    expect(AGE_MARINES_H).not.toBe(AGE_VIG_H);
    expect(AGE_VIG_H).not.toBe(AGE_ETAT_H);
    expect(AGE_ETAT_H).not.toBe(AGE_EAU_H);

    const sources = creerCinqSources();
    configurerSourcesInitiales(sources);

    ctx = await demarrerApplication(sources);
    await ctx.declencherCollecte();

    for (const s of sources) {
      expect(
        s.compteurAppels,
        `collecte initiale ${s.typeDonnee}`,
      ).toBeGreaterThan(0);
    }

    // Aucune nouvelle collecte avant la dernière partie (Gherkin).
    arreterToutesCollectes(sources);
    const appelsApresInit = sources.map((s) => s.compteurAppels);

    const client = await creerEtConnecter(ctx.adresse);

    let aJourCount = 0;
    let perimeCount = 0;

    for (const cle of ORDRE_CONSULTATION) {
      const info = INFOS[cle];

      // ── Première heure : exactement l'âge maximal → encore à jour ──
      ctx.horloge.fixer(info.encoreAJour);
      const corpsAJour = await consulterInformation(
        client,
        cle,
        heureDepartPour(info.encoreAJour),
      );
      const lectureAJour = lireInformation(corpsAJour, cle);

      expect(lectureAJour.aJour, `${cle} à jour à ${info.encoreAJour}`).toBe(
        true,
      );
      expect(lectureAJour.valeurPresente, `${cle} valeur fournie`).toBe(true);
      expect(
        lectureAJour.messageIndisponibilite,
        `${cle} sans message d'indisponibilité`,
      ).toBe(false);
      expect(lectureAJour.dateMiseAJour, `${cle} date MAJ`).not.toBeNull();
      expect(
        memeInstant(lectureAJour.dateMiseAJour!, info.majIso),
        `${cle} date = ${info.majIso}`,
      ).toBe(true);
      expect(
        lectureAJour.panneSignalee,
        `${cle} aucun message de panne (à jour)`,
      ).toBe(false);

      // Valeurs nominales Gherkin
      if (cle === "previsions") {
        expect(lectureAJour.temperature13h).toBe(TEMP_13H_INITIALE);
      }
      if (cle === "marines") {
        expect(lectureAJour.houleM).toBe(HOULE_M);
      }
      if (cle === "etat_sentiers") {
        expect(lectureAJour.etatLibelle).toBe(ETAT_SENTIER_OUVERT);
      }
      if (cle === "points_eau") {
        expect(lectureAJour.nbPointsEau).toBe(1);
      }
      if (cle === "vigilances") {
        expect(lectureAJour.absenceVigilanceConfirmee).toBe(true);
      }

      aJourCount += 1;

      // ── Seconde heure : +1 min → périmée ───────────────────────────
      ctx.horloge.fixer(info.perimee);
      const corpsPerime = await consulterInformation(
        client,
        cle,
        heureDepartPour(info.perimee),
      );
      const lecturePerime = lireInformation(corpsPerime, cle);

      expect(
        lecturePerime.valeurPresente,
        `${cle} aucune valeur à ${info.perimee}`,
      ).toBe(false);
      expect(
        lecturePerime.messageIndisponibilite,
        `${cle} message d'indisponibilité`,
      ).toBe(true);
      expect(
        lecturePerime.elementNomme,
        `${cle} message nomme « ${info.element} »`,
      ).toBe(true);
      expect(
        lecturePerime.dateMiseAJour,
        `${cle} dernière date dans le message`,
      ).not.toBeNull();
      expect(
        memeInstant(lecturePerime.dateMiseAJour!, info.majIso),
        `${cle} dernière date = ${info.majIso}`,
      ).toBe(true);

      // L'âge n'est pas compté depuis la réception (+10 min) : à la seconde
      // heure, depuis la réception l'âge serait encore < max.
      const ageDepuisReceptionMin =
        (new Date(info.perimee).getTime() -
          new Date(info.receptionIso).getTime()) /
        (1000 * 60);
      expect(
        ageDepuisReceptionMin,
        `${cle} âge depuis réception encore < max (piège)`,
      ).toBeLessThan(info.ageMaxH * 60);
      // Pourtant périmée → l'app utilise la date de mise à jour.
      expect(lecturePerime.aJour).toBe(false);

      expect(
        lecturePerime.panneSignalee,
        `${cle} aucun message de panne (périmée)`,
      ).toBe(false);

      if (cle === "vigilances") {
        // À 11h31, l'absence de vigilance n'est plus confirmée (Gherkin).
        expect(
          lecturePerime.absenceVigilanceConfirmee,
          "absence de vigilance non confirmée",
        ).not.toBe(true);
      }

      if (cle === "etat_sentiers") {
        expect(
          lecturePerime.etatLibelle?.toLowerCase(),
          "état inconnu — source indisponible",
        ).toContain("inconnu");
        expect(chaine(lecturePerime.etatLibelle).toLowerCase()).toContain(
          "source indisponible",
        );
        expect(lecturePerime.sentierDesactive, "S1 non désactivé").toBe(false);
      }

      perimeCount += 1;
    }

    expect(aJourCount, "5/5 à jour à la 1ʳᵉ heure").toBe(5);
    expect(perimeCount, "5/5 périmées à la 2ᵉ heure").toBe(5);

    // Aucun appel source pendant les consultations (collectes arrêtées).
    for (let i = 0; i < sources.length; i += 1) {
      expect(
        sources[i]!.compteurAppels,
        `pas de collecte pendant les lectures (${sources[i]!.typeDonnee})`,
      ).toBe(appelsApresInit[i]);
    }

    // ── Nouvelle donnée à 12h05 ──────────────────────────────────────
    const sourcePrev = sources.find((s) => s.typeDonnee === "previsions")!;
    sourcePrev.repondre(
      payloadPrevisions(NOUVELLE_PREV.temperature13h),
      NOUVELLE_PREV.majIso,
      NOUVELLE_PREV.receptionIso,
    );
    ctx.horloge.fixer(NOUVELLE_PREV.collecteIso);
    await ctx.declencherCollecte();
    expect(sourcePrev.compteurAppels).toBeGreaterThan(
      appelsApresInit[sources.indexOf(sourcePrev)]!,
    );

    const corpsNouveau = await consulterInformation(
      client,
      "previsions",
      heureDepartPour(NOUVELLE_PREV.collecteIso),
    );
    const lectureNouveau = lireInformation(corpsNouveau, "previsions");

    expect(lectureNouveau.aJour, "nouvelle prévision à jour").toBe(true);
    expect(lectureNouveau.messageIndisponibilite).toBe(false);
    expect(lectureNouveau.temperature13h).toBe(NOUVELLE_PREV.temperature13h);
    expect(lectureNouveau.dateMiseAJour).not.toBeNull();
    expect(
      memeInstant(
        lectureNouveau.dateMiseAJour!,
        `${JOUR_15}T12:00:00.000+04:00`,
      ),
      "date 15/01/2027 à 12h00",
    ).toBe(true);
    expect(lectureNouveau.panneSignalee).toBe(false);
  });
});
