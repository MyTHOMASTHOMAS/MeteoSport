/**
 * CASE-METEO-28 — Les autres données restent disponibles
 * (SPEC-METEO-06 AC-4, cas limite 2 ; REQ-103, R-07 ; ADR-005, ADR-011).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : `creerApplication` + `Horloge` + `SourceSimulee` +
 * `db-test` (TZ=UTC) ; une nouvelle base et un seul problème par situation ;
 * collecte ordonnée (échec en premier) ; péremption par horloge (sit. 1).
 *
 * Frontière : âge exact → METEO-26 ; matrice pannes → METEO-27/46 ;
 * quotas → METEO-35 ; noms → METEO-30 ; verdict / pêche → CALC-27 /
 * PECHE-02 ; affichage → METEO-43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Collecte SRV-SVC-021 ; registre SRV-SVC-020 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 → SRV-DOM-016 (`signature-server-domain.md`)
 * - Routes trail / météo / spot ← SRV-CTL-004, 006, 007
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
const JOUR = "2027-01-15";
const INSTANT = `${JOUR}T09:30:00.000${FUSEAU}`;
const MAJ_OK = `${JOUR}T09:00:00.000${FUSEAU}`;
const REC_OK = `${JOUR}T09:05:00.000${FUSEAU}`;
const MAJ_Z1_PERIMEE = `${JOUR}T03:00:00.000${FUSEAU}`;
const REC_Z1_PERIMEE = `${JOUR}T03:05:00.000${FUSEAU}`;
const DEPART = `${JOUR}T10:00:00.000${FUSEAU}`;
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

const ID_Z1 = "Z1";
const ID_Z2 = "Z2";
const ID_S1 = uuidTest("meteo28-sentier-s1");
const ID_P1 = "00000000-0000-4000-8000-000000000001";
const ID_P2 = "00000000-0000-4000-8000-000000000002";
const ID_J_A = uuidTest("meteo28-j-z1");
const ID_J_B = uuidTest("meteo28-j-z2");
const LAT = -21.1;
const LON_Z1 = 55.3;
const LON_Z2 = 55.4;
const ALT_M = 200;

/** Valeurs distinctes par élément — Données CASE. */
const VALEURS = Object.freeze({
  prevZ1: Object.freeze({ temp13: 18, marqueur: "prev-Z1-09h" }),
  prevZ2: Object.freeze({ temp13: 22, marqueur: "prev-Z2-09h" }),
  prevZ1Perimee: Object.freeze({ temp13: 11, marqueur: "prev-Z1-03h" }),
  marP1: Object.freeze({ houleM: 0.8, marqueur: "mar-P1" }),
  marP2: Object.freeze({ houleM: 1.4, marqueur: "mar-P2" }),
  vig: Object.freeze({ niveau: "vert", marqueur: "vig-ok" }),
});

type Situation = 1 | 2 | 3 | 4 | 5;

/** Tableau Gherkin — données disponibles (oui/non). */
const DISPO: Readonly<
  Record<
    Situation,
    Readonly<{
      prevZ1: boolean;
      prevZ2: boolean;
      marP1: boolean;
      marP2: boolean;
      vigilances: boolean;
      etatS1: boolean;
    }>
  >
> = Object.freeze({
  1: Object.freeze({
    prevZ1: false,
    prevZ2: true,
    marP1: true,
    marP2: true,
    vigilances: true,
    etatS1: true,
  }),
  2: Object.freeze({
    prevZ1: true,
    prevZ2: true,
    marP1: false,
    marP2: false,
    vigilances: true,
    etatS1: true,
  }),
  3: Object.freeze({
    prevZ1: false,
    prevZ2: false,
    marP1: true,
    marP2: true,
    vigilances: true,
    etatS1: true,
  }),
  4: Object.freeze({
    prevZ1: true,
    prevZ2: true,
    marP1: true,
    marP2: true,
    vigilances: false,
    etatS1: true,
  }),
  5: Object.freeze({
    prevZ1: true,
    prevZ2: true,
    marP1: false,
    marP2: true,
    vigilances: true,
    etatS1: true,
  }),
});

