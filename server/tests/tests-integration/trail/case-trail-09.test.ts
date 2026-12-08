/**
 * CASE-TRAIL-09 — Tous les résultats recalculés après un ajustement
 * (SPEC-TRAIL-02 AC-4 ; REQ-003, REQ-026, R-11 ; P-6 aller-retour).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` +
 * `SourceSimulee` + `db-test` ; TZ=UTC. Pas de modification des données
 * externes ni de l'horloge entre avant/après ajustement.
 *
 * Frontière : refus → TRAIL-10 ; dépassement → TRAIL-56 ; calculs unitaires
 * → autres TRAIL/CALC ; GPX → GPX-04 ; affichage → TRAIL-63.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - SRV-SVC-027 (recherche/ajustement), 025 (évaluation), 029 (conseillé),
 *   017, 021, 019 (`signature-server-services.md`)
 * - SRV-DOM-045 route-adjustment, 042, 046, 047 via `trail/index.ts` ;
 *   CALC via `calc/index.ts` (`signature-server-domain.md`)
 * - `POST /api/trail/recherche|ajustement|trajet-conseille` ← SRV-CTL-004 ;
 *   admin alertes ← SRV-CTL-010 (`signature-server-controllers.md`)
 * - SHD-CST-004, SHD-CST-001 ; SHD-SCH-005/006/007 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
} from "@meteosport/shared/constants/verdict.constants.js";
import { ROLE_ADMINISTRATEUR } from "@meteosport/shared/constants/role.constants.js";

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
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
const MAJ_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const DEPART_08H = `${JOUR}T08:00:00.000${FUSEAU}`;
const EXPIRE_ALERTE = "2027-01-16T23:59:59.000+04:00";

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
const ID_A = uuidTest("trail09-j-a");
const ID_B = uuidTest("trail09-j-b");
const ID_C = uuidTest("trail09-j-c");
const ID_S1 = uuidTest("trail09-sentier-s1");
const ID_S2 = uuidTest("trail09-sentier-s2");
const ID_S3 = uuidTest("trail09-sentier-s3");
const ID_RE = uuidTest("trail09-sentier-re");
const ID_J_RE_A = uuidTest("trail09-j-re-a");
const ID_J_RE_B = uuidTest("trail09-j-re-b");
const ID_E2 = uuidTest("trail09-point-eau-e2");
const ID_E3 = uuidTest("trail09-point-eau-e3");
const ID_PARCOURS_RE = uuidTest("trail09-parcours-roche-ecrite");
const ID_PARCOURS_AUTRE = uuidTest("trail09-parcours-autre");
const ID_PARCOURS_S2 = uuidTest("trail09-parcours-s2");
const ID_S_AUTRE = uuidTest("trail09-sentier-autre");

const ALERTE_TRAVAUX = "travaux";
const ALERTE_EBOULEMENT = "éboulement signalé";
const NOM_ROCHE_ECRITE = "Roche Écrite";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const ALT = 100;
const DENIVELE_ACCEPTE = 500;

const COMPTE_USER = Object.freeze({
  identifiant: "utilisateur.trail09@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail09@exemple.re",
  motDePasse: "Admin-Sentier-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;
type HorlogeTest = Horloge & { fixer: (iso: string) => void };
type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: TypeDonneeSource;
  payloads: Map<string, { payload: unknown; maj: string; rec: string }>;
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
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

/** Snapshot des 11 résultats — Gherkin. */
type Snapshot11 = {
  etatEntreBC: string;
  alerteAdmin: string;
  difficulte: string;
  horairesBC: string;
  pluieBC: string;
  verdict: string;
  explication: string;
  trajetConseille: string;
  eauL: number;
  nourritureKcal: number;
  vestePluie: boolean;
  pointsEau: string;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

function creerHorloge(iso: string): HorlogeTest {
  let courant = iso;
  return {
    maintenant: () => new Date(courant),
    fixer: (v) => {
      courant = v;
    },
  };
}

function polygoneBand(latMin: number, latMax: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [55.2, latMin],
        [LON_C + 0.03, latMin],
        [LON_C + 0.03, latMax],
        [55.2, latMax],
        [55.2, latMin],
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
        geometry: polygoneBand(LAT - 0.04, LAT + 0.005),
      },
      {
        type: "Feature" as const,
        id: ID_Z2,
        properties: Object.freeze({
          identifiant: ID_Z2,
          nom: ID_Z2,
          type: "secteur_altitude",
        }),
        geometry: polygoneBand(LAT + 0.005, LAT + 0.04),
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
    SESSION_SECRET: "secret-trail09-valide-pour-tests",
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

function creneau(h: number): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:00:00.000${FUSEAU}`;
}

function payloadPrevisions(zoneId: string, pluieMmH: number): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const pluie = h >= 8 && h <= 14 ? pluieMmH : 0;
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: pluie,
        precipitationMmH: pluie,
        temperatureC: 22,
        ventKmh: 5,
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
    payloads: new Map(),
    repondreSecteur(secteurId, payload, maj, rec) {
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    collecter(
      secteur: SecteurCollecte &
        Partial<Record<"zoneId" | "spotId" | "sentierId", string>>,
    ) {
      const sid = String(
        secteur.zoneId ?? secteur.sentierId ?? secteur.id ?? "",
      );
      const cible = source.payloads.get(sid);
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
          donnees: null,
          dateMiseAJour: MAJ_ISO,
          dateReception: MAJ_ISO,
          natureDate: "producteur",
        }),
      );
    },
  };
  return source;
}

function geoLine(
  pts: ReadonlyArray<{ lon: number; lat: number; alt: number }>,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: pts.map((p) => [p.lon, p.lat, p.alt]),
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
    ["src-etat-trail09"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($12, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON_A,
      LAT,
      ALT,
      ID_B,
      LON_B,
      ID_C,
      LON_C,
      ID_J_RE_A,
      LON_A - 0.1,
      ID_J_RE_B,
      LON_A - 0.05,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $7::timestamptz),
       ($2, 'sentier', 'S2', $7::timestamptz),
       ($3, 'sentier', 'S3', $7::timestamptz),
       ($4, 'sentier', $5, $7::timestamptz),
       ($6, 'sentier', 'S-AUTRE', $7::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S3, ID_RE, NOM_ROCHE_ECRITE, ID_S_AUTRE, MAJ_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 5000, 0, 0),
       ($3, 'sentier', 'moyen', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 5000, 0, 0),
       ($5, 'sentier', 'difficile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 10000, 0, 0),
       ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 5000, 0, 0),
       ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($10), 4326), 3000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT },
        { lon: LON_B, lat: LAT, alt: ALT },
      ]),
      ID_S2,
      geoLine([
        { lon: LON_B, lat: LAT, alt: ALT },
        { lon: LON_C, lat: LAT, alt: ALT },
      ]),
      ID_S3,
      geoLine([
        { lon: LON_B, lat: LAT + 0.01, alt: ALT },
        { lon: LON_C, lat: LAT + 0.01, alt: ALT },
      ]),
      ID_RE,
      geoLine([
        { lon: LON_A - 0.1, lat: LAT, alt: ALT },
        { lon: LON_A - 0.05, lat: LAT, alt: ALT },
      ]),
      ID_S_AUTRE,
      geoLine([
        { lon: LON_A - 0.1, lat: LAT - 0.02, alt: ALT },
        { lon: LON_A - 0.05, lat: LAT - 0.02, alt: ALT },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $6), ($2, $6),
       ($2, $7), ($3, $7),
       ($2, $8), ($3, $8),
       ($4, $9), ($5, $9),
       ($4, $10), ($5, $10)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_A,
      ID_B,
      ID_C,
      ID_J_RE_A,
      ID_J_RE_B,
      ID_S1,
      ID_S2,
      ID_S3,
      ID_RE,
      ID_S_AUTRE,
    ],
  );

  // Parcours panel : Roche Écrite disponible ; autre parcours avec sentier fermé
  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, $2), ($3, 'Autre panel'), ($4, 'Parcours S2')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_RE, NOM_ROCHE_ECRITE, ID_PARCOURS_AUTRE, ID_PARCOURS_S2],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($3, 1, $4), ($5, 1, $6)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [
      ID_PARCOURS_RE,
      ID_RE,
      ID_PARCOURS_AUTRE,
      ID_S_AUTRE,
      ID_PARCOURS_S2,
      ID_S2,
    ],
  );

  // Points d'eau E2 sur S2, E3 sur S3
  await accesBdd.query(
    `INSERT INTO point_eau (id, position, nom, source_maj_le)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($3, $2, $4), 4326), 'E2', $7::date),
       ($5, ST_SetSRID(ST_MakePoint($6, $2, $4), 4326), 'E3', $7::date)
     ON CONFLICT (id) DO NOTHING`,
    [ID_E2, LAT, (LON_B + LON_C) / 2, ALT, ID_E3, LON_C - 0.01, JOUR],
  );
  await accesBdd.query(
    `INSERT INTO point_eau_sentier (point_eau_id, sentier_id)
     VALUES ($1, $2), ($3, $4)
     ON CONFLICT (point_eau_id, sentier_id) DO NOTHING`,
    [ID_E2, ID_S2, ID_E3, ID_S3],
  );

  // États reçus : S1/S3/RE ouverts ; S2 et S-AUTRE fermés
  await accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, 'src-etat-trail09', $2, $4::timestamptz),
       ($3, 'src-etat-trail09', $5, $4::timestamptz),
       ($6, 'src-etat-trail09', $2, $4::timestamptz),
       ($7, 'src-etat-trail09', $2, $4::timestamptz),
       ($8, 'src-etat-trail09', $5, $4::timestamptz)
     ON CONFLICT (sentier_id, source) DO NOTHING`,
    [
      ID_S1,
      ETAT_SENTIER_OUVERT,
      ID_S2,
      MAJ_ISO,
      ETAT_SENTIER_FERME,
      ID_S3,
      ID_RE,
      ID_S_AUTRE,
    ],
  );
}

