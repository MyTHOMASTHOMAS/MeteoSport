/**
 * CASE-METEO-44 — Date de réception si la source ne fournit pas de date
 * (SPEC-METEO-06 cas limite 6 ; REQ-104, REQ-113 ; ADR-005, ADR-011
 * points 2, 6, 8, 10).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : vrais connecteurs HTTP (`SRV-LIB-019..021`) +
 * `msw` (réponses enregistrées, aucune demande Internet) + collecte +
 * base `db-test` + horloge injectée (envoi 08h06 → réception 08h07).
 *
 * Frontière : autres réponses connecteurs → METEO-45 ; dates toutes
 * infos → METEO-25 ; âge max types → METEO-26 ; choix 2 réponses →
 * METEO-23 ; affichage nature → METEO-43 ; date incorrecte hors spec.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - Connecteurs ← SRV-LIB-019, 020, 021 + HTTP SRV-LIB-018
 *   (`signature-server-libs.md`)
 * - Registre SRV-SVC-020 ; collecte SRV-SVC-021 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 (`signature-server-domain.md`)
 * - `Horloge` / `SourceExterne` ← SRV-TYP-001, 008
 *   (`signature-server-fondations.md`)
 * - Routes météo / spot / trail ← SRV-CTL-004..007
 * - Helpers `creerClientTest`, `creerDependancesTest`,
 *   `reinitialiserBaseTest` ← `server/tests/helpers/`
 * - Fixtures ← `server/tests/fixtures/sources/<source>/` (ADR-011 §8)
 */
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { http, HttpResponse } from "msw";
import { setupServer } from "msw/node";

import { creerApplication } from "../../../src/app.js";
import { creerServiceCollecteMeteo } from "../../../src/services/meteo/weather-collection.service.js";
import type { AppConfig } from "../../../src/types/app-config.types.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";

/** Horloge — Données CASE (La Réunion UTC+4). */
const ENVOI_ISO = `${JOUR}T08:06:00.000${FUSEAU}`;
const RECEPTION_ISO = `${JOUR}T08:07:00.000${FUSEAU}`;
const LECTURE_0830 = `${JOUR}T08:30:00.000${FUSEAU}`;
const LECTURE_1407 = `${JOUR}T14:07:00.000${FUSEAU}`;
const LECTURE_1408 = `${JOUR}T14:08:00.000${FUSEAU}`;

/** Âge maximal de chaque type — Données CASE. */
const AGE_MAX_H = 6;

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
const ID_SPOT = uuidTest("meteo44-spot-temoin");
const NOM_SPOT = "Spot Témoin";
const ID_J_DEPART = uuidTest("meteo44-j-s1-a");
const ID_J_ARRIVEE = uuidTest("meteo44-j-s1-b");
const ID_SENTIER = uuidTest("meteo44-sentier-s1");
const NOM_SENTIER = "S1";
const LAT = -21.1;
const LON = 55.3;
const ALT_M = 50;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.meteo44@exemple.re",
  motDePasse: "Sentier-2027",
});

const URL_FORECAST = "https://api.open-meteo.com";
const URL_MARINE = "https://marine-api.open-meteo.com";
const URL_VIGILANCE = "https://public-api.meteofrance.fr";

const RACINE_FIXTURES = join(
  dirname(fileURLToPath(import.meta.url)),
  "../../fixtures/sources",
);

/**
 * Métadonnées par connecteur ADR-005 — valeurs lues à la main dans les
 * fixtures avant le test (Données / revue CASE).
 * `peutFournirDate` : après vérification du format réel (Open-Meteo n'a
 * pas de date producteur ; Météo-France vigilance oui via `update_time`).
 */
