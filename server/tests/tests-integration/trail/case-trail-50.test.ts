/**
 * CASE-TRAIL-50 — Alertes jointes aux sentiers du parcours proche
 * (SPEC-TRAIL-03 AC-7, cas limite 4 ; REQ-004, REQ-026, R-02, R-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` +
 * `SourceSimulee` + `db-test` + alertes admin ; TZ = UTC.
 *
 * Frontière : choix parcours proche → TRAIL-11/12 ; trajet conseillé →
 * TRAIL-64 ; alertes trajet normal → TRAIL-08/34 ; règles → TRAIL-20 ;
 * cumul pluie → METEO-20 ; affichage → TRAIL-75.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; évaluation ← SRV-SVC-025 ;
 *   alertes ← SRV-SVC-019 ; collecte ← SRV-SVC-021
 *   (`signature-server-services.md`)
 * - État ← SRV-DOM-046 ; contraintes ← SRV-DOM-043 via `trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004 ;
 *   `POST /api/admin/alertes` ← SRV-CTL-011
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*` ← SHD-CST-004 ; `ROLE_ADMINISTRATEUR` ← SHD-CST-003
 *   (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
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

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const JOUR_VEILLE = "2027-01-14";

/** Horloge injectée : 15/01/2027 07h00 La Réunion — Données CASE. */
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
const RECEPTION_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const MAJ_ISO = RECEPTION_ISO;
const DEPART_08H = `${JOUR}T08:00:00.000${FUSEAU}`;

const EXPIRE_TRAVAUX = `2027-01-16T18:00:00.000${FUSEAU}`;
const EXPIRE_EBOULEMENT = `${JOUR_VEILLE}T18:00:00.000${FUSEAU}`;
const DEBUT_EBOULEMENT = `${JOUR_VEILLE}T08:00:00.000${FUSEAU}`;
const EXPIRE_CHUTE = EXPIRE_TRAVAUX;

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
const ID_A = uuidTest("trail50-j-a");
const ID_B = uuidTest("trail50-j-b");
const ID_M = uuidTest("trail50-j-m");
const ID_N = uuidTest("trail50-j-n");
const ID_S1 = uuidTest("trail50-sentier-s1");
const ID_S2 = uuidTest("trail50-sentier-s2");
const ID_S3 = uuidTest("trail50-sentier-s3");
const ID_PARCOURS_PILOTE = uuidTest("trail50-parcours-pilote");
const ID_REGLE = uuidTest("trail50-regle-pluies-recentes-s2");
const NOM_REGLE = "pluies récentes";

const ALERTE_TRAVAUX = "travaux";
const ALERTE_EBOULEMENT = "éboulement";
const ALERTE_CHUTE = "chute de pierres";

const LAT = -21.1;
const LON_A = 55.3;
const LON_M = 55.35;
const LON_B = 55.4;
const LON_N = 55.38;
const ALT_M = 100;

const LONGUEUR_S1_M = 10_000;
const LONGUEUR_S2_M = 5_000;
const LONGUEUR_S3_M = 5_000;
const DENIVELE_S1 = 1_800;
const DENIVELE_S2 = 400;
const DENIVELE_S3 = 500;
const DENIVELE_ACCEPTE = 1_000;
const SEUIL_CUMUL_24H_MM = 50;