async function demarrerContexte(
  sourcePrev: SourceSimulee,
  sourceEtat: SourceSimulee,
): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    decoupageMeteo: decoupage(),
    registreSources: [sourcePrev, sourceEtat],
    ordreCollecte: [sourcePrev.id, sourceEtat.id],
    cacheExterneVide: true,
    iaActive: false,
    parametresMetier: Object.freeze({
      "age_max.previsions": 24,
      "age_max.etat_sentiers": 24,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      "eau.litres_par_heure": 0.5,
      "nourriture.kcal_par_heure": 200,
    }),
    tablesRegles: Object.freeze({
      verdict: Object.freeze({
        identifiant: "verdict-trail09",
        version: "test-1",
        lignes: Object.freeze([
          Object.freeze({
            donnee: "sentierFerme",
            operateur: "==",
            seuil: true,
            resultat: VERDICT_A_RISQUE,
          }),
          Object.freeze({
            donnee: "pluieMmH",
            operateur: ">=",
            seuil: 5,
            resultat: VERDICT_DEFAVORABLE,
          }),
        ]),
      }),
      equipement: Object.freeze({
        identifiant: "equipement-trail09",
        version: "test-1",
        lignes: Object.freeze([
          Object.freeze({
            donnee: "pluieMmH",
            operateur: ">=",
            seuil: 5,
            resultat: "veste_pluie",
            article: "veste de pluie",
          }),
        ]),
      }),
    }),
    catalogueSources: gelerProfond({
      [sourcePrev.id]: { sourceGratuite: true, typesDonnees: ["previsions"] },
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
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    horloge,
    accesBdd: dependances.accesBdd,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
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

async function connecter(
  client: ClientTest,
  compte: { identifiant: string; motDePasse: string },
): Promise<void> {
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
      profil: Object.freeze({ vmaKmh: 10 }),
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
}

function criteres(allerRetour: boolean): Record<string, unknown> {
  return {
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: allerRetour ? "aller_retour" : "aller_simple",
    allerRetour,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  };
}

function texteAgrege(v: unknown): string {
  if (v == null) return "";
  if (
    typeof v === "string" ||
    typeof v === "number" ||
    typeof v === "boolean"
  ) {
    return String(v);
  }
  if (Array.isArray(v)) return v.map(texteAgrege).join(" ");
  if (typeof v === "object") {
    return Object.values(v as Record<string, unknown>)
      .map(texteAgrege)
      .join(" ");
  }
  return "";
}

function extraireChoisi(corps: unknown): Record<string, unknown> {
  const o = corps as Record<string, unknown>;
  return (
    (o.trajetChoisi as Record<string, unknown>) ??
    (o.itineraire as Record<string, unknown>) ??
    o
  );
}

function idsPassages(trajet: Record<string, unknown>): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    trajet.sentiers ??
    []) as Record<string, unknown>[];
  const ids: string[] = [];
  let clePrecedente: string | null = null;
  for (const p of passages) {
    const sid = enTexte(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? "");
    const sens = enTexte(p.sens ?? "");
    const cle = `${sid}:${sens}`;
    if (cle === clePrecedente) {
      continue;
    }
    clePrecedente = cle;
    ids.push(sid);
  }
  return ids;
}

