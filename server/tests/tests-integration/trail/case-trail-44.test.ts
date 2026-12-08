/**
 * CASE-TRAIL-44 — La plage demandée ne filtre pas le trajet conseillé
 * (SPEC-TRAIL-07 AC-11, cas limite 11 ; REQ-008, REQ-010 ; équipe).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` + `db-test` ; TZ=UTC. Suggestion réelle puis, si besoin,
 * second appel trajet conseillé — revue CASE.
 *
 * Frontière : suggestion générale → TRAIL-14/15/42/51 ; filtres conseillé →
 * TRAIL-28 ; explication plage → CALC-29 ; classement → TRAIL-59 ;
 * affichage → TRAIL-60.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Suggestion SRV-SVC-028 ; trajet conseillé SRV-SVC-029 ;
 *   collecte SRV-SVC-021 (`signature-server-services.md`)
 * - `POST /api/trail/suggestion` | `trajet-conseille` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_ALLER_SIMPLE`, `MODE_RECHERCHE_*`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  MODE_RECHERCHE_DISTANCE,
  MODE_RECHERCHE_NIVEAU,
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

const ID_ZONE = "Z-S2";
const ID_A = uuidTest("trail44-j-a");
const ID_S2_ARR = uuidTest("trail44-j-s2-arr");
const ID_S3_ARR = uuidTest("trail44-j-s3-arr");
const ID_RE_A = uuidTest("trail44-j-re-a");
const ID_RE_B = uuidTest("trail44-j-re-b");
const ID_PN_A = uuidTest("trail44-j-pn-a");
const ID_PN_B = uuidTest("trail44-j-pn-b");

const ID_S2 = uuidTest("trail44-sentier-s2");
const ID_S3 = uuidTest("trail44-sentier-s3");
const ID_S4 = uuidTest("trail44-sentier-s4");
const ID_S5 = uuidTest("trail44-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail44-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail44-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail44-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

/** Longueurs — Données CASE. */
const LONGUEUR_S2_M = 45_000;
const LONGUEUR_S3_M = 48_000;
const LONGUEUR_S4_M = 6_000;
const LONGUEUR_S5_M = 10_000;

const DENIVELE_S2_S3_M = 100;
const DENIVELE_S4_M = 300;

/** Niveau « endurant » : 8–10 h (paramètre de test) — Données CASE. */
const NIVEAU_ENDURANT = "endurant";
const PLAGE_ENDURANT_MIN_MIN = 8 * 60;
const PLAGE_ENDURANT_MAX_MIN = 10 * 60;