const CONNECTEURS_PREVUS = Object.freeze([
  Object.freeze({
    idRegistre: "openMeteoForecast",
    dossierFixture: "open-meteo-forecast",
    typeDonnee: "previsions",
    element: NOM_ZONE,
    /** Température 08h locale dans la fixture sans date. */
    valeurAttendue: 24,
    motifValeur: /24/,
    peutFournirDate: false,
    urls: Object.freeze([`${URL_FORECAST}/v1/forecast`]),
  }),
  Object.freeze({
    idRegistre: "openMeteoMarine",
    dossierFixture: "open-meteo-marine",
    typeDonnee: "marines",
    element: NOM_SPOT,
    /** Houle 08h locale dans la fixture. */
    valeurAttendue: 1.2,
    /**
     * Houle de la fixture encore affichée : 1,2 m à 08h, puis 1,15 m, 1,05 m
     * et 0,95 m une fois l'heure de 08h passée (lecture de 14h07).
     */
    motifValeur: /1[,.]2|1[,.]15|1[,.]05|0[,.]95/,
    peutFournirDate: false,
    urls: Object.freeze([`${URL_MARINE}/v1/marine`]),
  }),
  Object.freeze({
    idRegistre: "meteoFranceVigilance",
    dossierFixture: "meteo-france-vigilance",
    typeDonnee: "vigilances",
    element: NOM_ZONE,
    valeurAttendue: "vert",
    /**
     * Niveau reçu, et non le mot « vigilance », que contient aussi le
     * message d'indisponibilité.
     */
    motifValeur: /niveau":"vert|color_id.?1|niveau":"?1/i,
    peutFournirDate: true,
    urls: Object.freeze([
      `${URL_VIGILANCE}/v1/vigilance/outremer`,
      `${URL_VIGILANCE}/*`,
    ]),
  }),
] as const);

type MetaConnecteur = (typeof CONNECTEURS_PREVUS)[number];

type HorlogePilotable = Horloge & {
  fixer: (iso: string) => void;
  lire: () => string;
};

type DependancesApplication = {
  horloge: Horloge;
  configValidee: AppConfig;
  registreSources: unknown;
  accesBdd: AccesBdd;
  journaliseur: unknown;
  [cle: string]: unknown;
};

type ClientTest = ReturnType<typeof creerClientTest>;

type ModeReponse = "sans_date" | "avec_date";

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  dependances: DependancesApplication;
  fermer: () => Promise<void>;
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
    lire: () => instant.toISOString(),
  };
}

function lireFixtureJson(dossier: string, fichier: string): unknown {
  const chemin = join(RACINE_FIXTURES, dossier, fichier);
  const texte = readFileSync(chemin, "utf8");
  return gelerProfond(JSON.parse(texte) as unknown);
}