function infoSentier(
  trajet: Record<string, unknown>,
  sid: string,
): Record<string, unknown> | null {
  // Contrat : `sentiers[]` porte l'état (objet imbriqué) et les alertes ;
  // les tronçons portent la météo et les heures. Vue fusionnée des deux.
  const trouves: Record<string, unknown>[] = [];
  const tronconsMatches: Record<string, unknown>[] = [];
  for (const liste of [
    trajet.troncons,
    trajet.passages,
    trajet.sentiers,
    trajet.etatsSentiers,
    trajet.etats,
  ]) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sid) {
        trouves.push(o);
        if (liste === trajet.troncons) tronconsMatches.push(o);
      }
    }
  }
  if (trouves.length === 0) return null;
  const vue: Record<string, unknown> = {};
  for (const trouve of trouves) {
    Object.assign(vue, trouve);
  }
  if (tronconsMatches.length > 0) {
    vue.meteo = tronconsMatches.map((t) => t.meteo);
    const premierDebut = tronconsMatches[0]?.heurePassage;
    const dureeTotale = tronconsMatches.reduce(
      (acc, t) =>
        acc + (typeof t.dureeMinutes === "number" ? t.dureeMinutes : 0),
      0,
    );
    if (typeof premierDebut === "string" && dureeTotale > 0) {
      const finIso = new Date(
        Date.parse(premierDebut) + dureeTotale * 60_000 + 4 * 3_600_000,
      )
        .toISOString()
        .replace(/Z$/, "+04:00");
      vue.horaires = `${premierDebut} ${finIso}`;
    }
  }
  const etat = vue.etat;
  if (etat != null && typeof etat === "object" && !Array.isArray(etat)) {
    const e = etat as Record<string, unknown>;
    const miseAJour = e.miseAJour as { date?: string } | null | undefined;
    vue.etatDetail = e;
    vue.etat = e.etat;
    vue.etatAffiche = e.libelle;
    vue.dateInfoEtat = miseAJour?.date ?? null;
    vue.estDesactive = e.etat === "ferme" || e.etat === "desactive";
    vue.alerte ??= e.alerte;
    vue.message ??= e.message;
  }
  return vue;
}

