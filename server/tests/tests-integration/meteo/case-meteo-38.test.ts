/**
 * CASE-METEO-38 — Zone d'un spot selon sa position précise
 * (SPEC-METEO-02 AC-1 spots, REQ-032, REQ-108 ; P-6 altitude 0 m ;
 * ADR-002, ADR-007, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + PostGIS `db-test` (TZ=UTC) ; rattachement
 * spatial réel (pas simulé) ; secteur de pluie ignoré pour prévisions /
 * vigilances.
 *
 * Frontière : points sentier → METEO-07 ; clarté → PECHE-02 ;
 * 3 jours / page → METEO-11/12 / PECHE-03 ; panne vigilances → METEO-46 ;
 * message P6 → METEO-30.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT `app.js` (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; lecture SRV-SVC-023 ; page spot SRV-CTL-007 /
 *   SRV-SVC-032 (`signature-server-services.md`, `signature-server-controllers.md`)
 * - Découpage SRV-CFG-003 ; dépôt référentiel SRV-LIB-011 (PostGIS)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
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
import type { TypeDonneeSource } from "../../../src/types/weather-source.types.js";
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

const FUSEAU_PROCESSUS = "UTC";
const JOUR = "2027-01-15";
const FUSEAU = "+04:00";
const INSTANT_ISO = `${JOUR}T08:00:00.000${FUSEAU}`;
const MAJ_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
const HEURE_09 = "09:00";
const AGE_MAX_HEURES = 6;
const ALTITUDE_SPOT_M = 0;

const ID_SRC_PREV = "src-previsions-meteo38";
const ID_SRC_VIG = "src-vigilances-meteo38";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.meteo38@exemple.re",
  motDePasse: "Sentier-2027",
});

const TEMPS = Object.freeze({
  "a-haut": 15,
  "b-est": 26,
  "c-bas": 24,
  "d-mer": 20,
  "e-cote": 28,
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

type SpotAttendu = {
  readonly id: string;
  readonly nom: string;
  readonly longitude: number;
  readonly latitude: number;
  readonly secteurPluieId: string | null;
  readonly zoneId: string | null;
  readonly temperatureC: number | null;
  readonly vigilanceMajeure: boolean;
  /** Absence de vigilance confirmée (source OK) vs non confirmée (P6). */
  readonly absenceVigilanceConfirmee: boolean;
};

const SPOTS: readonly SpotAttendu[] = Object.freeze([
  Object.freeze({
    id: uuidTest("meteo38-spot-p1"),
    nom: "P1",
    longitude: 55.45,
    latitude: -21.05,
    secteurPluieId: "b-est",
    zoneId: "c-bas",
    temperatureC: 24,
    vigilanceMajeure: false,
    absenceVigilanceConfirmee: true,
  }),
  Object.freeze({
    id: uuidTest("meteo38-spot-p2"),
    nom: "P2",
    longitude: 55.5,
    latitude: -21.05,
    secteurPluieId: "c-bas",
    zoneId: "b-est",
    temperatureC: 26,
    vigilanceMajeure: true,
    absenceVigilanceConfirmee: false,
  }),
  Object.freeze({
    id: uuidTest("meteo38-spot-p3"),
    nom: "P3",
    longitude: 55.55,
    latitude: -21.05,
    secteurPluieId: "c-bas",
    zoneId: "b-est",
    temperatureC: 26,
    vigilanceMajeure: true,
    absenceVigilanceConfirmee: false,
  }),
  Object.freeze({
    id: uuidTest("meteo38-spot-p4"),
    nom: "P4",
    longitude: 55.6,
    latitude: -21.05,
    secteurPluieId: null,
    zoneId: "b-est",
    temperatureC: 26,
    vigilanceMajeure: true,
    absenceVigilanceConfirmee: false,
  }),
  Object.freeze({
    id: uuidTest("meteo38-spot-p5"),
    nom: "P5",
    longitude: 55.45,
    latitude: -20.95,
    secteurPluieId: null,
    zoneId: "e-cote",
    temperatureC: 28,
    vigilanceMajeure: false,
    absenceVigilanceConfirmee: true,
  }),
  Object.freeze({
    id: uuidTest("meteo38-spot-p6"),
    nom: "P6",
    longitude: 55.601,
    latitude: -21.05,
    secteurPluieId: "b-est",
    zoneId: null,
    temperatureC: null,
    vigilanceMajeure: false,
    absenceVigilanceConfirmee: false,
  }),
]);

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