const COMPTE = Object.freeze({
  identifiant: "utilisateur.meteo28@exemple.re",
  motDePasse: "Sentier-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceSimulee = Omit<SourceExterne, "collecter"> & {
  collecter(secteur: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  mode: "repondre" | "panne" | "arretee";
  /** Zones / spots à ignorer sans erreur (sit. 1 / 5). */
  secteursArretes: Set<string>;
  /** Spots en panne uniquement (sit. 5). */
  secteursEnPanne: Set<string>;
  payloads: Map<string, { payload: unknown; maj: string; rec: string }>;
  payloadDefaut: unknown;
  majDefaut: string;
  recDefaut: string;
  ordreAppels: string[];
  compteurAppels: number;
  repondreDefaut: (payload: unknown, maj: string, rec: string) => void;
  repondreSecteur: (
    secteurId: string,
    payload: unknown,
    maj: string,
    rec: string,
  ) => void;
  arreterSecteur: (secteurId: string) => void;
  panneSecteur: (secteurId: string) => void;
  etreEnPanne: () => void;
  arreterSansEchec: () => void;
  atteindreQuota: () => void;
};

type ContexteApp = {
  adresse: string;
  sources: {
    previsions: SourceSimulee;
    marines: SourceSimulee;
    vigilances: SourceSimulee;
    etat: SourceSimulee;
  };
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

function gelerProfond<T>(valeur: T): T {
  if (valeur === null || typeof valeur !== "object") return valeur;
  if (Object.isFrozen(valeur)) return valeur;
  for (const e of Object.values(valeur as Record<string, unknown>)) {
    gelerProfond(e);
  }
  return Object.freeze(valeur);
}

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let courant = isoInitial;
  return {
    maintenant: () => new Date(courant),
    fixer: (v: string) => {
      courant = v;
    },
  };
}

function polygone(lonMin: number, lonMax: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, LAT - 0.05],
        [lonMax, LAT - 0.05],
        [lonMax, LAT + 0.05],
        [lonMin, LAT + 0.05],
        [lonMin, LAT - 0.05],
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
        id: ID_Z1,
        properties: Object.freeze({
          identifiant: ID_Z1,
          nom: ID_Z1,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_Z1 - 0.04, 55.35),
      },
      {
        type: "Feature" as const,
        id: ID_Z2,
        properties: Object.freeze({
          identifiant: ID_Z2,
          nom: ID_Z2,
          type: "secteur_altitude",
        }),
        geometry: polygone(55.35, LON_Z2 + 0.04),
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
    SESSION_SECRET: "secret-meteo28-valide-pour-tests",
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

function debutCreneau(h: number): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function payloadPrev(
  zoneId: string,
  temp13: number,
  marqueur: string,
): unknown {
  const heures = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: debutCreneau(h),
        temperatureC: h === 13 ? temp13 : 20,
        pluieMm: 0,
        ventMoyenKmh: 10,
        rafalesKmh: 10,
        marqueur,
        zoneId,
      }),
    );
  }
  return gelerProfond({
    zoneId,
    marqueur,
    temperature13h: temp13,
    previsionsHoraires: heures,
  });
}

function payloadMarines(
  spotId: string,
  houleM: number,
  marqueur: string,
): unknown {
  return gelerProfond({ spotId, houleM, marqueur });
}

function payloadVig(zoneId: string): unknown {
  return gelerProfond({
    zoneId,
    niveau: VALEURS.vig.niveau,
    vigilanceMajeure: false,
    absenceConfirmee: true,
    marqueur: VALEURS.vig.marqueur,
  });
}