function snapshot11(corps: unknown, conseilleCorps: unknown): Snapshot11 {
  const choisi = extraireChoisi(corps);
  const resultats =
    (choisi.resultats as Record<string, unknown>) ??
    (choisi.evaluation as Record<string, unknown>) ??
    ((corps as Record<string, unknown>).resultats as Record<string, unknown>) ??
    {};
  const texte = `${texteAgrege(corps)} ${texteAgrege(conseilleCorps)}`;

  const entreBC = infoSentier(choisi, ID_S2) ?? infoSentier(choisi, ID_S3);
  const etatEntreBC = enTexte(
    entreBC?.etat ?? entreBC?.etatSentier ?? entreBC?.statut ?? "",
  ).toLowerCase();

  const alerteAdmin = texteAgrege(
    entreBC?.alertes ?? entreBC?.alerte ?? "",
  ).toLowerCase();

  // Contrat : `difficulte` est un objet `{ cotationGlobale, mention, … }`.
  const difficulte = texteAgrege(
    choisi.difficulte ?? choisi.difficulteGlobale ?? resultats.difficulte ?? "",
  ).toLowerCase();

  const horairesBC = texteAgrege(
    entreBC?.heureDebut ??
      entreBC?.debutPassage ??
      entreBC?.horaires ??
      entreBC,
  );

  const pluieBC = texteAgrege(
    entreBC?.pluieMmH ??
      entreBC?.pluie ??
      entreBC?.meteo ??
      resultats.meteoPassages,
  );

  // Contrat : `resultats.verdict` est un objet `{ valeur, … }`.
  const verdict = enTexte(
    (resultats.verdict as Record<string, unknown> | undefined)?.valeur ??
      resultats.verdict ??
      choisi.verdict ??
      "",
  ).toLowerCase();

  const explication = texteAgrege(
    resultats.explicationVerdict ??
      resultats.explication ??
      choisi.explication ??
      "",
  ).toLowerCase();

  const conseille =
    (conseilleCorps as Record<string, unknown> | null)?.trajetConseille ??
    (corps as Record<string, unknown>).trajetConseille ??
    (conseilleCorps as Record<string, unknown> | null)?.itineraire ??
    null;
  const trajetConseille =
    conseille == null || conseille === false
      ? "aucun"
      : texteAgrege(conseille).toLowerCase().includes("roche")
        ? NOM_ROCHE_ECRITE
        : texteAgrege(conseille);

  const eauBrut =
    resultats.eauL ??
    resultats.eau ??
    (resultats.quantites as Record<string, unknown> | undefined)?.eauLitres ??
    (resultats.quantites as Record<string, unknown> | undefined)?.eauL ??
    (resultats.quantites as Record<string, unknown> | undefined)?.eau;
  const kcalBrut =
    resultats.nourritureKcal ??
    resultats.nourriture ??
    (resultats.quantites as Record<string, unknown> | undefined)?.energieKcal ??
    (resultats.quantites as Record<string, unknown> | undefined)
      ?.nourritureKcal;

  const equipement = texteAgrege(
    resultats.equipement ?? choisi.equipement ?? "",
  ).toLowerCase();
  const vestePluie =
    equipement.includes("veste") || equipement.includes("pluie");

  const pointsEau = texteAgrege(
    resultats.pointsEau ?? choisi.pointsEau ?? "",
  ).toLowerCase();

  return {
    etatEntreBC,
    alerteAdmin:
      alerteAdmin ||
      (texte.includes(ALERTE_TRAVAUX)
        ? ALERTE_TRAVAUX
        : texte.includes("eboulement") || texte.includes("éboulement")
          ? ALERTE_EBOULEMENT
          : ""),
    difficulte,
    horairesBC,
    pluieBC,
    verdict,
    explication,
    trajetConseille: String(trajetConseille),
    eauL: typeof eauBrut === "number" ? eauBrut : Number(eauBrut),
    nourritureKcal: typeof kcalBrut === "number" ? kcalBrut : Number(kcalBrut),
    vestePluie,
    pointsEau,
  };
}