type FichierDecoupage = { contenu: FeatureCollection };

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  repondre: (donnees: unknown, date: string) => void;
  etreEnPanne: () => void;
  atteindreQuota: () => void;
  payload: unknown;
  dateMaj: string;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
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
  id: string;
  type: string;
  geometry: PolygoneGeoJson;
  altitudeMin?: number | null;
  altitudeMax?: number | null;
}): FeatureZone {
  const properties: Record<string, unknown> = {
    identifiant: options.id,
    nom: options.id,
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
    id: options.id,
    properties,
    geometry: options.geometry,
  });
}

/** Zones Gherkin (bords compris, sans chevauchement). */
function decoupageZones(ordreInverse = false): FeatureCollection {
  const features: FeatureZone[] = [
    featureZone({
      id: "a-haut",
      type: "secteur_altitude",
      geometry: polygoneRect(55.4, -21.1, 55.5, -21.0),
      altitudeMin: 500,
      altitudeMax: null,
    }),
    featureZone({
      id: "b-est",
      type: "station",
      geometry: polygoneRect(55.5, -21.1, 55.6, -21.0),
      altitudeMin: null,
      altitudeMax: null,
    }),
    featureZone({
      id: "c-bas",
      type: "secteur_altitude",
      geometry: polygoneRect(55.4, -21.1, 55.5, -21.0),
      altitudeMin: null,
      altitudeMax: 500,
    }),
    featureZone({
      id: "d-mer",
      type: "secteur_altitude",
      geometry: polygoneRect(55.4, -20.98, 55.5, -20.9),
      altitudeMin: null,
      altitudeMax: 0,
    }),
    featureZone({
      id: "e-cote",
      type: "secteur_altitude",
      geometry: polygoneRect(55.4, -20.98, 55.5, -20.9),
      altitudeMin: 0,
      altitudeMax: null,
    }),
  ];
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: ordreInverse ? [...features].reverse() : features,
  });
}

function creerLecteur(fichier: FichierDecoupage): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo38-valide-pour-tests",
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
        return Promise.resolve(JSON.stringify(fichier.contenu));
      }
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (
        chemin.includes("weather") ||
        chemin.includes("zones") ||
        chemin.includes("geojson")
      ) {
        return Promise.resolve(structuredClone(fichier.contenu));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    payload: null,
    dateMaj: MAJ_ISO,
    repondre(donnees, date) {
      source.payload = donnees;
      source.dateMaj = date;
    },
    etreEnPanne() {
      /* no-op */
    },
    atteindreQuota() {
      /* no-op */
    },
    collecter(secteur: { zoneId?: string; id?: string }) {
      const zoneId = String(secteur.zoneId ?? secteur.id ?? "");
      const payload = source.payload as Record<string, unknown> | null;
      const parZone =
        payload && typeof payload === "object" ? payload[zoneId] : undefined;
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateMaj,
          // Données de la zone telles que la source les fournit.
          donnees: Object.freeze({
            zoneId,
            ...((parZone ?? payload ?? {}) as Record<string, unknown>),
          }),
        }),
      );
    },
  };
  return source;
}

