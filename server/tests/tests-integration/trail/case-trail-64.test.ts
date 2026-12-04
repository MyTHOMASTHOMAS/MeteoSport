/**
 * CASE-TRAIL-64 — Trajet conseillé ajouté à un parcours proche
 * (SPEC-TRAIL-03 cas limite 4 ; SPEC-TRAIL-07 AC-1 ; REQ-003, REQ-008).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` +
 * `SourceSimulee` + `db-test` ; TZ = UTC.
 *
 * Frontière : alertes parcours proche → TRAIL-50 ; choix proche →
 * TRAIL-11/12 ; trajet mixte normal → TRAIL-26 ; candidats → TRAIL-59 ;
 * hors panel → TRAIL-29 ; affichage → TRAIL-60.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; trajet conseillé ← SRV-SVC-029 ;
 *   collecte ← SRV-SVC-021 (`signature-server-services.md`)
 * - Contraintes ← SRV-DOM-043 ; advised ← SRV-DOM-048 ; état ← SRV-DOM-046
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` | `trajet-conseille` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*` ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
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
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;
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

const ID_Z1 = "Z1";
const ID_A = uuidTest("trail64-j-a");
const ID_B = uuidTest("trail64-j-b");
const ID_M = uuidTest("trail64-j-m");
const ID_N = uuidTest("trail64-j-n");
const ID_RE_A = uuidTest("trail64-j-re-a");
const ID_RE_B = uuidTest("trail64-j-re-b");
const ID_PN_A = uuidTest("trail64-j-pn-a");
const ID_PN_B = uuidTest("trail64-j-pn-b");

const ID_S1 = uuidTest("trail64-sentier-s1");
const ID_S2 = uuidTest("trail64-sentier-s2");
const ID_S3 = uuidTest("trail64-sentier-s3");
const ID_S4 = uuidTest("trail64-sentier-s4");
const ID_S5 = uuidTest("trail64-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail64-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail64-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail64-parcours-pn");
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_LPM = "La Possession → Mafate";
const NOM_PN = "Piton des Neiges";

const LAT = -21.1;
const LON_A = 55.3;
const LON_M = 55.35;
const LON_B = 55.4;
const LON_N = 55.38;
const ALT_M = 100;
const DENIVELE_ACCEPTE = 1_000;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail64@exemple.re",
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
        [lonMin, LAT - 0.08],
        [lonMax, LAT - 0.08],
        [lonMax, LAT + 0.08],
        [lonMin, LAT + 0.08],
        [lonMin, LAT - 0.08],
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
        geometry: polygone(LON_A - 0.05, LON_B + 0.1),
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
    SESSION_SECRET: "secret-trail64-valide-pour-tests",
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

function payloadPrevisionsFavorables(): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: 0,
        precipitationMmH: 0,
        temperatureC: 22,
        zoneId: ID_Z1,
      }),
    );
  }
  return gelerProfond({ zoneId: ID_Z1, previsionsHoraires: heures });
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
    ["src-etat-trail64"],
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
       ($15, ST_SetSRID(ST_MakePoint($16, $3, $4), 4326)),
       ($17, ST_SetSRID(ST_MakePoint($18, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON_A,
      LAT,
      ALT_M,
      ID_M,
      LON_M,
      ID_B,
      LON_B,
      ID_N,
      LON_N,
      ID_RE_A,
      55.5,
      ID_RE_B,
      55.55,
      ID_PN_A,
      55.6,
      ID_PN_B,
      55.65,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $6::timestamptz),
       ($2, 'sentier', 'S2', $6::timestamptz),
       ($3, 'sentier', 'S3', $6::timestamptz),
       ($4, 'sentier', 'S4', $6::timestamptz),
       ($5, 'sentier', 'S5', $6::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S3, ID_S4, ID_S5, MAJ_ISO],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 10000, 1800, 0),
       ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 5000, 400, 0),
       ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 5000, 500, 0),
       ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 6000, 500, 0),
       ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($10), 4326), 8000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S2,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_M, lat: LAT, alt: ALT_M },
      ]),
      ID_S3,
      geoLine([
        { lon: LON_M, lat: LAT, alt: ALT_M },
        { lon: LON_N, lat: LAT, alt: ALT_M },
      ]),
      ID_S4,
      geoLine([
        { lon: 55.5, lat: LAT, alt: ALT_M },
        { lon: 55.55, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      geoLine([
        { lon: 55.6, lat: LAT, alt: ALT_M },
        { lon: 55.65, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $9), ($3, $9),
       ($1, $10), ($2, $10),
       ($2, $11), ($4, $11),
       ($5, $12), ($6, $12),
       ($7, $13), ($8, $13)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_A,
      ID_M,
      ID_B,
      ID_N,
      ID_RE_A,
      ID_RE_B,
      ID_PN_A,
      ID_PN_B,
      ID_S1,
      ID_S2,
      ID_S3,
      ID_S4,
      ID_S5,
    ],
  );

  // Panel : LPM (S2), Roche Écrite (S4), Piton (S5)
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
  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail64", "etat_sentiers");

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

async function appliquerEtats(
  ctx: Contexte,
  etatS2: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etats: Array<[string, string]> = [
    [ID_S1, ETAT_SENTIER_OUVERT],
    [ID_S2, etatS2],
    [ID_S3, ETAT_SENTIER_OUVERT],
    [ID_S4, ETAT_SENTIER_OUVERT],
    [ID_S5, ETAT_SENTIER_FERME],
  ];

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
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES ($1, $2, $3, $4::timestamptz)`,
      [sid, ctx.sourceEtat.id, etat, RECEPTION_ISO],
    );
  }

  ctx.sourcePrevisions.repondreSecteur(
    ID_Z1,
    payloadPrevisionsFavorables(),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
}

function extraireParcoursProche(corps: unknown): Record<string, unknown> {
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
  throw new Error("parcours proche absent");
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

function trajetChoisiJusquaB(corps: unknown): boolean {
  const o = corps as Record<string, unknown>;
  const t =
    o.trajetChoisi ??
    o.trajet_choisi ??
    (o.itineraire as Record<string, unknown> | undefined)?.trajetChoisi;
  if (t == null || typeof t !== "object") return false;
  return idsSentiersTrajet(t as Record<string, unknown>).includes(ID_S1);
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

function extraireTrajetConseille(
  corps: unknown,
): Record<string, unknown> | null {
  const o = corps as Record<string, unknown>;
  const c =
    o.trajetConseille ??
    o.trajet_conseille ??
    (o.itineraire as Record<string, unknown> | undefined)?.trajetConseille ??
    (o.resultat as Record<string, unknown> | undefined)?.trajetConseille;
  if (c == null) return null;
  if (typeof c !== "object") return null;
  if (Array.isArray(c)) {
    return c.length > 0 ? (c[0] as Record<string, unknown>) : null;
  }
  return c as Record<string, unknown>;
}

function messageAbsenceTrajetConseille(corps: unknown): boolean {
  const t = texteAgrege(corps).toLowerCase();
  return (
    t.includes("trajet conseillé non disponible") ||
    t.includes("trajet conseille non disponible") ||
    t.includes("aucun trajet conseillé") ||
    t.includes("aucun trajet conseille")
  );
}

function estRocheEcrite(conseille: Record<string, unknown>): boolean {
  const ids = idsSentiersTrajet(conseille);
  if (ids.includes(ID_S4)) return true;
  const texte = texteAgrege(conseille).toLowerCase();
  return (
    texte.includes("roche") ||
    texte.includes(ID_PARCOURS_RE) ||
    texte.includes(NOM_ROCHE_ECRITE.toLowerCase())
  );
}

async function afficherParcoursProcheEtConseille(
  client: ClientTest,
  corpsRecherche: unknown,
): Promise<{
  proche: Record<string, unknown>;
  conseille: Record<string, unknown> | null;
  corps: unknown;
  messageAbsence: boolean;
}> {
  const proche = extraireParcoursProche(corpsRecherche);

  // Affichage éventuel du parcours proche comme trajet choisi
  const affiche = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...criteresRecherche(),
      utiliserParcoursProche: true,
      afficherParcoursProche: true,
      parcoursProche: proche,
    }),
  });

  let corpsAffiche = corpsRecherche;
  let procheAffiche = proche;
  if (affiche.statut === 200 && affiche.corps != null) {
    corpsAffiche = affiche.corps;
    const o = affiche.corps as Record<string, unknown>;
    procheAffiche =
      (o.trajetChoisi as Record<string, unknown> | undefined) ??
      (o.parcoursProche as Record<string, unknown> | undefined) ??
      proche;
  }

  // Trajet conseillé : dans la réponse ou via appel dédié (revue CASE)
  let conseille = extraireTrajetConseille(corpsAffiche);
  let corpsFinal = corpsAffiche;

  if (conseille == null) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteresRecherche(),
        trajetChoisi: procheAffiche,
        parcoursProche: procheAffiche,
        utiliserParcoursProche: true,
      }),
    });
    if (tc.statut === 200 && tc.corps != null) {
      corpsFinal = tc.corps;
      conseille = extraireTrajetConseille(tc.corps);
    }
  }

  return {
    proche: procheAffiche,
    conseille,
    corps: corpsFinal,
    messageAbsence: messageAbsenceTrajetConseille(corpsFinal),
  };
}

describe("CASE-TRAIL-64 — trajet conseillé pour un parcours proche", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_64_trajet_conseille_pour_un_parcours_proche", async () => {
    expect(400 + 500).toBeLessThanOrEqual(DENIVELE_ACCEPTE);
    expect(1_800).toBeGreaterThan(DENIVELE_ACCEPTE);

    contexte = await demarrerContexte();
    const client = await connecter(contexte.adresse);

    // ------------------------------------------------------------------
    // Essai 1 — S2 fermé : parcours proche S2+S3 + Roche Écrite conseillé
    // ------------------------------------------------------------------
    await appliquerEtats(contexte, ETAT_SENTIER_FERME);

    const r1 = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    expect(r1.statut).toBe(200);
    expect(trajetChoisiJusquaB(r1.corps)).toBe(false);

    const essai1 = await afficherParcoursProcheEtConseille(client, r1.corps);

    expect(
      idsSentiersTrajet(essai1.proche),
      "essai 1 : parcours proche S2 puis S3 (S2 fermé conservé)",
    ).toEqual([ID_S2, ID_S3]);
    expect(idsSentiersTrajet(essai1.proche)).not.toContain(ID_S4);

    expect(essai1.conseille, "essai 1 : trajet conseillé présent").toBeTruthy();
    expect(
      estRocheEcrite(essai1.conseille!),
      "essai 1 : trajet conseillé = Roche Écrite",
    ).toBe(true);
    expect(idsSentiersTrajet(essai1.conseille!)).toContain(ID_S4);
    expect(idsSentiersTrajet(essai1.conseille!)).not.toContain(ID_S5);
    // Le parcours proche n'est pas remplacé par le conseillé
    expect(idsSentiersTrajet(essai1.proche)).toEqual([ID_S2, ID_S3]);
    expect(idsSentiersTrajet(essai1.proche)).not.toEqual(
      idsSentiersTrajet(essai1.conseille!),
    );

    // ------------------------------------------------------------------
    // Essai 2 — seuls l'état S2 change (ouvert) : pas de trajet conseillé
    // ------------------------------------------------------------------
    await appliquerEtats(contexte, ETAT_SENTIER_OUVERT);

    const r2 = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    expect(r2.statut).toBe(200);
    expect(trajetChoisiJusquaB(r2.corps)).toBe(false);

    const essai2 = await afficherParcoursProcheEtConseille(client, r2.corps);

    expect(
      idsSentiersTrajet(essai2.proche),
      "essai 2 : parcours proche S2 puis S3",
    ).toEqual([ID_S2, ID_S3]);
    expect(essai2.conseille, "essai 2 : aucun trajet conseillé").toBeNull();
    expect(
      essai2.messageAbsence,
      "essai 2 : aucun message d'absence de trajet conseillé",
    ).toBe(false);
  });
});