function assertAvant(s: Snapshot11): void {
  expect(s.etatEntreBC).toMatch(/ferm/);
  expect(s.alerteAdmin).toMatch(/travaux/);
  expect(s.difficulte).toMatch(/moyen/);
  expect(s.horairesBC).toMatch(/09|9/);
  expect(s.horairesBC).toMatch(/10/);
  expect(s.pluieBC).toMatch(/1/);
  expect(s.pluieBC.toLowerCase()).toMatch(/z1|zone\s*1|1 mm/);
  expect(s.verdict).toMatch(/risque|a_risque/);
  expect(s.explication).toMatch(/ferm|s2/);
  expect(s.trajetConseille.toLowerCase()).toMatch(/roche/);
  expect(s.eauL).toBe(1);
  expect(s.nourritureKcal).toBe(400);
  expect(s.vestePluie).toBe(false);
  expect(s.pointsEau).toMatch(/\be2\b/);
  expect(s.pointsEau).not.toMatch(/\be3\b/);
}

function assertApres(s: Snapshot11, corps: unknown): void {
  expect(s.etatEntreBC).toMatch(/ouvert/);
  expect(s.alerteAdmin).toMatch(/eboulement|éboulement/);
  expect(s.difficulte).toMatch(/difficile/);
  expect(s.horairesBC).toMatch(/09|9/);
  expect(s.horairesBC).toMatch(/11/);
  expect(s.pluieBC).toMatch(/6/);
  expect(s.pluieBC.toLowerCase()).toMatch(/z2|zone\s*2|6 mm/);
  expect(s.verdict).toMatch(/defavorable|défavorable/);
  expect(s.explication).toMatch(/pluie|zone\s*2|z2/);
  expect(s.trajetConseille.toLowerCase()).toMatch(/aucun|null|^$/);
  expect(s.eauL).toBe(1.5);
  expect(s.nourritureKcal).toBe(600);
  expect(s.vestePluie).toBe(true);
  expect(s.pointsEau).toMatch(/\be3\b/);
  // Informations propres à S2 absentes
  const texte = texteAgrege(corps).toLowerCase();
  expect(texte.includes(ID_S2.toLowerCase()) && texte.includes("travaux")).toBe(
    false,
  );
  expect(s.pointsEau).not.toMatch(/\be2\b/);
  expect(s.alerteAdmin).not.toMatch(/travaux/);
}

