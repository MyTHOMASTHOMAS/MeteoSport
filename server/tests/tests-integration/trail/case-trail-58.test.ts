/**
 * CASE-TRAIL-58 — Vigilance majeure : trajet conseillé jamais favorable
 * (SPEC-TRAIL-07 AC-13, cas limite 9 ; R-19 ; équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` (état, prévisions, vigilances) + `db-test` ; TZ=UTC.
 *
 * Frontière : calcul verdict/alerte → CALC-25 ; sans sentier désactivé →
 * TRAIL-30 ; classement → TRAIL-59 ; affichage verdicts → TRAIL-60 ;
 * source indisponible → CALC-27.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Recherche SRV-SVC-027 ; trajet conseillé SRV-SVC-029 ;
 *   collecte SRV-SVC-021 ; lecture météo SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Provider vigilance ← SRV-LIB-021 (simulé)
 *   (`signature-server-libs.md`)
 * - `POST /api/trail/recherche` | `trajet-conseille` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 ;
 *   niveaux vigilance ← SHD-CST-005 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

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
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";

/** Horloge injectée : 15/01/2027 07h00 La Réunion — Données CASE. */
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T03:00:00.000Z";
const RECEPTION_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const MAJ_ISO = RECEPTION_ISO;
const DEPART_08H = `${JOUR}T08:00:00.000${FUSEAU}`;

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

/** Trois secteurs sans partie commune — Données CASE. */
const ID_ZONE_OUEST = "ouest";
const ID_ZONE_NORD = "nord";
const ID_ZONE_EST = "est";

const ID_A = uuidTest("trail58-j-a");
const ID_B = uuidTest("trail58-j-b");
const ID_RE_A = uuidTest("trail58-j-re-a");
const ID_RE_B = uuidTest("trail58-j-re-b");
const ID_PN_A = uuidTest("trail58-j-pn-a");
const ID_PN_B = uuidTest("trail58-j-pn-b");

const ID_S2 = uuidTest("trail58-sentier-s2");
const ID_S4 = uuidTest("trail58-sentier-s4");
const ID_S5 = uuidTest("trail58-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail58-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail58-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail58-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const LONGUEUR_S2_M = 5_000;
const LONGUEUR_S4_M = 6_000;
const LONGUEUR_S5_M = 6_000;
const DENIVELE_ACCEPTE = 500;

const VERDICT_FAVORABLE = "favorable";

/** Coordonnées : ouest (A–B), nord (RE), est (PN) — sans chevauchement. */
const LAT_OUEST = -21.2;
const LON_A = 55.25;
const LON_B = 55.3;
const LAT_NORD = -20.9;
const LON_RE_A = 55.45;
const LON_RE_B = 55.5;
const LAT_EST = -21.1;
const LON_PN_A = 55.7;
const LON_PN_B = 55.75;
const ALT_M = 100;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail58@exemple.re",
  motDePasse: "Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;
type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: TypeDonneeSource;
  mode: "repondre" | "panne" | "arretee";
  payloads: Map<string, { payload: unknown; maj: string; rec: string }>;
  payloadDefaut: unknown;
  majDefaut: string;
  recDefaut: string;
  repondreDefaut: (payload: unknown, maj: string, rec: string) => void;
  repondreSecteur: (
    secteurId: string,
    payload: unknown,
    maj: string,
    rec: string,
  ) => void;
};

type PayloadVigZone = {
  readonly zoneId: string;
  readonly nomZone: string;
  readonly vigilanceMajeure: boolean;
  readonly niveau: "vert" | "orange" | "rouge";
  readonly absenceConfirmee: boolean;
};