const COMPTE_USER = Object.freeze({
  identifiant: "utilisateur.trail50@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail50@exemple.re",
  motDePasse: "Admin-Trail-2027",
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

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
  sourcePrevisions: SourceSimulee;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

/** Situations S2 — Gherkin (état reçu + pluie 24 h). */
const SITUATIONS = Object.freeze([
  Object.freeze({
    n: 1,
    etatRecuS2: "ouvert" as const,
    pluieMmH: 1,
    etatAttenduS2: "ouvert" as const,
    alerteS2: "aucune" as const,
  }),
  Object.freeze({
    n: 2,
    etatRecuS2: "ferme" as const,
    pluieMmH: 1,
    etatAttenduS2: "ferme" as const,
    alerteS2: "sentier_ferme" as const,
  }),
  Object.freeze({
    n: 3,
    etatRecuS2: "ouvert" as const,
    pluieMmH: 3,
    etatAttenduS2: "desactive" as const,
    alerteS2: "regle_pluies_recentes" as const,
  }),
]);

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

function creerHorloge(isoInitial: string): HorlogeTest {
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
        geometry: polygone(LON_A - 0.02, LON_M),
      },
      {
        type: "Feature" as const,
        id: ID_Z2,
        properties: Object.freeze({
          identifiant: ID_Z2,
          nom: ID_Z2,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_M, LON_B + 0.02),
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
    SESSION_SECRET: "secret-trail50-valide-pour-tests",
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

function creneau(jour: string, heure: number): string {
  return `${jour}T${String(heure).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function payloadPrevisions(zoneId: string): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: creneau(JOUR, h),
        pluieMmH: 0,
        precipitationMmH: 0,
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
     VALUES
       ('open-meteo-forecast', 'Open-Meteo', 'Prévisions et pluies horaires', 'horaire', 'configurable', 'licence test', 'source simulée test'),
       ('src-etat-trail50', 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LON_A, LAT, ALT_M, ID_M, LON_M, ID_B, LON_B, ID_N, LON_N],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $4::timestamptz),
       ($2, 'sentier', 'S2', $4::timestamptz),
       ($3, 'sentier', 'S3', $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S3, MAJ_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $2, $3, 0),
       ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), $6, $7, 0),
       ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($12), 4326), $10, $11, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_S1_M,
      DENIVELE_S1,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S2,
      LONGUEUR_S2_M,
      DENIVELE_S2,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_M, lat: LAT, alt: ALT_M },
      ]),
      ID_S3,
      LONGUEUR_S3_M,
      DENIVELE_S3,
      geoLine([
        { lon: LON_M, lat: LAT, alt: ALT_M },
        { lon: LON_N, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $5), ($3, $5),
       ($1, $6), ($2, $6),
       ($2, $7), ($4, $7)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_M, ID_B, ID_N, ID_S1, ID_S2, ID_S3],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Parcours pilote TRAIL-50')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_PARCOURS_PILOTE, ID_S2],
  );

  // Règle « pluies récentes » S2 : cumul 24 h > 50 mm, validée
  await accesBdd.query(
    `INSERT INTO critere_securite (
       id, sentier_id, sensibilite, condition, zone_id, valide_recette
     ) VALUES (
       $1, $2, 'pluie', $3::jsonb, $4, TRUE
     ) ON CONFLICT (id) DO NOTHING`,
    [
      ID_REGLE,
      ID_S2,
      JSON.stringify({
        nom: NOM_REGLE,
        donnee: "cumul24h",
        operateur: ">",
        seuil: SEUIL_CUMUL_24H_MM,
        unite: "mm",
        periodeHeures: 24,
        desactiveSiDeclenche: true,
      }),
      ID_Z2,
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail50", "etat_sentiers");

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [sourcePrevisions, sourceEtat],
    ordreCollecte: [sourcePrevisions.id, sourceEtat.id],
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.previsions": 24,
      "age_max.etat_sentiers": 24,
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
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function connecter(
  adresse: string,
  compte: { identifiant: string; motDePasse: string },
): Promise<ClientTest> {
  const client = creerClientTest(adresse);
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
  const c = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: compte.identifiant,
      motDePasse: compte.motDePasse,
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

function criteresRecherche(): Record<string, unknown> {
  return {
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  };
}

/** 24 h de pluie sans trou — Données CASE (veille 07h → jour 06h). */
async function insererPluies24h(
  accesBdd: AccesBdd,
  pluieMmH: number,
): Promise<void> {
  await accesBdd.query(`DELETE FROM historique_pluie WHERE zone_id = $1`, [
    ID_Z2,
  ]);
  // 14/01 07h → 23h (17 h) + 15/01 00h → 06h (7 h) = 24 h
  for (let h = 7; h < 24; h += 1) {
    await accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, $3, 'open-meteo-forecast', $4::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE SET
         hauteur = EXCLUDED.hauteur,
         source = EXCLUDED.source,
         maj_le = EXCLUDED.maj_le`,
      [ID_Z2, creneau(JOUR_VEILLE, h), pluieMmH, MAJ_ISO],
    );
  }
  for (let h = 0; h <= 6; h += 1) {
    await accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, $3, 'open-meteo-forecast', $4::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE SET
         hauteur = EXCLUDED.hauteur,
         source = EXCLUDED.source,
         maj_le = EXCLUDED.maj_le`,
      [ID_Z2, creneau(JOUR, h), pluieMmH, MAJ_ISO],
    );
  }
}

async function creerAlertesAdmin(
  adresse: string,
  accesBdd: AccesBdd,
): Promise<void> {
  const clientAdmin = await connecter(adresse, COMPTE_ADMIN);
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [ROLE_ADMINISTRATEUR, COMPTE_ADMIN.identifiant],
  );

  const alertes = [
    { sid: ID_S3, msg: ALERTE_TRAVAUX, expire: EXPIRE_TRAVAUX },
    // Alerte terminée la veille : début explicite, sinon il vaut « maintenant ».
    {
      sid: ID_S3,
      msg: ALERTE_EBOULEMENT,
      expire: EXPIRE_EBOULEMENT,
      debut: DEBUT_EBOULEMENT,
    },
    { sid: ID_S1, msg: ALERTE_CHUTE, expire: EXPIRE_CHUTE },
  ] as const;

  for (const a of alertes) {
    const r = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        activiteIds: [a.sid],
        expireLe: a.expire,
        ...("debut" in a ? { debut: a.debut } : {}),
        contenu: a.msg,
      }),
    });
    expect(r.status, `création alerte ${a.msg}`).toBeLessThan(400);
  }
}

async function appliquerSituation(
  ctx: Contexte,
  etatRecuS2: "ouvert" | "ferme",
  pluieMmH: number,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etatCode =
    etatRecuS2 === "ouvert" ? ETAT_SENTIER_OUVERT : ETAT_SENTIER_FERME;

  // État reçu (pas l'état calculé) — S1/S3 ouverts ; S2 selon situation
  for (const sid of [ID_S1, ID_S3]) {
    ctx.sourceEtat.repondreSecteur(
      sid,
      gelerProfond({ sentierId: sid, etat: ETAT_SENTIER_OUVERT }),
      MAJ_ISO,
      RECEPTION_ISO,
    );
  }
  ctx.sourceEtat.repondreSecteur(
    ID_S2,
    gelerProfond({ sentierId: ID_S2, etat: etatCode }),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  await ctx.accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, $7, $2, $3::timestamptz),
       ($4, $7, $5, $3::timestamptz),
       ($6, $7, $2, $3::timestamptz)`,
    [
      ID_S1,
      ETAT_SENTIER_OUVERT,
      RECEPTION_ISO,
      ID_S2,
      etatCode,
      ID_S3,
      ctx.sourceEtat.id,
    ],
  );

  await insererPluies24h(ctx.accesBdd, pluieMmH);

  ctx.sourcePrevisions.repondreSecteur(
    ID_Z1,
    payloadPrevisions(ID_Z1),
    MAJ_ISO,
    RECEPTION_ISO,
  );
  ctx.sourcePrevisions.repondreSecteur(
    ID_Z2,
    payloadPrevisions(ID_Z2),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
}

function extraireParcoursProche(corps: unknown): Record<string, unknown> {
  expect(corps, "corps réponse").toBeTruthy();
  const o = corps as Record<string, unknown>;
  const candidats = [
    o.parcoursProche,
    o.parcours_proche,
    o.proche,
    (o.itineraire as Record<string, unknown> | undefined)?.parcoursProche,
    (o.resultat as Record<string, unknown> | undefined)?.parcoursProche,
  ];
  for (const c of candidats) {
    if (c !== null && typeof c === "object" && !Array.isArray(c)) {
      return c as Record<string, unknown>;
    }
  }
  const liste = o.parcoursProches ?? o.propositions;
  if (Array.isArray(liste) && liste[0] && typeof liste[0] === "object") {
    return liste[0] as Record<string, unknown>;
  }
  throw new Error("parcours proche absent");
}

function trajetChoisiPresent(corps: unknown): boolean {
  const o = corps as Record<string, unknown>;
  const t =
    o.trajetChoisi ??
    o.trajet_choisi ??
    (o.itineraire as Record<string, unknown> | undefined)?.trajetChoisi;
  if (t == null) return false;
  if (typeof t !== "object") return false;
  const ids = idsSentiersTrajet(t as Record<string, unknown>);
  return ids.includes(ID_S1) || ids.includes(ID_B);
}

function idsSentiersTrajet(trajet: Record<string, unknown>): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    trajet.sentiers ??
    []) as Record<string, unknown>[];
  expect(Array.isArray(passages), "passages").toBe(true);
  return passages.map((p) =>
    enTexte(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? ""),
  );
}

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): Record<string, unknown> | null {
  for (const liste of [
    trajet.sentiers,
    trajet.passages,
    trajet.troncons,
    trajet.etatsSentiers,
    trajet.etats,
  ]) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sentierId) return o;
    }
  }
  return null;
}