async function preparerSpots(accesBdd: AccesBdd): Promise<void> {
  for (const spot of SPOTS) {
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'spot_peche', $2, $3::timestamptz)
       ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
      [spot.id, spot.nom, MAJ_ISO],
    );
    await accesBdd.query(
      `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
       VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, $4)
       ON CONFLICT (id) DO UPDATE SET
         position = EXCLUDED.position,
         secteur_pluie_zone_id = EXCLUDED.secteur_pluie_zone_id`,
      [spot.id, spot.longitude, spot.latitude, spot.secteurPluieId],
    );
  }
}

async function demarrerApplication(options: {
  fichier: FichierDecoupage;
  sourcePrev: SourceSimulee;
  sourceVig: SourceSimulee;
  accesBddExistant?: AccesBdd;
  reinitialiser?: boolean;
}): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT_ISO);
  const lecteur = creerLecteur(options.fichier);

  const dependances = creerDependancesTest({
    horloge,
    accesBdd: options.accesBddExistant,
    lecteurDonnees: lecteur,
    decoupageMeteo: options.fichier.contenu,
    registreSources: [options.sourcePrev, options.sourceVig],
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_HEURES,
      "age_max.vigilances": AGE_MAX_HEURES,
      altitude_spot_m: ALTITUDE_SPOT_M,
    }),
    catalogueSources: Object.freeze({
      [ID_SRC_PREV]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["previsions"]),
      }),
      [ID_SRC_VIG]: Object.freeze({
        sourceGratuite: true,
        typesDonnees: Object.freeze(["vigilances"]),
      }),
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  if (options.reinitialiser !== false && !options.accesBddExistant) {
    await reinitialiserBaseTest(dependances.accesBdd);
    await preparerSpots(dependances.accesBdd);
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
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte: async () => {
      if (typeof dependances.declencherCollecte === "function") {
        await dependances.declencherCollecte();
      } else if (typeof dependances.serviceCollecte?.executer === "function") {
        await dependances.serviceCollecte.executer();
      } else {
        throw new Error("collecte SRV-SVC-021 manquante");
      }
    },
  };
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
  const client = creerClientTest(adresse);
  await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: ["peche", "trail"],
    }),
  });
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