type SourceVigilances = SourceExterne & {
  id: string;
  typeDonnee: "vigilances";
  mode: "repondre";
  payloads: Map<string, PayloadVigZone>;
  dateMaj: string;
  dateReception: string;
  repondreZones: (
    parZone: readonly PayloadVigZone[],
    dateMaj: string,
    dateReception: string,
  ) => void;
  collecter: (secteur?: Record<string, unknown>) => Promise<unknown>;
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
  sourcePrevisions: SourceSimulee;
  sourceVigilances: SourceVigilances;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type SecteurVigilance = "aucun" | "nord" | "est" | "ouest";

type Situation = {
  readonly n: 1 | 2 | 3 | 4;
  readonly secteurVigilance: SecteurVigilance;
  readonly verdictFavorableAttendu: boolean;
  readonly alertePrioritaireConseille: boolean;
  readonly alertePrioritaireChoisi: boolean;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

const SITUATIONS: readonly Situation[] = Object.freeze([
  gelerProfond({
    n: 1 as const,
    secteurVigilance: "aucun" as const,
    verdictFavorableAttendu: true,
    alertePrioritaireConseille: false,
    alertePrioritaireChoisi: false,
  }),
  gelerProfond({
    n: 2 as const,
    secteurVigilance: "nord" as const,
    verdictFavorableAttendu: false,
    alertePrioritaireConseille: true,
    alertePrioritaireChoisi: false,
  }),
  gelerProfond({
    n: 3 as const,
    secteurVigilance: "est" as const,
    verdictFavorableAttendu: true,
    alertePrioritaireConseille: false,
    alertePrioritaireChoisi: false,
  }),
  gelerProfond({
    n: 4 as const,
    secteurVigilance: "ouest" as const,
    verdictFavorableAttendu: true,
    alertePrioritaireConseille: false,
    // Alerte prioritaire seulement sur le trajet choisi
    alertePrioritaireChoisi: true,
  }),
]);

function creerHorloge(isoInitial: string): HorlogeTest {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (v: string) => {
      courant = v;
    },
  };
}

function polygone(
  lonMin: number,
  lonMax: number,
  latMin: number,
  latMax: number,
) {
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

function decoupage() {
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_ZONE_OUEST,
        properties: Object.freeze({
          identifiant: ID_ZONE_OUEST,
          nom: "ouest",
          type: "secteur_altitude",
        }),
        geometry: polygone(55.2, 55.35, -21.25, -21.15),
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_NORD,
        properties: Object.freeze({
          identifiant: ID_ZONE_NORD,
          nom: "nord",
          type: "secteur_altitude",
        }),
        geometry: polygone(55.4, 55.55, -20.95, -20.85),
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_EST,
        properties: Object.freeze({
          identifiant: ID_ZONE_EST,
          nom: "est",
          type: "secteur_altitude",
        }),
        geometry: polygone(55.65, 55.8, -21.15, -21.05),
      },
    ],
  });
}