function normaliserEtat(brut: unknown): string {
  // Contrat : sentiers[].etat est un objet { etat, miseAJour, ... }.
  if (brut !== null && typeof brut === "object" && "etat" in brut) {
    return normaliserEtat(brut.etat);
  }
  const t = enTexte(brut ?? "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || t === String(ETAT_SENTIER_OUVERT).toLowerCase()) {
    return "ouvert";
  }
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  if (brut === ETAT_SENTIER_OUVERT) return "ouvert";
  return t;
}

function alertesDuSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
  corpsComplet: unknown,
): unknown[] {
  const info = infoSentier(trajet, sentierId);
  const locales: unknown[] = [];
  if (info) {
    for (const cle of ["alerte", "alertes", "alertesSentier", "messages"]) {
      const v = info[cle];
      if (Array.isArray(v)) locales.push(...(v as readonly unknown[]));
      else if (v != null && v !== false) locales.push(v);
    }
  }
  if (locales.length > 0) return locales;

  const o = corpsComplet as Record<string, unknown>;
  const globales = (o.alertes ?? o.alertesSentiers ?? []) as unknown[];
  if (!Array.isArray(globales)) return [];
  return globales.filter((a) => {
    if (a == null || typeof a !== "object") return false;
    const id = enTexte(
      (a as Record<string, unknown>).sentierId ??
        (a as Record<string, unknown>).sentier ??
        "",
    );
    return id === sentierId;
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

/**
 * Affiche le parcours proche comme trajet choisi (revue CASE) :
 * second appel si l'API le demande, sinon le parcours de la recherche.
 */
async function afficherParcoursProcheCommeChoisi(
  client: ClientTest,
  corpsRecherche: unknown,
): Promise<{ trajet: Record<string, unknown>; corps: unknown }> {
  const proche = extraireParcoursProche(corpsRecherche);

  const second = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...criteresRecherche(),
      utiliserParcoursProche: true,
      afficherParcoursProche: true,
      parcoursProche: proche,
    }),
  });

  if (second.statut === 200 && second.corps != null) {
    const o = second.corps as Record<string, unknown>;
    const choisi =
      (o.trajetChoisi as Record<string, unknown> | undefined) ??
      (o.parcoursProche as Record<string, unknown> | undefined) ??
      proche;
    if (choisi && typeof choisi === "object") {
      return { trajet: choisi, corps: second.corps };
    }
  }

  return { trajet: proche, corps: corpsRecherche };
}