describe("CASE-TRAIL-09 — résultats recalculés après ajustement", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_09_resultats_recalcules_apres_ajustement", async () => {
    const sourcePrev = creerSource("open-meteo-forecast", "previsions");
    const sourceEtat = creerSource("src-etat-trail09", "etat_sentiers");

    sourcePrev.repondreSecteur(
      ID_Z1,
      payloadPrevisions(ID_Z1, 1),
      MAJ_ISO,
      MAJ_ISO,
    );
    sourcePrev.repondreSecteur(
      ID_Z2,
      payloadPrevisions(ID_Z2, 6),
      MAJ_ISO,
      MAJ_ISO,
    );
    for (const [sid, etat] of [
      [ID_S1, ETAT_SENTIER_OUVERT],
      [ID_S2, ETAT_SENTIER_FERME],
      [ID_S3, ETAT_SENTIER_OUVERT],
      [ID_RE, ETAT_SENTIER_OUVERT],
      [ID_S_AUTRE, ETAT_SENTIER_FERME],
    ] as const) {
      sourceEtat.repondreSecteur(
        sid,
        gelerProfond({ sentierId: sid, etat }),
        MAJ_ISO,
        MAJ_ISO,
      );
    }

    contexte = await demarrerContexte(sourcePrev, sourceEtat);
    await contexte.declencherCollecte();

    const client = creerClientTest(contexte.adresse);
    const clientAdmin = creerClientTest(contexte.adresse);
    await connecter(client, COMPTE_USER);
    await connecter(clientAdmin, COMPTE_ADMIN);
    await contexte.accesBdd.query(
      `INSERT INTO compte_role (compte_id, code_role)
       SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
       ON CONFLICT DO NOTHING`,
      [ROLE_ADMINISTRATEUR, COMPTE_ADMIN.identifiant],
    );

    // Alertes admin en cours jusqu'au 16/01
    for (const [sid, msg] of [
      [ID_S2, ALERTE_TRAVAUX],
      [ID_S3, ALERTE_EBOULEMENT],
    ] as const) {
      const r = await clientAdmin.fetch("/api/admin/alertes", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          activiteIds: [sid],
          expireLe: EXPIRE_ALERTE,
          contenu: msg,
        }),
      });
      expect(r.status).toBeLessThan(400);
    }

    // ——— Aller simple : recherche puis contrôle des 11 résultats avant ———
    contexte.horloge.fixer(HORLOGE_ISO);
    const recherche = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteres(false)),
    });
    expect(recherche.statut).toBe(200);
    expect(idsPassages(extraireChoisi(recherche.corps))).toEqual([
      ID_S1,
      ID_S2,
    ]);

    const conseilleAvant = await lireJson(
      client,
      "/api/trail/trajet-conseille",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(criteres(false)),
      },
    );

    const avant = snapshot11(recherche.corps, conseilleAvant.corps);
    assertAvant(avant);

    // ——— Ajustement S2 → S3 (données externes et horloge inchangées) ———
    const ajustement = await lireJson(client, "/api/trail/ajustement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteres(false),
        sentierRemplaceId: ID_S2,
        sentierRemplacantId: ID_S3,
      }),
    });
    expect(ajustement.statut).toBe(200);
    expect(idsPassages(extraireChoisi(ajustement.corps))).toEqual([
      ID_S1,
      ID_S3,
    ]);

    const conseilleApres = await lireJson(
      client,
      "/api/trail/trajet-conseille",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...criteres(false),
          sentierRemplaceId: ID_S2,
          sentierRemplacantId: ID_S3,
        }),
      },
    );

    const apres = snapshot11(ajustement.corps, conseilleApres.corps);
    assertApres(apres, ajustement.corps);

    // Les 11 lignes ont changé
    expect(apres.etatEntreBC).not.toBe(avant.etatEntreBC);
    expect(apres.alerteAdmin).not.toBe(avant.alerteAdmin);
    expect(apres.difficulte).not.toBe(avant.difficulte);
    expect(apres.horairesBC).not.toBe(avant.horairesBC);
    expect(apres.pluieBC).not.toBe(avant.pluieBC);
    expect(apres.verdict).not.toBe(avant.verdict);
    expect(apres.explication).not.toBe(avant.explication);
    expect(apres.trajetConseille).not.toBe(avant.trajetConseille);
    expect(apres.eauL).not.toBe(avant.eauL);
    expect(apres.nourritureKcal).not.toBe(avant.nourritureKcal);
    expect(apres.vestePluie).not.toBe(avant.vestePluie);
    expect(apres.pointsEau).not.toBe(avant.pointsEau);

    // ——— Aller-retour : nouvelle recherche puis ajustement (P-6) ———
    const rechercheAR = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteres(true)),
    });
    expect(rechercheAR.statut).toBe(200);
    expect(idsPassages(extraireChoisi(rechercheAR.corps))).toEqual([
      ID_S1,
      ID_S2,
      ID_S2,
      ID_S1,
    ]);

    const ajustementAR = await lireJson(client, "/api/trail/ajustement", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteres(true),
        sentierRemplaceId: ID_S2,
        sentierRemplacantId: ID_S3,
      }),
    });
    expect(ajustementAR.statut).toBe(200);
    expect(
      idsPassages(extraireChoisi(ajustementAR.corps)),
      "P-6 : S3 aux deux passages",
    ).toEqual([ID_S1, ID_S3, ID_S3, ID_S1]);

    const texteAR = texteAgrege(ajustementAR.corps);
    expect(
      /14\s*h\s*00|14:00|T14:00/.test(texteAR),
      "arrivée estimée à 14h00",
    ).toBe(true);
  });
});