const LAT = -21.1;
const LON_A = 55.3;
const LON_S2 = 55.55;
const LON_S3 = 55.58;
const LON_RE_A = 55.7;
const LON_RE_B = 55.75;
const LON_PN_A = 55.8;
const LON_PN_B = 55.85;
const ALT_M = 100;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail44@exemple.re",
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

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourceEtat: SourceSimulee;
  sourcePrevisions: SourceSimulee;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type Essai = {
  readonly n: 1 | 2 | 3;
  readonly mode: "distance" | "niveau";
  readonly deniveleAccepte: 500 | 200;
  readonly conseilleAttendu: "roche_ecrite" | "aucun";
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

const ESSAIS: readonly Essai[] = Object.freeze([
  gelerProfond({
    n: 1 as const,
    mode: "distance" as const,
    deniveleAccepte: 500 as const,
    conseilleAttendu: "roche_ecrite" as const,
  }),
  gelerProfond({
    n: 2 as const,
    mode: "niveau" as const,
    deniveleAccepte: 500 as const,
    conseilleAttendu: "roche_ecrite" as const,
  }),
  // Essai 3 = essai 1 sauf dénivelé accepté 200 m
  gelerProfond({
    n: 3 as const,
    mode: "distance" as const,
    deniveleAccepte: 200 as const,
    conseilleAttendu: "aucun" as const,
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

function polygone(lonMin: number, lonMax: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lonMin, LAT - 0.1],
        [lonMax, LAT - 0.1],
        [lonMax, LAT + 0.1],
        [lonMin, LAT + 0.1],
        [lonMin, LAT - 0.1],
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
        id: ID_ZONE,
        properties: Object.freeze({
          identifiant: ID_ZONE,
          nom: ID_ZONE,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_A - 0.05, LON_PN_B),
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
    SESSION_SECRET: "secret-trail44-valide-pour-tests",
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

/** Prévisions favorables, à jour — Données CASE (aucune règle). */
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
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail44"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($12, $3, $4), 4326)),
       ($13, ST_SetSRID(ST_MakePoint($14, $3, $4), 4326)),
       ($15, ST_SetSRID(ST_MakePoint($16, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON_A,
      LAT,
      ALT_M,
      ID_S2_ARR,
      LON_S2,
      ID_S3_ARR,
      LON_S3,
      ID_RE_A,
      LON_RE_A,
      ID_RE_B,
      LON_RE_B,
      ID_PN_A,
      LON_PN_A,
      ID_PN_B,
      LON_PN_B,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S2', $5::timestamptz),
       ($2, 'sentier', 'S3', $5::timestamptz),
       ($3, 'sentier', 'S4', $5::timestamptz),
       ($4, 'sentier', 'S5', $5::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S2, ID_S3, ID_S4, ID_S5, MAJ_ISO],
  );

  // S2 panel 45 km / 100 m ; S3 hors panel 48 km / 100 m ;
  // S4 Roche 6 km / 300 m (sans lien avec A) ; S5 Piton — Données CASE
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), $2, $3, 0),
       ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($7), 4326), $6, $3, 0),
       ($8, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($11), 4326), $9, $10, 0),
       ($12, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($14), 4326), $13, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S2,
      LONGUEUR_S2_M,
      DENIVELE_S2_S3_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_S2, lat: LAT, alt: ALT_M },
      ]),
      ID_S3,
      LONGUEUR_S3_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_S3, lat: LAT, alt: ALT_M },
      ]),
      ID_S4,
      LONGUEUR_S4_M,
      DENIVELE_S4_M,
      geoLine([
        { lon: LON_RE_A, lat: LAT, alt: ALT_M },
        { lon: LON_RE_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      LONGUEUR_S5_M,
      geoLine([
        { lon: LON_PN_A, lat: LAT, alt: ALT_M },
        { lon: LON_PN_B, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $8), ($2, $8),
       ($1, $9), ($3, $9),
       ($4, $10), ($5, $10),
       ($6, $11), ($7, $11)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_A,
      ID_S2_ARR,
      ID_S3_ARR,
      ID_RE_A,
      ID_RE_B,
      ID_PN_A,
      ID_PN_B,
      ID_S2,
      ID_S3,
      ID_S4,
      ID_S5,
    ],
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
}

async function demarrerContexte(): Promise<Contexte> {
  expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBeTruthy();

  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail44", "etat_sentiers");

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
      // Vitesse de test 5 km/h = VMA 10 × 50 % — Données CASE
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      // Plage niveau « endurant » 8–10 h (paramètre de test)
      "suggestion.plage_duree.endurant_min_min": PLAGE_ENDURANT_MIN_MIN,
      "suggestion.plage_duree.endurant_max_min": PLAGE_ENDURANT_MAX_MIN,
      nombre_max_chemins_explores: 100,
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

/**
 * Rétablit horloge, états reçus et prévisions avant chaque essai.
 * S2 fermé, S3 ouvert, S4 ouvert, S5 (Piton) fermé — Données CASE.
 * Aucun forçage, alerte admin ni vigilance.
 */
async function preparerDonnees(ctx: Contexte): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etats: Array<[string, string]> = [
    [ID_S2, ETAT_SENTIER_FERME],
    [ID_S3, ETAT_SENTIER_OUVERT],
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

  ctx.sourcePrevisions.repondreSecteur(
    ID_ZONE,
    payloadPrevisions(ID_ZONE),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
  ctx.horloge.fixer(HORLOGE_ISO);
}

/** Corps de suggestion — ne fournit jamais le trajet choisi (revue CASE). */
function corpsSuggestion(essai: Essai): Record<string, unknown> {
  const base: Record<string, unknown> = {
    depart: ID_A,
    departId: ID_A,
    latitudeDepart: LAT,
    longitudeDepart: LON_A,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: essai.deniveleAccepte,
    difficulteMaximale: null,
  };

  if (essai.mode === "distance") {
    return {
      ...base,
      mode: MODE_RECHERCHE_DISTANCE,
      distanceMinKm: 40,
      distanceMaxKm: 50,
      distanceMinM: 40_000,
      distanceMaxM: 50_000,
    };
  }

  return {
    ...base,
    mode: MODE_RECHERCHE_NIVEAU,
    niveauSouhaite: NIVEAU_ENDURANT,
    niveau: NIVEAU_ENDURANT,
  };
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
    if (
      typeof o.id === "string" &&
      /^(S\d+|[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12})$/i.test(o.id) &&
      (o.longueurM != null || o.longueur_m != null)
    ) {
      ids.push(o.id);
    }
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
    o.trace ??
    (o.resultat as Record<string, unknown> | undefined)?.trajetChoisi ??
    (o.resultat as Record<string, unknown> | undefined)?.itineraire;
  if (c != null && typeof c === "object") {
    return c as Record<string, unknown>;
  }
  if (Array.isArray(o.passages) || Array.isArray(o.troncons)) {
    return o;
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
  if (c == null) return null;
  if (typeof c !== "object") return null;
  return c as Record<string, unknown>;
}

/**
 * S2 est une suggestion dans la plage, pas une trace proche (revue CASE).
 */
function estSuggestionS2DansLaPlage(corps: unknown): boolean {
  const ids = idsSentiersDuCorps(corps);
  if (!ids.includes(ID_S2)) return false;

  if (corps == null || typeof corps !== "object") return false;
  const o = corps as Record<string, unknown>;

  if (
    (o.traceProche != null || o.parcoursProche != null) &&
    o.trace == null &&
    o.itineraire == null &&
    o.trajetChoisi == null
  ) {
    return false;
  }
  if (o.dansLaPlage === false || o.suggestionValide === false) return false;
  if (o.aucuneTraceDansPlage === true) return false;

  const trace = (o.trace ?? o.itineraire ?? o.trajetChoisi ?? o) as Record<
    string,
    unknown
  >;
  const type = enTexte(trace.type ?? trace.typeTrajet ?? "").toLowerCase();
  if (type.includes("proche")) return false;
  if (trace.dansLaPlage === false || trace.estTraceProche === true) {
    return false;
  }

  return true;
}

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): Record<string, unknown> | null {
  // Contrat : `sentiers[]` porte l'état (objet imbriqué) et les alertes ;
  // les tronçons portent la météo et les heures. Vue fusionnée des deux.
  const trouves: Record<string, unknown>[] = [];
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
      if (id === sentierId) {
        trouves.push(o);
        break;
      }
    }
  }
  if (trouves.length === 0) return null;
  const vue: Record<string, unknown> = {};
  for (const trouve of trouves) {
    Object.assign(vue, trouve);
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

function normaliserEtat(valeur: unknown): string {
  const t = normaliser(enTexte(valeur ?? ""));
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert")) return "ouvert";
  return t;
}

function aAlerteFermeture(
  trajet: Record<string, unknown>,
  corps: unknown,
): boolean {
  const sources = [
    trajet.alertes,
    trajet.alerte,
    trajet.messages,
    (corps as Record<string, unknown> | null)?.alertes,
    (corps as Record<string, unknown> | null)?.messages,
  ];
  const texte = normaliser(
    sources.map((s) => texteAgrege(s)).join(" ") +
      " " +
      texteAgrege(infoSentier(trajet, ID_S2)),
  );
  return texte.includes("ferm");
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

function messageAucunTrajetConseille(corps: unknown): boolean {
  const t = normaliser(texteAgrege(corps));
  const typeMsg = normaliser(
    enTexte(
      (corps as Record<string, unknown> | null)?.typeMessage ??
        (corps as Record<string, unknown> | null)?.messageType ??
        (corps as Record<string, unknown> | null)?.issue ??
        "",
    ),
  );
  return (
    typeMsg.includes("aucun_trajet_conseille") ||
    t.includes("aucun trajet conseille disponible") ||
    (t.includes("aucun trajet conseille") && !t.includes("pour ce parcours"))
  );
}

/**
 * Suggestion réelle, puis second appel trajet-conseillé si besoin
 * à partir de cette suggestion (revue CASE).
 */
async function suggererAvecConseille(
  client: ClientTest,
  essai: Essai,
): Promise<{
  statutSuggestion: number;
  corpsSuggestion: unknown;
  choisi: Record<string, unknown>;
  conseille: Record<string, unknown> | null;
  corpsFinal: unknown;
}> {
  const demande = corpsSuggestion(essai);
  // Ne pas injecter de trajet choisi
  expect(demande).not.toHaveProperty("trajetChoisi");
  expect(demande).not.toHaveProperty("itineraire");

  const sugg = await lireJson(client, "/api/trail/suggestion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(demande),
  });

  expect(sugg.statut, `essai ${essai.n} : suggestion acceptée`).toBe(200);
  const choisi = extraireTrajetChoisi(sugg.corps);
  expect(
    choisi,
    `essai ${essai.n} : trajet choisi issu de la suggestion`,
  ).toBeTruthy();

  let conseille = extraireTrajetConseille(sugg.corps);
  let corpsFinal: unknown = sugg.corps;

  if (conseille == null && !messageAucunTrajetConseille(sugg.corps)) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...demande,
        trajetChoisi: choisi,
      }),
    });
    if (tc.statut === 200 && tc.corps != null) {
      corpsFinal = tc.corps;
      conseille = extraireTrajetConseille(tc.corps);
      if (conseille == null && messageAucunTrajetConseille(tc.corps)) {
        conseille = null;
      }
    }
  }

  return {
    statutSuggestion: sugg.statut,
    corpsSuggestion: sugg.corps,
    choisi: choisi!,
    conseille,
    corpsFinal,
  };
}