function payloadEtat(): unknown {
  return gelerProfond({
    sentierId: ID_S1,
    etat: ETAT_SENTIER_OUVERT,
    marqueur: "etat-S1",
  });
}

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    secteursArretes: new Set(),
    secteursEnPanne: new Set(),
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: MAJ_OK,
    recDefaut: REC_OK,
    ordreAppels: [],
    compteurAppels: 0,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    arreterSecteur(secteurId) {
      source.secteursArretes.add(secteurId);
    },
    panneSecteur(secteurId) {
      source.secteursEnPanne.add(secteurId);
    },
    etreEnPanne() {
      source.mode = "panne";
    },
    arreterSansEchec() {
      source.mode = "arretee";
    },
    atteindreQuota() {
      /* plafonds jamais atteints */
    },
    collecter(secteur: {
      zoneId?: string;
      spotId?: string;
      id?: string;
      sentierId?: string;
    }) {
      source.compteurAppels += 1;
      const sid = String(
        secteur.zoneId ??
          secteur.spotId ??
          secteur.sentierId ??
          secteur.id ??
          "",
      );
      source.ordreAppels.push(sid || source.id);

      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error(`panne ${source.id}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      if (source.mode === "arretee") {
        return Promise.resolve(Object.freeze({ ignore: true }));
      }
      if (sid && source.secteursEnPanne.has(sid)) {
        return Promise.reject(
          Object.assign(new Error(`panne secteur ${sid}`), {
            code: "SOURCE_INDISPONIBLE",
          }),
        );
      }
      if (sid && source.secteursArretes.has(sid)) {
        // Arrêt sans erreur — sit. 1 (revue CASE).
        return Promise.resolve(
          Object.freeze({ ignore: true, motif: "collecte_arretee" }),
        );
      }

      const spec = sid ? source.payloads.get(sid) : undefined;
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: spec?.maj ?? source.majDefaut,
          dateReception: spec?.rec ?? source.recDefaut,
          natureDate: "producteur",
          donnees: spec?.payload ?? source.payloadDefaut,
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_J_A, LON_Z1, LAT, ALT_M, ID_J_B, LON_Z2],
  );
  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $4::timestamptz),
       ($2, 'spot_peche', 'P1', $4::timestamptz),
       ($3, 'spot_peche', 'P2', $4::timestamptz)
     ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
    [ID_S1, ID_P1, ID_P2, MAJ_OK],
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
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      JSON.stringify({
        type: "LineString",
        coordinates: [
          [LON_Z1, LAT, ALT_M],
          [LON_Z2, LAT, ALT_M],
        ],
      }),
    ],
  );
  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES ($1, $3), ($2, $3)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_J_A, ID_J_B, ID_S1],
  );
  await accesBdd.query(
    `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
     VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $3, 0), 4326), NULL, NULL)
     ON CONFLICT (id) DO NOTHING`,
    [ID_P1, LON_Z1, LAT, ID_P2, LON_Z2],
  );
}

async function demarrer(situation: Situation): Promise<ContexteApp> {
  const horloge = creerHorlogePilotable(INSTANT);
  const previsions = creerSource("src-previsions", "previsions");
  const marines = creerSource("src-marines", "marines");
  const vigilances = creerSource("src-vigilances", "vigilances");
  const etat = creerSource("src-etat", "etat_sentiers");

  // Données nominales à jour (09h00 / 09h05) — puis surcharges par situation.
  previsions.repondreSecteur(
    ID_Z1,
    payloadPrev(ID_Z1, VALEURS.prevZ1.temp13, VALEURS.prevZ1.marqueur),
    MAJ_OK,
    REC_OK,
  );
  previsions.repondreSecteur(
    ID_Z2,
    payloadPrev(ID_Z2, VALEURS.prevZ2.temp13, VALEURS.prevZ2.marqueur),
    MAJ_OK,
    REC_OK,
  );
  marines.repondreSecteur(
    ID_P1,
    payloadMarines(ID_P1, VALEURS.marP1.houleM, VALEURS.marP1.marqueur),
    MAJ_OK,
    REC_OK,
  );
  marines.repondreSecteur(
    ID_P2,
    payloadMarines(ID_P2, VALEURS.marP2.houleM, VALEURS.marP2.marqueur),
    MAJ_OK,
    REC_OK,
  );
  vigilances.repondreSecteur(ID_Z1, payloadVig(ID_Z1), MAJ_OK, REC_OK);
  vigilances.repondreSecteur(ID_Z2, payloadVig(ID_Z2), MAJ_OK, REC_OK);
  etat.repondreDefaut(payloadEtat(), MAJ_OK, REC_OK);

  // Un seul problème par situation (revue CASE).
  if (situation === 1) {
    // Z1 périmée (MAJ 03h00) ; collecte Z1 arrêtée sans erreur.
    previsions.repondreSecteur(
      ID_Z1,
      payloadPrev(
        ID_Z1,
        VALEURS.prevZ1Perimee.temp13,
        VALEURS.prevZ1Perimee.marqueur,
      ),
      MAJ_Z1_PERIMEE,
      REC_Z1_PERIMEE,
    );
    previsions.arreterSecteur(ID_Z1);
  } else if (situation === 2) {
    marines.etreEnPanne();
    marines.payloads.clear();
  } else if (situation === 3) {
    previsions.etreEnPanne();
    previsions.payloads.clear();
  } else if (situation === 4) {
    vigilances.etreEnPanne();
    vigilances.payloads.clear();
  } else {
    // Sit. 5 : seules marines P1 jamais reçues après erreurs.
    marines.payloads.delete(ID_P1);
    marines.panneSecteur(ID_P1);
  }

  // Ordre : échec en premier (Données CASE).
  const ordreSources: SourceSimulee[] =
    situation === 1
      ? [previsions, marines, vigilances, etat]
      : situation === 2 || situation === 5
        ? [marines, previsions, vigilances, etat]
        : situation === 3
          ? [previsions, marines, vigilances, etat]
          : [vigilances, previsions, marines, etat];

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: ordreSources,
    ordreCollecte: ordreSources.map((s) => s.id),
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": AGE_MAX_H,
      "age_max.marines": AGE_MAX_H,
      "age_max.vigilances": AGE_MAX_H,
      "age_max.etat_sentiers": AGE_MAX_H,
    }),
    catalogueSources: gelerProfond({
      [previsions.id]: { sourceGratuite: true, typesDonnees: ["previsions"] },
      [marines.id]: { sourceGratuite: true, typesDonnees: ["marines"] },
      [vigilances.id]: { sourceGratuite: true, typesDonnees: ["vigilances"] },
      [etat.id]: { sourceGratuite: true, typesDonnees: ["etat_sentiers"] },
    }),
  }) as unknown as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  const basePluieMs = Math.floor(Date.parse(INSTANT) / 3_600_000) * 3_600_000;
  const zonesPluie: Array<{ id: string; maj: string }> = [];
  if (situation !== 3) {
    zonesPluie.push({ id: ID_Z2, maj: MAJ_OK });
    if (situation !== 1) {
      zonesPluie.push({ id: ID_Z1, maj: MAJ_OK });
    }
  }
  for (const zp of zonesPluie) {
    for (let h = 1; h <= 48; h += 1) {
      const slot = new Date(basePluieMs - h * 3_600_000).toISOString();
      await dependances.accesBdd.query(
        `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
         VALUES ($1, $2::timestamptz, 0, 'src-previsions', $3::timestamptz)
         ON CONFLICT (zone_id, creneau) DO NOTHING`,
        [zp.id, slot, zp.maj],
      );
    }
  }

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
    sources: { previsions, marines, vigilances, etat },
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

async function consulterTout(client: ClientTest) {
  const itineraire = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      departId: ID_J_A,
      arriveeId: ID_J_B,
      heureDepart: DEPART,
      typeSortie: "aller_simple",
      // Dénivelé large : la contrainte de dénivelé est hors du cas.
      deniveleAccepte: 5000,
    }),
  });
  const prevZ1 = await lireJson(client, `/api/meteo/zones/${ID_Z1}/previsions`);
  const prevZ2 = await lireJson(client, `/api/meteo/zones/${ID_Z2}/previsions`);
  const p1 = await lireJson(client, `/api/spots/${ID_P1}`);
  const p2 = await lireJson(client, `/api/spots/${ID_P2}`);
  const sentier = await lireJson(client, `/api/sentiers/${ID_S1}`);

  for (const r of [itineraire, prevZ1, prevZ2, p1, p2, sentier]) {
    expect(r.statut, "consultation réussit").toBeLessThan(500);
    expect(r.statut).not.toBe(401);
    expect(r.statut).toBeGreaterThanOrEqual(200);
  }

  return {
    itineraire: itineraire.corps,
    prevZ1: prevZ1.corps,
    prevZ2: prevZ2.corps,
    p1: p1.corps,
    p2: p2.corps,
    sentier: sentier.corps,
  };
}

function chaine(v: unknown): string {
  return typeof v === "string" ? v : "";
}

function chercherNoeuds(
  racine: unknown,
  predicat: (o: Record<string, unknown>) => boolean,
): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  const parcours = (n: unknown): void => {
    if (n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    if (predicat(o)) out.push(o);
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(racine);
  return out;
}

function contientMarqueur(corps: unknown, marqueur: string): boolean {
  return JSON.stringify(corps).includes(marqueur);
}

function dateContient(corps: unknown, fragment: string): boolean {
  return JSON.stringify(corps).includes(fragment);
}

function signalIndispoPour(corps: unknown, element: string): boolean {
  const noeuds = chercherNoeuds(corps, (o) => {
    const texte = JSON.stringify(o).toLowerCase();
    const concerne =
      texte.includes(element.toLowerCase()) ||
      chaine(o.zoneId) === element ||
      chaine(o.spotId) === element ||
      chaine(o.sentierId) === element ||
      chaine(o.element) === element ||
      chaine(o.nom) === element;
    if (!concerne) return false;
    return (
      texte.includes("indisponible") ||
      texte.includes("perime") ||
      texte.includes("périmé") ||
      o.disponible === false ||
      o.indisponible === true
    );
  });
  if (noeuds.length > 0) return true;
  // Message global contenant l'élément
  const t = JSON.stringify(corps).toLowerCase();
  return (
    t.includes(element.toLowerCase()) &&
    (t.includes("indisponible") || t.includes("perime"))
  );
}

function temperatureZone(corps: unknown, zoneId: string): number | null {
  let trouve: number | null = null;
  const parcours = (n: unknown, zoneCourante: string | null): void => {
    if (trouve !== null || n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e, zoneCourante);
      return;
    }
    const o = n as Record<string, unknown>;
    const z =
      chaine(o.zoneId) ||
      chaine(o.zone) ||
      chaine((o.zoneMeteo as { id?: unknown } | undefined)?.id) ||
      zoneCourante;
    const debut = chaine(o.debutIso ?? o.heure);
    if (
      z === zoneId &&
      (debut.includes("13:00") ||
        debut.includes("T13:") ||
        o.temperature13h !== undefined)
    ) {
      const t = o.temperatureC ?? o.temperature ?? o.temperature13h;
      if (typeof t === "number") trouve = t;
    }
    for (const e of Object.values(o)) parcours(e, z);
  };
  parcours(corps, null);
  return trouve;
}

function houleSpot(corps: unknown, spotId: string): number | null {
  const noeuds = chercherNoeuds(corps, (o) => {
    const sid = chaine(o.spotId) || chaine(o.id);
    return (
      (sid === spotId || sid === "") &&
      (typeof o.houleM === "number" || typeof o.houle === "number")
    );
  });
  // Préférer ceux qui nomment le spot
  const cible =
    noeuds.find(
      (o) => chaine(o.spotId) === spotId || chaine(o.id) === spotId,
    ) ?? noeuds[0];
  if (!cible) return null;
  const h = cible.houleM ?? cible.houle;
  return typeof h === "number" ? h : null;
}

function vigilancePresente(corps: unknown): boolean {
  return (
    chercherNoeuds(corps, (o) => {
      return (
        o.absenceConfirmee === true ||
        o.vigilanceMajeure === false ||
        chaine(o.niveau) === "vert" ||
        contientMarqueur(o, VALEURS.vig.marqueur)
      );
    }).length > 0
  );
}

function etatS1Present(corps: unknown): boolean {
  return (
    chercherNoeuds(corps, (o) => {
      const etat = chaine(o.etat ?? o.libelle ?? o.etatSentier);
      return etat === ETAT_SENTIER_OUVERT || etat.toLowerCase() === "ouvert";
    }).length > 0
  );
}

/** Tronçons de l'itinéraire portant une météo de zone. */
function zonesMeteoTroncons(itineraire: unknown): string[] {
  const zones = new Set<string>();
  chercherNoeuds(itineraire, (o) => {
    const estTroncon =
      o.troncon !== undefined ||
      o.passage !== undefined ||
      o.meteoPassage !== undefined ||
      o.previsionPassage !== undefined ||
      (o.zoneId !== undefined &&
        (o.temperatureC !== undefined || o.meteo !== undefined));
    // Une simple référence de zone (identifiant et nom, sans météo) n'est pas
    // un tronçon avec une météo.
    if (!estTroncon) return false;
    const z = chaine(o.zoneId) || chaine(o.zone);
    if (z === ID_Z1 || z === ID_Z2) {
      const aMeteo =
        o.temperatureC !== undefined ||
        o.meteo !== undefined ||
        o.meteoPassage !== undefined ||
        o.previsionPassage !== undefined ||
        o.disponible !== false;
      if (aMeteo && !signalIndispoPour(o, z)) zones.add(z);
    }
    return false;
  });
  // Repli : marqueurs de prévisions présents dans l'itinéraire
  if (zones.size === 0) {
    if (contientMarqueur(itineraire, VALEURS.prevZ1.marqueur)) {
      zones.add(ID_Z1);
    }
    if (contientMarqueur(itineraire, VALEURS.prevZ2.marqueur)) {
      zones.add(ID_Z2);
    }
    if (contientMarqueur(itineraire, VALEURS.prevZ1Perimee.marqueur)) {
      // Périmée : ne compte pas comme météo utilisable
    }
  }
  return [...zones].sort();
}

function messageIndispoSurDonneeDisponible(
  corps: unknown,
  elementDisponible: string,
  elementsIndispo: string[],
): boolean {
  // Un message d'indispo qui nomme uniquement un élément disponible = erreur
  const noeuds = chercherNoeuds(corps, (o) => {
    const t = JSON.stringify(o).toLowerCase();
    const estIndispo =
      t.includes("indisponible") ||
      t.includes("perime") ||
      o.disponible === false;
    if (!estIndispo) return false;
    const nommeDispo = t.includes(elementDisponible.toLowerCase());
    const nommeIndispo = elementsIndispo.some((e) =>
      t.includes(e.toLowerCase()),
    );
    return nommeDispo && !nommeIndispo;
  });
  return noeuds.length > 0;
}

describe("CASE-METEO-28 — autres données toujours disponibles", () => {
  let ctx: ContexteApp | undefined;

  afterEach(async () => {
    if (ctx) {
      await ctx.fermer();
      ctx = undefined;
    }
  });

  it("test_CASE_METEO_28_autres_donnees_toujours_disponibles", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);

    const situations: Situation[] = [1, 2, 3, 4, 5];

    for (const n of situations) {
      ctx = await demarrer(n);
      await ctx.declencherCollecte();

      // Un échec n'empêche pas la collecte des autres (Gherkin Collecte).
      if (n === 1) {
        // Z1 arrêtée ; Z2 / marines / vig / état ont été essayés après.
        expect(ctx.sources.previsions.ordreAppels[0], "Z1 en premier").toBe(
          ID_Z1,
        );
        expect(
          ctx.sources.previsions.ordreAppels.includes(ID_Z2),
          "collecte Z2 après arrêt Z1",
        ).toBe(true);
        expect(ctx.sources.marines.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.vigilances.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.etat.compteurAppels).toBeGreaterThan(0);
      }
      if (n === 2) {
        expect(ctx.sources.previsions.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.vigilances.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.etat.compteurAppels).toBeGreaterThan(0);
      }
      if (n === 3) {
        expect(ctx.sources.marines.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.vigilances.compteurAppels).toBeGreaterThan(0);
      }
      if (n === 4) {
        expect(ctx.sources.previsions.compteurAppels).toBeGreaterThan(0);
        expect(ctx.sources.marines.compteurAppels).toBeGreaterThan(0);
      }
      if (n === 5) {
        // P1 en panne n'empêche pas P2
        expect(ctx.sources.marines.ordreAppels[0]).toBe(ID_P1);
        expect(ctx.sources.marines.ordreAppels.includes(ID_P2)).toBe(true);
        expect(ctx.sources.previsions.compteurAppels).toBeGreaterThan(0);
      }

      const client = await connecter(ctx.adresse);
      const r = await consulterTout(client);
      const attendu = DISPO[n];
      const fusion = [r.itineraire, r.prevZ1, r.prevZ2, r.p1, r.p2, r.sentier];

      // ── Prévisions Z1 ────────────────────────────────────────────
      if (attendu.prevZ1) {
        expect(
          temperatureZone(r.prevZ1, ID_Z1) ??
            temperatureZone(r.itineraire, ID_Z1),
          `sit.${n} prev Z1 valeur`,
        ).toBe(VALEURS.prevZ1.temp13);
        expect(
          dateContient(r.prevZ1, "09:00") ||
            dateContient(r.itineraire, "09:00"),
          `sit.${n} prev Z1 date`,
        ).toBe(true);
      } else {
        expect(
          temperatureZone(r.prevZ1, ID_Z1),
          `sit.${n} prev Z1 sans valeur`,
        ).toBeNull();
        expect(
          signalIndispoPour(r.prevZ1, ID_Z1) ||
            signalIndispoPour(r.itineraire, ID_Z1),
          `sit.${n} prev Z1 signalée`,
        ).toBe(true);
        // Pas la valeur de Z2 à la place
        expect(contientMarqueur(r.prevZ1, VALEURS.prevZ2.marqueur)).toBe(false);
      }

      // ── Prévisions Z2 ────────────────────────────────────────────
      if (attendu.prevZ2) {
        expect(
          temperatureZone(r.prevZ2, ID_Z2) ??
            temperatureZone(r.itineraire, ID_Z2),
          `sit.${n} prev Z2 valeur`,
        ).toBe(VALEURS.prevZ2.temp13);
        expect(
          dateContient(r.prevZ2, "09:00") ||
            dateContient(r.itineraire, "09:00"),
        ).toBe(true);
      } else {
        expect(temperatureZone(r.prevZ2, ID_Z2)).toBeNull();
        expect(
          signalIndispoPour(r.prevZ2, ID_Z2) ||
            signalIndispoPour(r.itineraire, ID_Z2),
        ).toBe(true);
      }

      // ── Itinéraire : météo par tronçon (sit. 1 = seulement Z2) ───
      if (n === 1) {
        const zones = zonesMeteoTroncons(r.itineraire);
        expect(zones.includes(ID_Z2), "tronçons Z2 avec météo").toBe(true);
        expect(zones.includes(ID_Z1), "pas de météo Z1 sur tronçons").toBe(
          false,
        );
      }

      // ── Marines P1 / P2 ──────────────────────────────────────────
      if (attendu.marP1) {
        expect(houleSpot(r.p1, ID_P1) ?? houleSpot(fusion, ID_P1)).toBe(
          VALEURS.marP1.houleM,
        );
      } else {
        expect(houleSpot(r.p1, ID_P1)).toBeNull();
        expect(signalIndispoPour(r.p1, ID_P1)).toBe(true);
        // P2 ne remplace pas P1
        expect(contientMarqueur(r.p1, VALEURS.marP2.marqueur)).toBe(false);
      }

      if (attendu.marP2) {
        expect(houleSpot(r.p2, ID_P2) ?? houleSpot(fusion, ID_P2)).toBe(
          VALEURS.marP2.houleM,
        );
      } else {
        expect(houleSpot(r.p2, ID_P2)).toBeNull();
        expect(signalIndispoPour(r.p2, ID_P2)).toBe(true);
      }

      // ── Vigilances ───────────────────────────────────────────────
      if (attendu.vigilances) {
        expect(
          vigilancePresente(r.prevZ1) ||
            vigilancePresente(r.prevZ2) ||
            vigilancePresente(r.itineraire) ||
            vigilancePresente(r.p1),
          `sit.${n} vigilances présentes`,
        ).toBe(true);
      } else {
        expect(vigilancePresente(fusion)).toBe(false);
        expect(
          signalIndispoPour(r.prevZ1, ID_Z1) ||
            signalIndispoPour(r.prevZ2, ID_Z2) ||
            JSON.stringify(fusion).toLowerCase().includes("vigilance"),
        ).toBe(true);
      }

      // ── État S1 ──────────────────────────────────────────────────
      if (attendu.etatS1) {
        expect(
          etatS1Present(r.itineraire) || etatS1Present(r.sentier),
          `sit.${n} état S1 ouvert`,
        ).toBe(true);
      }

      // Aucun message d'indispo sur une donnée disponible
      const elementsIndispo: string[] = [];
      if (!attendu.prevZ1) elementsIndispo.push(ID_Z1);
      if (!attendu.prevZ2) elementsIndispo.push(ID_Z2);
      if (!attendu.marP1) elementsIndispo.push(ID_P1);
      if (!attendu.marP2) elementsIndispo.push(ID_P2);
      if (!attendu.vigilances) elementsIndispo.push("vigilance");

      if (attendu.prevZ2) {
        expect(
          messageIndispoSurDonneeDisponible(fusion, ID_Z2, elementsIndispo),
          `sit.${n} pas d'indispo sur Z2 disponible :: ${JSON.stringify(r.itineraire)}`,
        ).toBe(false);
      }
      if (attendu.marP2) {
        expect(
          messageIndispoSurDonneeDisponible(fusion, ID_P2, elementsIndispo),
          `sit.${n} pas d'indispo sur P2 disponible`,
        ).toBe(false);
      }

      // Comptage groupes disponibles (Résultat attendu)
      const nbOui = Object.values(attendu).filter(Boolean).length;
      expect(nbOui).toBe(n === 1 ? 5 : n === 2 || n === 3 ? 4 : 5);

      await ctx.fermer();
      ctx = undefined;
    }
  });
});