function polygoneZone(): unknown {
  return gelerProfond({
    type: "Polygon",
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

function decoupage(): unknown {
  return gelerProfond({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: ID_ZONE,
        properties: {
          identifiant: ID_ZONE,
          nom: NOM_ZONE,
          type: "secteur_altitude",
        },
        geometry: polygoneZone(),
      },
    ],
  });
}

function creerLecteur(fichier: unknown): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo44-valide-pour-tests",
    COOKIE_SECURE: "false",
    LOG_LEVEL: "info",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_MODEL: "stub",
    IA_ACTIVE: "false",
    METEO_FRANCE_API_KEY: "stub-mf-meteo44",
    CHEMIN_DECOUPAGE_METEO: "server/data/weather-zones.geojson",
  });
  return {
    lireEnvironnementBrut: () => ({ ...env }),
    lireFichierTexte: (chemin: string) => {
      if (/weather|zones|geojson/i.test(chemin)) {
        return Promise.resolve(JSON.stringify(fichier));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (/weather|zones|geojson/i.test(chemin)) {
        return Promise.resolve(structuredClone(fichier));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

/** Contrôle msw : mode + horloge avancée à la réception. */
const controleMsw = {
  mode: "sans_date" as ModeReponse,
  horloge: null as HorlogePilotable | null,
  /** N'accepter qu'un seul essai réussi par connecteur (Données). */
  appelsParSource: new Map<string, number>(),
  sourceActive: null as string | null,
};

function corpsPour(meta: MetaConnecteur): unknown {
  if (controleMsw.mode === "avec_date" && meta.peutFournirDate) {
    return lireFixtureJson(meta.dossierFixture, "reponse-avec-date.json");
  }
  return lireFixtureJson(meta.dossierFixture, "reponse-sans-date.json");
}

function handlerPour(
  meta: MetaConnecteur,
  motifUrl: string,
): ReturnType<typeof http.get> {
  return http.get(motifUrl, () => {
    // Envoi 08h06 → réception 08h07 (horloge injectée, pas d'attente réelle).
    controleMsw.horloge?.fixer(RECEPTION_ISO);

    const n = (controleMsw.appelsParSource.get(meta.idRegistre) ?? 0) + 1;
    controleMsw.appelsParSource.set(meta.idRegistre, n);

    return HttpResponse.json(
      corpsPour(meta) as Parameters<typeof HttpResponse.json>[0],
    );
  });
}

const gardeReseauMsw = setupServer(
  ...CONNECTEURS_PREVUS.flatMap((meta) =>
    meta.urls.map((u) => handlerPour(meta, u)),
  ),
  // Catch-all sources connues (sous-chemins).
  http.get(`${URL_FORECAST}/*`, () => {
    controleMsw.horloge?.fixer(RECEPTION_ISO);
    const meta = CONNECTEURS_PREVUS[0];
    const n = (controleMsw.appelsParSource.get(meta.idRegistre) ?? 0) + 1;
    controleMsw.appelsParSource.set(meta.idRegistre, n);
    return HttpResponse.json(
      corpsPour(meta) as Parameters<typeof HttpResponse.json>[0],
    );
  }),
  http.get(`${URL_MARINE}/*`, () => {
    controleMsw.horloge?.fixer(RECEPTION_ISO);
    const meta = CONNECTEURS_PREVUS[1];
    const n = (controleMsw.appelsParSource.get(meta.idRegistre) ?? 0) + 1;
    controleMsw.appelsParSource.set(meta.idRegistre, n);
    return HttpResponse.json(
      corpsPour(meta) as Parameters<typeof HttpResponse.json>[0],
    );
  }),
);

function idsDepuisRegistre(registre: unknown): string[] {
  if (Array.isArray(registre)) {
    return registre
      .map((s) => {
        if (s && typeof s === "object") {
          const o = s as Record<string, unknown>;
          return enTexte(o.id ?? o.identifiant ?? o.code ?? "");
        }
        return String(s);
      })
      .filter((id) => id.length > 0);
  }
  if (registre && typeof registre === "object") {
    const o = registre as Record<string, unknown>;
    if (typeof o.lister === "function") {
      const liste = (o.lister as () => unknown)();
      return idsDepuisRegistre(liste);
    }
    if (Array.isArray(o.sources)) return idsDepuisRegistre(o.sources);
    return Object.keys(o);
  }
  return [];
}

function metaPourIdRegistre(id: string): MetaConnecteur | undefined {
  const normalise = id.toLowerCase().replace(/[^a-z0-9]/g, "");
  return CONNECTEURS_PREVUS.find((m) => {
    const cible = m.idRegistre.toLowerCase().replace(/[^a-z0-9]/g, "");
    const dossier = m.dossierFixture.toLowerCase().replace(/[^a-z0-9]/g, "");
    return (
      normalise === cible ||
      normalise.includes(cible) ||
      normalise.includes(dossier.replace(/openmeteo/, "openmeteo")) ||
      (dossier.includes("forecast") && normalise.includes("forecast")) ||
      (dossier.includes("marine") && normalise.includes("marine")) ||
      (dossier.includes("vigilance") && normalise.includes("vigilance"))
    );
  });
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
    [ID_SENTIER, NOM_SENTIER, ID_SPOT, NOM_SPOT, ENVOI_ISO],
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
  horloge: HorlogePilotable;
  viderBase: boolean;
  garderBase?: boolean;
  accesBddExistant?: AccesBdd;
}): Promise<ContexteApp> {
  const lecteur = creerLecteur(decoupage());
  const dependances = creerDependancesTest({
    horloge: options.horloge,
    lecteurDonnees: lecteur,
    decoupageMeteo: decoupage(),
    adaptateursHttpReels: true,
    vigilancesMeteoFrance: true,
    cacheExterneVide: options.viderBase,
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_H,
      "age_max.marines": AGE_MAX_H,
      "age_max.vigilances": AGE_MAX_H,
      "age_max.etat_sentiers": AGE_MAX_H,
      "age_max.points_eau": AGE_MAX_H,
    }),
  }) as unknown as DependancesApplication;

  const accesBdd = options.accesBddExistant ?? dependances.accesBdd;
  dependances.accesBdd = accesBdd;
  dependances.horloge = options.horloge;

  if (options.viderBase && !options.garderBase) {
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentiel(accesBdd);
  }

  const application = creerApplication(
    dependances as unknown as Parameters<typeof creerApplication>[0],
  );
  const serveur = createServer(application);
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd,
    dependances,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
  };
}