describe("CASE-TRAIL-44 — plage de suggestion sans effet sur le conseil", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_44_plage_de_suggestion_sans_effet_sur_le_conseil", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);

    // Essais 1 et 3 ne diffèrent que par le dénivelé accepté
    const e1 = ESSAIS.find((e) => e.n === 1)!;
    const e3 = ESSAIS.find((e) => e.n === 3)!;
    expect(e1.mode).toBe(e3.mode);
    expect(e1.mode).toBe("distance");
    expect(e1.deniveleAccepte).toBe(500);
    expect(e3.deniveleAccepte).toBe(200);

    // Durées calculées à la main (Résultat attendu)
    expect(LONGUEUR_S2_M / 1000 / 5).toBe(9);
    expect(LONGUEUR_S3_M / 1000 / 5).toBe(9.6);
    expect(LONGUEUR_S4_M / 1000 / 5).toBe(1.2);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);

    for (const essai of ESSAIS) {
      await preparerDonnees(contexte);

      // S3 ouvert et dans les deux plages (présence = état non utilisé)
      const etatS3 = await contexte.accesBdd.query(
        `SELECT etat FROM etat_sentier_recu WHERE sentier_id = $1 LIMIT 1`,
        [ID_S3],
      );
      const ligneS3 = (etatS3 as unknown as { rows?: Array<{ etat: string }> })
        .rows?.[0];
      expect(
        normaliserEtat(ligneS3?.etat),
        `essai ${essai.n} : S3 ouvert (précondition)`,
      ).toBe("ouvert");

      const {
        corpsSuggestion: corpsSugg,
        choisi,
        conseille,
        corpsFinal,
      } = await suggererAvecConseille(client, essai);

      // S2 devient le trajet choisi, suggestion dans la plage (pas proche)
      expect(
        idsSentiersDuCorps(choisi),
        `essai ${essai.n} : trajet choisi emprunte S2`,
      ).toContain(ID_S2);
      expect(
        estSuggestionS2DansLaPlage(corpsSugg),
        `essai ${essai.n} : S2 suggestion dans la plage, pas trace proche`,
      ).toBe(true);
      // Suggestion n'évite pas S2 parce qu'il est fermé
      expect(idsSentiersDuCorps(choisi)).not.toContain(ID_S3);

      // État fermé de S2 + alerte de fermeture
      const infoS2 = infoSentier(choisi, ID_S2);
      expect(
        infoS2,
        `essai ${essai.n} : S2 présent dans le choisi`,
      ).toBeTruthy();
      expect(
        normaliserEtat(infoS2!.etat ?? infoS2!.etatSentier ?? infoS2!.statut),
        `essai ${essai.n} : S2 fermé`,
      ).toBe("ferme");
      expect(
        aAlerteFermeture(choisi, corpsFinal),
        `essai ${essai.n} : alerte de fermeture sur S2`,
      ).toBe(true);

      if (essai.conseilleAttendu === "roche_ecrite") {
        expect(
          conseille,
          `essai ${essai.n} : trajet conseillé présent`,
        ).toBeTruthy();
        expect(
          estRocheEcrite(conseille!),
          `essai ${essai.n} : trajet conseillé = Roche Écrite`,
        ).toBe(true);
        expect(
          idsSentiersDuCorps(conseille!),
          `essai ${essai.n} : conseillé emprunte S4`,
        ).toContain(ID_S4);
        expect(idsSentiersDuCorps(conseille!)).not.toContain(ID_S2);
        expect(idsSentiersDuCorps(conseille!)).not.toContain(ID_S5);
        expect(
          messageAucunTrajetConseille(corpsFinal),
          `essai ${essai.n} : aucun message d'absence`,
        ).toBe(false);
      } else {
        // Essai 3 : 300 > 200 m — dénivelé accepté s'applique toujours
        expect(
          conseille,
          `essai ${essai.n} : aucun trajet conseillé`,
        ).toBeNull();
        expect(
          messageAucunTrajetConseille(corpsFinal),
          `essai ${essai.n} : message « aucun trajet conseillé disponible »`,
        ).toBe(true);
      }
    }
  });
});