async function lireSpot(
  client: ClientTest,
  spotId: string,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(`/api/spots/${spotId}`);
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

function texteCorps(corps: unknown): string {
  try {
    return JSON.stringify(corps);
  } catch {
    return String(corps);
  }
}

function extraireZoneId(corps: unknown): string | null {
  const o = corps as Record<string, unknown>;
  const candidates = [
    o.zoneId,
    o.zoneMeteoId,
    o.zone,
    (o.zone as { identifiant?: unknown } | undefined)?.identifiant,
    (o.meteo as { zoneId?: unknown } | undefined)?.zoneId,
    (o.previsions as { zoneId?: unknown } | undefined)?.zoneId,
    // Contrat de la page du spot : zone des prévisions (`previsions.meteo`).
    (o.previsions as { meteo?: { zoneId?: unknown } } | undefined)?.meteo
      ?.zoneId,
  ];
  for (const c of candidates) {
    if (typeof c === "string" && c.length > 0) {
      return c;
    }
  }
  return null;
}

function extraireTemperature09h(corps: unknown): number | null {
  let trouvee: number | null = null;
  const parcours = (n: unknown): void => {
    if (n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    const heure = enTexte(o.heure ?? o.creneau ?? "");
    const est09 =
      heure.includes("09:00") ||
      heure.includes("09h00") ||
      heure.startsWith("09");
    const t = o.temperatureC ?? o.temperature ?? o.tempC;
    if (typeof t === "number" && (est09 || trouvee === null)) {
      if (est09) trouvee = t;
      else if (trouvee === null) trouvee = t;
    }
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(corps);
  return trouvee;
}

function vigilanceMajeureAffichee(corps: unknown): boolean {
  // Contrat de la page du spot : vigilances de la zone, une par entrée.
  const bloc = (
    corps as { previsions?: { vigilances?: { vigilances?: unknown } } }
  ).previsions?.vigilances?.vigilances;
  if (Array.isArray(bloc)) {
    return bloc.some(
      (v) => (v as { majeure?: unknown } | null)?.majeure === true,
    );
  }
  const texte = texteCorps(corps).toLowerCase();
  const o = corps as Record<string, unknown>;
  const vig =
    o.vigilance ?? o.vigilances ?? o.vigilanceOfficielle ?? o.vigilanceMajeure;
  if (vig === true) return true;
  if (typeof vig === "string" && /majeur|orange|rouge|alerte/i.test(vig)) {
    return true;
  }
  if (vig !== null && typeof vig === "object") {
    const v = vig as Record<string, unknown>;
    if (v.majeure === true || v.niveau === "majeure" || v.presente === true) {
      return true;
    }
    if (Array.isArray(vig) && vig.length > 0) {
      return vig.some((item) => {
        if (typeof item === "object" && item !== null) {
          const i = item as Record<string, unknown>;
          return (
            i.majeure === true ||
            enTexte(i.niveau ?? "")
              .toLowerCase()
              .includes("majeur")
          );
        }
        return false;
      });
    }
  }
  return (
    texte.includes("vigilance majeure") ||
    (texte.includes("vigilance") &&
      (texte.includes("majeure") ||
        texte.includes("orange") ||
        texte.includes("rouge")))
  );
}

function absenceVigilanceConfirmee(corps: unknown): boolean {
  // Contrat de la page du spot : l'absence n'est confirmée que si les
  // vigilances de la zone sont à jour et qu'aucune n'est majeure.
  const bloc = (
    corps as {
      previsions?: {
        vigilances?: {
          fraicheur?: { etat?: unknown };
          vigilances?: unknown;
        };
      };
    }
  ).previsions?.vigilances;
  if (bloc !== undefined && Array.isArray(bloc.vigilances)) {
    return (
      bloc.fraicheur?.etat === "courante" &&
      !bloc.vigilances.some(
        (v) => (v as { majeure?: unknown } | null)?.majeure === true,
      )
    );
  }
  const texte = texteCorps(corps).toLowerCase();
  if (
    texte.includes("sans vigilance") ||
    texte.includes("aucune vigilance") ||
    texte.includes("pas de vigilance") ||
    texte.includes("absence de vigilance")
  ) {
    return true;
  }
  const o = corps as Record<string, unknown>;
  const vig = o.vigilance ?? o.vigilances ?? o.vigilanceOfficielle;
  if (vig === null || vig === undefined) {
    return true;
  }
  if (typeof vig === "object" && !Array.isArray(vig)) {
    const v = vig as Record<string, unknown>;
    if (v.majeure === false && v.indisponible !== true) {
      return true;
    }
    if (v.niveau === "aucune" || v.niveau === "vert") {
      return true;
    }
  }
  if (Array.isArray(vig) && vig.length === 0) {
    return true;
  }
  return false;
}

function absenceVigilanceNonConfirmee(corps: unknown): boolean {
  const texte = texteCorps(corps).toLowerCase();
  return (
    texte.includes("indisponib") ||
    texte.includes("non confirm") ||
    texte.includes("hors des zones") ||
    (corps as Record<string, unknown>).indisponible === true
  );
}

function preparerSources(
  sourcePrev: SourceSimulee,
  sourceVig: SourceSimulee,
): void {
  const prevParZone: Record<string, unknown> = {};
  for (const [zoneId, temperatureC] of Object.entries(TEMPS)) {
    prevParZone[zoneId] = Object.freeze({
      previsionsHoraires: Object.freeze([
        Object.freeze({ heure: HEURE_09, temperatureC }),
      ]),
    });
  }
  sourcePrev.repondre(gelerProfond(prevParZone), MAJ_ISO);

  const vigParZone: Record<string, unknown> = {};
  for (const zoneId of Object.keys(TEMPS)) {
    // Niveaux officiels : rouge (majeure) pour « b-est », vert ailleurs.
    vigParZone[zoneId] = Object.freeze({
      niveau: zoneId === "b-est" ? "rouge" : "vert",
    });
  }
  sourceVig.repondre(gelerProfond(vigParZone), MAJ_ISO);
}

async function verifierSixSpots(
  client: ClientTest,
  etiquette: string,
): Promise<void> {
  for (const spot of SPOTS) {
    const { statut, corps } = await lireSpot(client, spot.id);
    expect(statut, `${etiquette} ${spot.id} statut`).toBeLessThan(500);
    expect(statut).not.toBe(401);

    if (spot.zoneId === null) {
      expect(extraireZoneId(corps), `${etiquette} ${spot.id} zone`).toBeNull();
      expect(
        extraireTemperature09h(corps),
        `${etiquette} ${spot.id} temp`,
      ).toBeNull();
      expect(
        vigilanceMajeureAffichee(corps),
        `${etiquette} ${spot.id} vig majeure`,
      ).toBe(false);
      expect(
        absenceVigilanceConfirmee(corps),
        `${etiquette} ${spot.id} absence non confirmée`,
      ).toBe(false);
      expect(
        absenceVigilanceNonConfirmee(corps) ||
          texteCorps(corps).toLowerCase().includes("hors"),
        `${etiquette} ${spot.id} info indisponible`,
      ).toBe(true);
      // Aucune valeur de b-est.
      const texte = texteCorps(corps);
      expect(texte.includes('"b-est"') || texte.includes("26")).toBe(false);
      expect(texte.includes(MAJ_ISO)).toBe(false);
    } else {
      expect(extraireZoneId(corps), `${etiquette} ${spot.id} zone`).toBe(
        spot.zoneId,
      );
      expect(
        extraireTemperature09h(corps),
        `${etiquette} ${spot.id} temp`,
      ).toBe(spot.temperatureC);
      expect(
        vigilanceMajeureAffichee(corps),
        `${etiquette} ${spot.id} vig`,
      ).toBe(spot.vigilanceMajeure);
      if (spot.absenceVigilanceConfirmee) {
        expect(
          absenceVigilanceConfirmee(corps),
          `${etiquette} ${spot.id} absence confirmée`,
        ).toBe(true);
        expect(vigilanceMajeureAffichee(corps)).toBe(false);
      }
      // Secteur de pluie non utilisé comme zone météo.
      if (spot.secteurPluieId && spot.secteurPluieId !== spot.zoneId) {
        expect(extraireZoneId(corps)).not.toBe(spot.secteurPluieId);
      }
    }
  }
}

describe("CASE-METEO-38 — zone du spot selon sa position précise", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_38_zone_du_spot_selon_sa_position", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(ALTITUDE_SPOT_M).toBe(0);

    const sourcePrev = creerSource(ID_SRC_PREV, "previsions");
    const sourceVig = creerSource(ID_SRC_VIG, "vigilances");
    preparerSources(sourcePrev, sourceVig);

    const fichier: FichierDecoupage = { contenu: decoupageZones(false) };
    ctx = await demarrerApplication({
      fichier,
      sourcePrev,
      sourceVig,
      reinitialiser: true,
    });
    await ctx.declencherCollecte();

    const client = await creerEtConnecter(ctx.adresse);
    await verifierSixSpots(client, "ordre normal");

    // Redémarrage avec zones en ordre inverse — mêmes rattachements.
    const accesBdd = ctx.accesBdd;
    await ctx.fermer();
    ctx = undefined;

    fichier.contenu = decoupageZones(true);
    preparerSources(sourcePrev, sourceVig);
    ctx = await demarrerApplication({
      fichier,
      sourcePrev,
      sourceVig,
      accesBddExistant: accesBdd,
      reinitialiser: false,
    });
    await ctx.declencherCollecte();

    const client2 = await creerEtConnecter(ctx.adresse);
    await verifierSixSpots(client2, "ordre inverse");
  });
});