async function declencherCollecte(
  dependances: DependancesApplication,
  idSource?: string,
): Promise<void> {
  if (typeof dependances.declencherCollecte === "function") {
    await (dependances.declencherCollecte as () => Promise<void>)();
    return;
  }

  const service = creerServiceCollecteMeteo({
    horloge: dependances.horloge,
    configValidee: dependances.configValidee,
    registreSources: dependances.registreSources as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["registreSources"],
    accesBdd: dependances.accesBdd,
    journaliseur: dependances.journaliseur as Parameters<
      typeof creerServiceCollecteMeteo
    >[0]["journaliseur"],
  });

  if (idSource && typeof service.collecterSource === "function") {
    await service.collecterSource(idSource, ID_ZONE);
    return;
  }
  if (typeof service.collecterMaintenant === "function") {
    await service.collecterMaintenant();
    return;
  }
  if (typeof service.collecter === "function") {
    await service.collecter();
    return;
  }
  if (typeof service.executer === "function") {
    await service.executer();
    return;
  }
  throw new Error("point d'entrée collecte manquant (SRV-SVC-021)");
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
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
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
  return client;
}

async function reconnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  const connexion = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
  return client;
}

async function lireJson(
  client: ClientTest,
  chemin: string,
  init?: RequestInit,
): Promise<unknown> {
  const reponse = await client.fetch(chemin, init);
  const texte = await reponse.text();
  if (!texte) return null;
  try {
    return JSON.parse(texte) as unknown;
  } catch {
    return texte;
  }
}

async function consulterApplication(client: ClientTest): Promise<unknown> {
  const previsions = await lireJson(
    client,
    `/api/meteo/zones/${ID_ZONE}/previsions`,
  );
  const spot = await lireJson(client, `/api/spots/${ID_SPOT}`);
  const itineraire = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      departId: ID_J_DEPART,
      arriveeId: ID_J_ARRIVEE,
      heureDepart: `${JOUR}T09:00:00.000${FUSEAU}`,
      typeSortie: "aller_simple",
      // Dénivelé large : la contrainte de dénivelé est hors du cas.
      deniveleAccepte: 5000,
    }),
  });
  return gelerProfond({ previsions, spot, itineraire });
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

function texteSerre(v: unknown): string {
  return JSON.stringify(v ?? null).toLowerCase();
}

function dateContient(date: string, fragment: string): boolean {
  return (
    date.includes(fragment) ||
    date.includes(fragment.replace(":", "h")) ||
    date.includes(fragment.replace("T", " "))
  );
}

type BlocLu = {
  readonly present: boolean;
  readonly aValeur: boolean;
  readonly dateIso: string | null;
  readonly nature: "reception" | "mise_a_jour" | "inconnue" | null;
  readonly messageIndisponibilite: boolean;
  readonly elementNomme: boolean;
};

function extraireNature(o: Record<string, unknown>): BlocLu["nature"] {
  const candidats = [
    o.typeHorodatage,
    o.natureDate,
    o.nature,
    o.kind,
    (o.fraicheur as { typeHorodatage?: unknown } | undefined)?.typeHorodatage,
    (o.fraicheur as { natureDate?: unknown } | undefined)?.natureDate,
    (o.fraicheur as { dateDonnee?: { nature?: unknown } | null } | undefined)
      ?.dateDonnee?.nature,
  ];
  for (const c of candidats) {
    if (typeof c !== "string") continue;
    const t = c.toLowerCase();
    if (t.includes("reception") || t.includes("réception")) return "reception";
    if (t.includes("mise") || t.includes("producteur") || t.includes("maj")) {
      return "mise_a_jour";
    }
  }
  // Repli textuel autour des champs date.
  const t = texteSerre(o);
  if (
    /typehorodatage":"reception"|naturedate":"reception"|nature":"reception/.test(
      t,
    )
  ) {
    return "reception";
  }
  if (/mise_a_jour|miseajour|producteur/.test(t) && !/reception/.test(t)) {
    return "mise_a_jour";
  }
  if (/réception|reception/.test(t) && /date/.test(t)) return "reception";
  return null;
}