function creerLecteur(): LecteurDonneesDemarrage {
  const fichier = decoupage();
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-trail58-valide-pour-tests",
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
    lireFichierTexte: () => Promise.resolve(JSON.stringify(fichier)),
    lireFichierJson: () => Promise.resolve(structuredClone(fichier)),
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function creneau(heure: number): string {
  return `${JOUR}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function payloadPrevisions(zoneId: string): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: 0,
        precipitationMmH: 0,
        pluie: 0,
        temperatureC: 22,
        ventKmH: 10,
        zoneId,
      }),
    );
  }
  return gelerProfond({ zoneId, previsionsHoraires: heures });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: MAJ_ISO,
    recDefaut: RECEPTION_ISO,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      const sid = String(
        secteur.zoneId ??
          secteur.sentierId ??
          secteur.spotId ??
          secteur.id ??
          "",
      );
      const cible = sid ? source.payloads.get(sid) : undefined;
      if (cible) {
        return Promise.resolve(
          gelerProfond({
            donnees: cible.payload,
            dateMiseAJour: cible.maj,
            dateReception: cible.rec,
            natureDate: "producteur",
          }),
        );
      }
      return Promise.resolve(
        gelerProfond({
          donnees: source.payloadDefaut,
          dateMiseAJour: source.majDefaut,
          dateReception: source.recDefaut,
          natureDate: "producteur",
        }),
      );
    },
  };
  return source;
}

function creerSourceVigilances(): SourceVigilances {
  const source: SourceVigilances = {
    id: "src-vigilances-trail58",
    typeDonnee: "vigilances",
    mode: "repondre",
    payloads: new Map(),
    dateMaj: MAJ_ISO,
    dateReception: RECEPTION_ISO,
    repondreZones(parZone, dateMaj, dateReception) {
      source.mode = "repondre";
      source.payloads = new Map(parZone.map((p) => [p.zoneId, p]));
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    collecter(secteur?: Record<string, unknown>) {
      // Une collecte par zone : seule la vigilance de la zone demandée, au
      // format du connecteur (`{ vigilances: [...] }`, SRV-LIB-021).
      const zoneId = enTexte(secteur?.zoneId ?? secteur?.id ?? "");
      const payload = source.payloads.get(zoneId);
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: Object.freeze({
            vigilances: Object.freeze(payload ? [payload] : []),
          }),
        }),
      );
    },
  };
  return source;
}

function geoLine(
  points: ReadonlyArray<{ lon: number; lat: number; alt: number }>,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail58"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($3, $2, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $2, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($9, $8, $4), 4326)),
       ($10, ST_SetSRID(ST_MakePoint($11, $8, $4), 4326)),
       ($12, ST_SetSRID(ST_MakePoint($14, $13, $4), 4326)),
       ($15, ST_SetSRID(ST_MakePoint($16, $13, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LAT_OUEST,
      LON_A,
      ALT_M,
      ID_B,
      LON_B,
      ID_RE_A,
      LAT_NORD,
      LON_RE_A,
      ID_RE_B,
      LON_RE_B,
      ID_PN_A,
      LAT_EST,
      LON_PN_A,
      ID_PN_B,
      LON_PN_B,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S2', $4::timestamptz),
       ($2, 'sentier', 'S4', $4::timestamptz),
       ($3, 'sentier', 'S5', $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S2, ID_S4, ID_S5, MAJ_ISO],
  );

  // S2 panel ouest 5 km fermé ; S4 Roche nord 6 km ouvert ;
  // S5 Piton est fermé — Données CASE
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0),
       ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), $5, 0, 0),
       ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($9), 4326), $8, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S2,
      LONGUEUR_S2_M,
      geoLine([
        { lon: LON_A, lat: LAT_OUEST, alt: ALT_M },
        { lon: LON_B, lat: LAT_OUEST, alt: ALT_M },
      ]),
      ID_S4,
      LONGUEUR_S4_M,
      geoLine([
        { lon: LON_RE_A, lat: LAT_NORD, alt: ALT_M },
        { lon: LON_RE_B, lat: LAT_NORD, alt: ALT_M },
      ]),
      ID_S5,
      LONGUEUR_S5_M,
      geoLine([
        { lon: LON_PN_A, lat: LAT_EST, alt: ALT_M },
        { lon: LON_PN_B, lat: LAT_EST, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $7), ($2, $7),
       ($3, $8), ($4, $8),
       ($5, $9), ($6, $9)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_RE_A, ID_RE_B, ID_PN_A, ID_PN_B, ID_S2, ID_S4, ID_S5],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom) VALUES ($1,$2),($3,$4),($5,$6)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_PARCOURS_LPM,
      NOM_LPM,
      ID_PARCOURS_RE,
      NOM_ROCHE_ECRITE,
      ID_PARCOURS_PN,
      NOM_PN,
    ],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($3, 1, $4), ($5, 1, $6)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_PARCOURS_LPM, ID_S2, ID_PARCOURS_RE, ID_S4, ID_PARCOURS_PN, ID_S5],
  );

  const basePluieMs =
    Math.floor(Date.parse(HORLOGE_ISO) / 3_600_000) * 3_600_000;
  for (const zoneId of [ID_ZONE_OUEST, ID_ZONE_NORD, ID_ZONE_EST]) {
    for (let h = 1; h <= 48; h += 1) {
      const slot = new Date(basePluieMs - h * 3_600_000).toISOString();
      await accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, 'open-meteo-forecast', $3::timestamptz)
         ON CONFLICT (zone_id, creneau) DO NOTHING`,
        [zoneId, slot, MAJ_ISO],
      );
    }
  }
}