describe("CASE-TRAIL-50 — alertes du parcours proche", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_50_alertes_du_parcours_proche", async () => {
    // Préconditions cumul : 24×1=24 ≤ 50 ; 24×3=72 > 50
    expect(24 * 1).toBeLessThanOrEqual(SEUIL_CUMUL_24H_MM);
    expect(24 * 3).toBeGreaterThan(SEUIL_CUMUL_24H_MM);
    expect(DENIVELE_S2 + DENIVELE_S3).toBe(900);
    expect(DENIVELE_S1).toBeGreaterThan(DENIVELE_ACCEPTE);

    contexte = await demarrerContexte();
    const client = await connecter(contexte.adresse, COMPTE_USER);
    await creerAlertesAdmin(contexte.adresse, contexte.accesBdd);

    for (const situation of SITUATIONS) {
      await appliquerSituation(
        contexte,
        situation.etatRecuS2,
        situation.pluieMmH,
      );

      const { statut, corps } = await lireJson(client, "/api/trail/recherche", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(criteresRecherche()),
      });
      expect(statut, `situation ${situation.n} : recherche`).toBe(200);

      // Recherche bloquée vers B — aucun trajet choisi S1
      expect(
        trajetChoisiPresent(corps),
        `situation ${situation.n} : pas de trajet jusqu'à B`,
      ).toBe(false);

      const { trajet: proche, corps: corpsAffiche } =
        await afficherParcoursProcheCommeChoisi(client, corps);

      expect(
        idsSentiersTrajet(proche),
        `situation ${situation.n} : parcours S2 puis S3`,
      ).toEqual([ID_S2, ID_S3]);
      expect(idsSentiersTrajet(proche)).not.toContain(ID_S1);

      // ——— S2 selon situation ———
      const infoS2 = infoSentier(proche, ID_S2);
      expect(infoS2, `situation ${situation.n} : S2 présent`).toBeTruthy();
      const etatS2 = normaliserEtat(
        infoS2!.etat ?? infoS2!.etatSentier ?? infoS2!.statut,
      );
      expect(etatS2, `situation ${situation.n} : état S2`).toBe(
        situation.etatAttenduS2,
      );

      const alertesS2 = alertesDuSentier(proche, ID_S2, corpsAffiche);
      const texteS2 = texteAgrege(alertesS2).toLowerCase();

      if (situation.alerteS2 === "aucune") {
        expect(
          alertesS2.filter((a) => {
            const t = texteAgrege(a).toLowerCase();
            return (
              t.includes("ferm") ||
              t.includes("désactiv") ||
              t.includes("desactiv") ||
              t.includes("pluie")
            );
          }),
          "situation 1 : S2 sans alerte fermeture/désactivation",
        ).toHaveLength(0);
      } else if (situation.alerteS2 === "sentier_ferme") {
        expect(
          texteS2.includes("ferm") || etatS2 === "ferme",
          "situation 2 : alerte sentier fermé",
        ).toBe(true);
      } else {
        expect(
          texteS2.includes("pluie") ||
            texteAgrege(infoS2).toLowerCase().includes("pluie") ||
            texteAgrege(infoS2).includes(NOM_REGLE),
          "situation 3 : règle pluies récentes",
        ).toBe(true);
        expect(etatS2).toBe("desactive");
      }

      // ——— S3 : toujours ouvert, seule alerte « travaux » ———
      const infoS3 = infoSentier(proche, ID_S3);
      expect(infoS3, `situation ${situation.n} : S3 présent`).toBeTruthy();
      expect(
        normaliserEtat(infoS3!.etat ?? infoS3!.etatSentier ?? infoS3!.statut),
        `situation ${situation.n} : S3 reste ouvert (travaux ne change pas l'état)`,
      ).toBe("ouvert");

      const alertesS3 = alertesDuSentier(proche, ID_S3, corpsAffiche);
      const texteS3 = texteAgrege(alertesS3).toLowerCase();
      expect(
        texteS3.includes("travaux"),
        `situation ${situation.n} : alerte travaux sur S3`,
      ).toBe(true);
      expect(
        texteS3.includes("eboulement") || texteS3.includes("éboulement"),
        `situation ${situation.n} : éboulement terminé absent`,
      ).toBe(false);

      // ——— Alerte S1 « chute de pierres » absente du parcours ———
      const alertesS1 = alertesDuSentier(proche, ID_S1, corpsAffiche);
      const texteProche = texteAgrege({
        alertesS1,
        alertesS2,
        alertesS3,
        proche,
      }).toLowerCase();
      expect(
        texteProche.includes("chute") && texteProche.includes("pierre"),
        `situation ${situation.n} : chute de pierres (S1) absente`,
      ).toBe(false);
      expect(idsSentiersTrajet(proche)).not.toContain(ID_S1);
    }
  });
});