function extraireDate(o: Record<string, unknown>): string | null {
  const candidats = [
    o.dateReception,
    o.dateMiseAJour,
    o.miseAJour,
    o.reception,
    o.date,
    (o.fraicheur as { dateReception?: unknown } | undefined)?.dateReception,
    (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour,
    // Contrat partagé `schemaFraicheur` : date et nature dans `dateDonnee`.
    (o.fraicheur as { dateDonnee?: { date?: unknown } | null } | undefined)
      ?.dateDonnee?.date,
  ];
  for (const c of candidats) {
    if (typeof c === "string" && c.trim().length > 0) return c;
  }
  return null;
}

function noeudsPourType(
  reponse: unknown,
  meta: MetaConnecteur,
): Record<string, unknown>[] {
  const type = meta.typeDonnee;
  return chercherNoeuds(reponse, (o) => {
    const t = texteSerre(o);
    if (type === "previsions") {
      return (
        t.includes("prevision") ||
        t.includes("temperature") ||
        o.zoneId === ID_ZONE ||
        enTexte(o.nomZone ?? o.nom ?? "") === NOM_ZONE
      );
    }
    if (type === "marines") {
      return (
        t.includes("marine") ||
        t.includes("houle") ||
        t.includes("wave") ||
        o.spotId === ID_SPOT
      );
    }
    return (
      t.includes("vigilance") ||
      o.vigilanceMajeure !== undefined ||
      o.niveau !== undefined
    );
  });
}

function lireBloc(reponse: unknown, meta: MetaConnecteur): BlocLu {
  // Seuls les blocs datés de la donnée (ceux qui portent leur fraîcheur) sont
  // lus : un nœud englobant, comme la racine de l'itinéraire, porterait aussi
  // les messages d'autres données (points d'eau…), hors de ce cas.
  const tous = noeudsPourType(reponse, meta);
  const dates = tous.filter((n) => n.fraicheur !== undefined);
  const noeuds = dates.length > 0 ? dates : tous;
  if (noeuds.length === 0) {
    return {
      present: false,
      aValeur: false,
      dateIso: null,
      nature: null,
      messageIndisponibilite: false,
      elementNomme: false,
    };
  }

  const texte = texteSerre(noeuds);
  const aValeur = meta.motifValeur.test(texte);
  let dateIso: string | null = null;
  let nature: BlocLu["nature"] = null;
  for (const n of noeuds) {
    dateIso = dateIso ?? extraireDate(n);
    nature = nature ?? extraireNature(n);
  }

  const messageIndisponibilite =
    /indisponible|périm|perime|non disponible/.test(texte) ||
    noeuds.some((n) => n.indisponible === true || n.disponible === false);

  // L'élément est nommé par la réponse qui contient le bloc daté.
  const texteReponse = texteSerre(tous);
  const elementNomme =
    texteReponse.includes(meta.element.toLowerCase()) ||
    (meta.typeDonnee === "marines"
      ? texteReponse.includes("spot")
      : texteReponse.includes("zone") || texteReponse.includes(ID_ZONE));

  return {
    present: true,
    aValeur,
    dateIso,
    nature,
    messageIndisponibilite,
    elementNomme,
  };
}

function assertDateReception(
  bloc: BlocLu,
  meta: MetaConnecteur,
  contexte: string,
): void {
  expect(bloc.present, `${contexte} ${meta.idRegistre} présent`).toBe(true);
  expect(bloc.elementNomme, `${contexte} élément nommé`).toBe(true);
  expect(bloc.dateIso, `${contexte} date présente`).toBeTruthy();
  expect(
    dateContient(bloc.dateIso!, "08:07") ||
      dateContient(bloc.dateIso!, "04:07"),
    `${contexte} date = réception 08h07 (pas envoi 08h06 ni consultation)`,
  ).toBe(true);
  // Pas l'heure d'envoi ni une heure de prévision utilisée comme MAJ.
  expect(
    dateContient(bloc.dateIso!, "08:06"),
    `${contexte} ≠ heure d'envoi 08h06`,
  ).toBe(false);
  expect(bloc.nature, `${contexte} nature réception`).toBe("reception");
}

function assertLecture(
  bloc: BlocLu,
  meta: MetaConnecteur,
  horloge: string,
  attendu: {
    valeur: boolean;
    messageIndispo: boolean;
  },
): void {
  const ctx = `${meta.idRegistre}@${horloge}`;
  assertDateReception(bloc, meta, ctx);
  expect(bloc.aValeur, `${ctx} valeur`).toBe(attendu.valeur);
  expect(bloc.messageIndisponibilite, `${ctx} message indispo`).toBe(
    attendu.messageIndispo,
  );
  if (!attendu.valeur) {
    // Aucune valeur inventée (pas 0).
    expect(bloc.aValeur).toBe(false);
  }
}

describe("CASE-METEO-44 — date de réception sans date de mise à jour", () => {
  let fermerCourant: (() => Promise<void>) | undefined;

  beforeAll(() => {
    gardeReseauMsw.listen({
      onUnhandledRequest(request, print) {
        try {
          const { hostname } = new URL(request.url);
          if (hostname === "127.0.0.1" || hostname === "localhost") {
            return;
          }
        } catch {
          /* laisser print.error */
        }
        print.error();
      },
    });
  });

  afterAll(() => {
    gardeReseauMsw.close();
  });

  afterEach(async () => {
    if (fermerCourant) {
      await fermerCourant();
      fermerCourant = undefined;
    }
    controleMsw.appelsParSource.clear();
    controleMsw.horloge = null;
    controleMsw.mode = "sans_date";
    controleMsw.sourceActive = null;
  });

  it("test_CASE_METEO_44_date_de_reception_sans_date_de_mise_a_jour", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    // ── Registre applicatif : N ≥ 3, fixture obligatoire ───────────
    const horlogeRegistre = creerHorlogePilotable(ENVOI_ISO);
    const depsRegistre = creerDependancesTest({
      horloge: horlogeRegistre,
      adaptateursHttpReels: true,
      // Les trois connecteurs de l'ADR-005, vigilances comprises.
      vigilancesMeteoFrance: true,
    }) as unknown as DependancesApplication;

    const idsRegistre = idsDepuisRegistre(depsRegistre.registreSources);
    expect(
      idsRegistre.length,
      "N connecteurs dans le registre (N ≥ 3)",
    ).toBeGreaterThanOrEqual(3);

    const metasTestees: MetaConnecteur[] = [];
    for (const id of idsRegistre) {
      const meta = metaPourIdRegistre(id);
      expect(
        meta,
        `connecteur registre « ${id} » sans réponse de test / fixture`,
      ).toBeTruthy();
      // Fixture sans date obligatoire.
      expect(() =>
        lireFixtureJson(meta!.dossierFixture, "reponse-sans-date.json"),
      ).not.toThrow();
      metasTestees.push(meta!);
    }
    expect(metasTestees.length, "N sur N").toBe(idsRegistre.length);
    expect(metasTestees.length).toBeGreaterThanOrEqual(3);

    // ── Pour chaque connecteur : réponse sans date ─────────────────
    for (const meta of metasTestees) {
      controleMsw.mode = "sans_date";
      controleMsw.appelsParSource.clear();
      controleMsw.sourceActive = meta.idRegistre;

      const horloge = creerHorlogePilotable(ENVOI_ISO);
      controleMsw.horloge = horloge;

      const ctx = await demarrerApplication({
        horloge,
        viderBase: true,
      });
      fermerCourant = ctx.fermer;

      // Un seul essai réussi, puis aucun autre (Données).
      horloge.fixer(ENVOI_ISO);
      await declencherCollecte(ctx.dependances, meta.idRegistre);
      // Après réception, horloge ≥ 08h07.
      expect(new Date(horloge.maintenant()).getTime()).toBeGreaterThanOrEqual(
        new Date(RECEPTION_ISO).getTime(),
      );

      const appels = controleMsw.appelsParSource.get(meta.idRegistre) ?? 0;
      expect(appels, `${meta.idRegistre} un essai`).toBeGreaterThanOrEqual(1);
      const appelsApresCollecte = appels;

      let client = await creerEtConnecter(ctx.adresse);

      // Lecture 08h30 — valeur oui, date réception, pas d'indispo.
      horloge.fixer(LECTURE_0830);
      let reponse = await consulterApplication(client);
      let bloc = lireBloc(reponse, meta);
      assertLecture(bloc, meta, "08h30", {
        valeur: true,
        messageIndispo: false,
      });
      const dateApres0830 = bloc.dateIso;
      const natureApres0830 = bloc.nature;

      // Redémarrage entre 08h30 et 14h07 — base gardée ; pas de nouvelle
      // collecte (Données : un seul essai réussi).
      await ctx.fermer();
      fermerCourant = undefined;

      horloge.fixer(LECTURE_0830);
      const ctx2 = await demarrerApplication({
        horloge,
        viderBase: false,
        garderBase: true,
        accesBddExistant: ctx.accesBdd,
      });
      fermerCourant = ctx2.fermer;
      // Pas de nouvelle collecte après redémarrage.
      expect(controleMsw.appelsParSource.get(meta.idRegistre) ?? 0).toBe(
        appelsApresCollecte,
      );

      client = await reconnecter(ctx2.adresse);
      reponse = await consulterApplication(client);
      bloc = lireBloc(reponse, meta);
      assertLecture(bloc, meta, "après redémarrage", {
        valeur: true,
        messageIndispo: false,
      });
      expect(bloc.dateIso, "date inchangée après redémarrage").toBe(
        dateApres0830,
      );
      expect(bloc.nature, "nature réception gardée").toBe(natureApres0830);
      expect(bloc.nature).toBe("reception");

      // 14h07 — encore à jour (limite incluse, 6 h exactes).
      horloge.fixer(LECTURE_1407);
      reponse = await consulterApplication(client);
      bloc = lireBloc(reponse, meta);
      assertLecture(bloc, meta, "14h07", {
        valeur: true,
        messageIndispo: false,
      });

      // 14h08 — périmée ; date réception toujours indiquée.
      horloge.fixer(LECTURE_1408);
      reponse = await consulterApplication(client);
      bloc = lireBloc(reponse, meta);
      assertLecture(bloc, meta, "14h08", {
        valeur: false,
        messageIndispo: true,
      });
      assertDateReception(bloc, meta, "14h08");

      await ctx2.fermer();
      fermerCourant = undefined;
    }

    // ── Réponse avec une date (connecteurs qui le peuvent) ─────────
    const avecDate = metasTestees.filter((m) => m.peutFournirDate);
    for (const meta of avecDate) {
      expect(() =>
        lireFixtureJson(meta.dossierFixture, "reponse-avec-date.json"),
      ).not.toThrow();

      controleMsw.mode = "avec_date";
      controleMsw.appelsParSource.clear();
      controleMsw.sourceActive = meta.idRegistre;

      const horloge = creerHorlogePilotable(ENVOI_ISO);
      controleMsw.horloge = horloge;

      const ctx = await demarrerApplication({
        horloge,
        viderBase: true,
      });
      fermerCourant = ctx.fermer;

      horloge.fixer(ENVOI_ISO);
      await declencherCollecte(ctx.dependances, meta.idRegistre);

      const client = await creerEtConnecter(ctx.adresse);
      horloge.fixer(LECTURE_0830);
      const reponse = await consulterApplication(client);
      const bloc = lireBloc(reponse, meta);

      expect(bloc.present).toBe(true);
      expect(bloc.aValeur).toBe(true);
      expect(bloc.dateIso).toBeTruthy();
      expect(
        dateContient(bloc.dateIso!, "08:00") ||
          dateContient(bloc.dateIso!, "04:00"),
        `${meta.idRegistre} date MAJ 08h00 (pas réception 08h07)`,
      ).toBe(true);
      expect(
        dateContient(bloc.dateIso!, "08:07"),
        `${meta.idRegistre} réception ne remplace pas la MAJ`,
      ).toBe(false);
      expect(bloc.nature, "nature mise à jour").toBe("mise_a_jour");

      await ctx.fermer();
      fermerCourant = undefined;
    }
  });
});