async function demarrerContexte(): Promise<Contexte> {
  expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBeTruthy();

  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail58", "etat_sentiers");
  const sourceVigilances = creerSourceVigilances();

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [sourcePrevisions, sourceEtat, sourceVigilances],
    ordreCollecte: [sourcePrevisions.id, sourceEtat.id, sourceVigilances.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": 24,
      "age_max.etat_sentiers": 24,
      "age_max.vigilances": 3,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
    }),
    catalogueSources: gelerProfond({
      [sourcePrevisions.id]: {
        sourceGratuite: true,
        typesDonnees: ["previsions"],
      },
      [sourceEtat.id]: {
        sourceGratuite: true,
        typesDonnees: ["etat_sentiers"],
      },
      [sourceVigilances.id]: {
        sourceGratuite: true,
        typesDonnees: ["vigilances"],
      },
    }),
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
  await new Promise<void>((r) => {
    serveur.listen(0, "127.0.0.1", () => r());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      throw new Error("collecte manquante (SRV-SVC-021)");
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    sourceEtat,
    sourcePrevisions,
    sourceVigilances,
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function connecter(adresse: string): Promise<ClientTest> {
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
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(c.status).toBe(200);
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
      corps = JSON.parse(texte);
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

function payloadVigilance(
  secteurMajeur: SecteurVigilance,
): readonly PayloadVigZone[] {
  const zones: Array<{ id: string; nom: string }> = [
    { id: ID_ZONE_OUEST, nom: "ouest" },
    { id: ID_ZONE_NORD, nom: "nord" },
    { id: ID_ZONE_EST, nom: "est" },
  ];
  return Object.freeze(
    zones.map((z) => {
      const majeure = secteurMajeur !== "aucun" && z.id === secteurMajeur;
      return gelerProfond<PayloadVigZone>({
        zoneId: z.id,
        nomZone: z.nom,
        vigilanceMajeure: majeure,
        niveau: majeure ? "orange" : "vert",
        absenceConfirmee: !majeure,
      });
    }),
  );
}

/**
 * Rétablit horloge, états, prévisions ; seul le secteur en vigilance change
 * (revue CASE).
 */
async function preparerSituation(
  ctx: Contexte,
  situation: Situation,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etats: Array<[string, string]> = [
    [ID_S2, ETAT_SENTIER_FERME],
    [ID_S4, ETAT_SENTIER_OUVERT],
    [ID_S5, ETAT_SENTIER_FERME],
  ];

  ctx.sourceEtat.payloads.clear();
  ctx.sourcePrevisions.payloads.clear();

  for (const [sid, etat] of etats) {
    ctx.sourceEtat.repondreSecteur(
      sid,
      gelerProfond({ sentierId: sid, etat }),
      MAJ_ISO,
      RECEPTION_ISO,
    );
  }

  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  for (const [sid, etat] of etats) {
    await ctx.accesBdd.query(
      `INSERT INTO etat_sentier_recu
         (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [sid, ctx.sourceEtat.id, etat, RECEPTION_ISO],
    );
  }

  for (const zoneId of [ID_ZONE_OUEST, ID_ZONE_NORD, ID_ZONE_EST]) {
    ctx.sourcePrevisions.repondreSecteur(
      zoneId,
      payloadPrevisions(zoneId),
      MAJ_ISO,
      RECEPTION_ISO,
    );
  }

  ctx.sourceVigilances.repondreZones(
    payloadVigilance(situation.secteurVigilance),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
  ctx.horloge.fixer(HORLOGE_ISO);
}

function criteresRecherche(): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

function texteAgrege(valeur: unknown): string {
  if (valeur == null) return "";
  if (typeof valeur === "string") return valeur;
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    return String(valeur);
  }
  if (Array.isArray(valeur)) return valeur.map(texteAgrege).join(" ");
  if (typeof valeur === "object") {
    return Object.values(valeur as Record<string, unknown>)
      .map(texteAgrege)
      .join(" ");
  }
  return "";
}

function normaliser(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function idsSentiersDuCorps(corps: unknown): string[] {
  const ids: string[] = [];
  const visites = new Set<unknown>();
  const visiter = (n: unknown, profondeur: number): void => {
    if (
      n == null ||
      typeof n !== "object" ||
      visites.has(n) ||
      profondeur > 12
    ) {
      return;
    }
    visites.add(n);
    if (Array.isArray(n)) {
      for (const e of n) visiter(e, profondeur + 1);
      return;
    }
    const o = n as Record<string, unknown>;
    const sid = o.sentierId ?? o.sentier ?? o.idSentier;
    if (
      typeof sid === "string" &&
      /^(S\d+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(sid)
    )
      ids.push(sid);
    for (const v of Object.values(o)) visiter(v, profondeur + 1);
  };
  visiter(corps, 0);
  return [...new Set(ids)];
}

function extraireTrajetChoisi(corps: unknown): Record<string, unknown> | null {
  if (corps == null || typeof corps !== "object") return null;
  const o = corps as Record<string, unknown>;
  const c =
    o.trajetChoisi ??
    o.itineraire ??
    (o.resultat as Record<string, unknown> | undefined)?.trajetChoisi ??
    (o.resultat as Record<string, unknown> | undefined)?.itineraire;
  if (c != null && typeof c === "object") {
    return c as Record<string, unknown>;
  }
  return null;
}

function extraireTrajetConseille(
  corps: unknown,
): Record<string, unknown> | null {
  if (corps == null || typeof corps !== "object") return null;
  const o = corps as Record<string, unknown>;
  const c =
    o.trajetConseille ??
    o.trajet_conseille ??
    (o.itineraire as Record<string, unknown> | undefined)?.trajetConseille ??
    (o.resultat as Record<string, unknown> | undefined)?.trajetConseille;
  if (c == null || typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

function estRocheEcrite(conseille: Record<string, unknown>): boolean {
  const ids = idsSentiersDuCorps(conseille);
  if (ids.includes(ID_S4)) return true;
  const texte = normaliser(texteAgrege(conseille));
  return (
    texte.includes("roche") ||
    texte.includes(ID_PARCOURS_RE) ||
    texte.includes(normaliser(NOM_ROCHE_ECRITE))
  );
}

function lireVerdict(trajet: Record<string, unknown>): string {
  const v =
    trajet.verdict ??
    trajet.niveau ??
    trajet.verdictNiveau ??
    (trajet.resultats as Record<string, unknown> | undefined)?.verdict ??
    (trajet.assessment as Record<string, unknown> | undefined)?.verdict;
  // Contrat : `resultats.verdict` est un objet `{ valeur, alertePrioritaire, … }`.
  if (v != null && typeof v === "object" && "valeur" in v) {
    return normaliser(enTexte(v.valeur));
  }
  return normaliser(enTexte(v ?? ""));
}

/** Verdict du contrat (`resultats.verdict`), ou `null` s'il est absent. */
function verdictContrat(
  trajet: Record<string, unknown>,
): Record<string, unknown> | null {
  const v = (trajet.resultats as Record<string, unknown> | undefined)?.verdict;
  return v != null && typeof v === "object"
    ? (v as Record<string, unknown>)
    : null;
}

function estFavorable(trajet: Record<string, unknown>): boolean {
  return lireVerdict(trajet) === VERDICT_FAVORABLE;
}

function aAlertePrioritaire(trajet: Record<string, unknown>): boolean {
  const verdict = verdictContrat(trajet);
  if (verdict && "alertePrioritaire" in verdict) {
    return verdict.alertePrioritaire != null;
  }
  if (
    trajet.alertePrioritaire === true ||
    trajet.alertePrioritaireVigilance === true
  ) {
    return true;
  }
  const alerte = trajet.alertePrioritaire;
  if (alerte != null && typeof alerte === "object") return true;
  if (typeof alerte === "string" && alerte.length > 0) return true;

  const texte = normaliser(
    texteAgrege(trajet.alertes) +
      " " +
      texteAgrege(trajet.alerte) +
      " " +
      texteAgrege(trajet.messages) +
      " " +
      texteAgrege(trajet),
  );
  return (
    texte.includes("alerte prioritaire") ||
    (texte.includes("vigilance") &&
      (texte.includes("majeur") ||
        texte.includes("orange") ||
        texte.includes("rouge") ||
        texte.includes("priorit")))
  );
}

/**
 * Recherche puis, si besoin, second appel trajet-conseillé
 * avec les mêmes critères (revue CASE).
 */
async function rechercherAvecConseille(client: ClientTest): Promise<{
  corps: unknown;
  choisi: Record<string, unknown>;
  conseille: Record<string, unknown>;
}> {
  const criteres = criteresRecherche();
  const r = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteres),
  });
  expect(r.statut, "recherche acceptée").toBe(200);

  const choisi = extraireTrajetChoisi(r.corps);
  expect(choisi, "trajet choisi présent").toBeTruthy();

  let conseille = extraireTrajetConseille(r.corps);
  let corpsFinal: unknown = r.corps;

  if (conseille == null) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteres,
        trajetChoisi: choisi,
      }),
    });
    expect(tc.statut, "trajet-conseille accepté").toBe(200);
    corpsFinal = tc.corps;
    conseille = extraireTrajetConseille(tc.corps);
    if (
      conseille == null &&
      tc.corps != null &&
      typeof tc.corps === "object" &&
      idsSentiersDuCorps(tc.corps).includes(ID_S4)
    ) {
      conseille = tc.corps as Record<string, unknown>;
    }
  }

  expect(conseille, "trajet conseillé présent").toBeTruthy();
  return { corps: corpsFinal, choisi: choisi!, conseille: conseille! };
}

describe("CASE-TRAIL-58 — vigilance sur le trajet conseillé", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_58_vigilance_sur_le_trajet_conseille", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);

    for (const situation of SITUATIONS) {
      await preparerSituation(contexte, situation);

      const { choisi, conseille } = await rechercherAvecConseille(client);

      // Roche Écrite conseillé dans les quatre situations
      expect(
        estRocheEcrite(conseille),
        `situation ${situation.n} : trajet conseillé = Roche Écrite`,
      ).toBe(true);
      expect(idsSentiersDuCorps(conseille)).toContain(ID_S4);
      expect(idsSentiersDuCorps(conseille)).not.toContain(ID_S2);
      expect(idsSentiersDuCorps(conseille)).not.toContain(ID_S5);

      // Verdict et alerte du trajet conseillé — séparément du choisi
      if (situation.verdictFavorableAttendu) {
        expect(
          estFavorable(conseille),
          `situation ${situation.n} : Roche Écrite favorable`,
        ).toBe(true);
      } else {
        expect(
          estFavorable(conseille),
          `situation ${situation.n} : Roche Écrite pas « favorable »`,
        ).toBe(false);
      }

      expect(
        aAlertePrioritaire(conseille),
        `situation ${situation.n} : alerte prioritaire sur conseillé = ${situation.alertePrioritaireConseille}`,
      ).toBe(situation.alertePrioritaireConseille);

      // Situation 4 : alerte prioritaire seulement sur le trajet choisi
      if (situation.n === 4) {
        expect(
          aAlertePrioritaire(choisi),
          "situation 4 : alerte prioritaire sur trajet choisi",
        ).toBe(true);
        expect(
          aAlertePrioritaire(conseille),
          "situation 4 : pas d'alerte prioritaire sur Roche Écrite",
        ).toBe(false);
        expect(estFavorable(conseille)).toBe(true);
      }

      // Situations 1, 3 : pas d'alerte prioritaire sur le choisi non plus
      // (sauf 4 déjà couvert) — vigilances hors secteur du choisi
      if (situation.n === 1 || situation.n === 3) {
        expect(
          aAlertePrioritaire(choisi),
          `situation ${situation.n} : pas d'alerte prioritaire sur choisi`,
        ).toBe(false);
      }
    }

    // Situation 1 prouve favorable sans vigilance (précondition des autres)
    expect(SITUATIONS[0]!.verdictFavorableAttendu).toBe(true);
    expect(SITUATIONS[0]!.secteurVigilance).toBe("aucun");
    // Situations 3 et 4 : autre secteur / secteur du choisi n'affectent pas RE
    expect(SITUATIONS[2]!.verdictFavorableAttendu).toBe(true);
    expect(SITUATIONS[3]!.verdictFavorableAttendu).toBe(true);
  });
});
