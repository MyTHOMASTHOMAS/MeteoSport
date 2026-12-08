/**
 * CASE-TRAIL-08 — Sentier fermé ou désactivé conservé avec une alerte
 * (SPEC-TRAIL-02 AC-3, cas limite 6 ; REQ-003, REQ-004, R-02 ;
 * équipe : état ignoré à la construction).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` (état + prévisions) + `db-test` ; TZ processus = UTC.
 *
 * Frontière : détail états → TRAIL-18..21 ; forçage → TRAIL-19/35 ;
 * trajet conseillé → TRAIL-26..31 ; alertes admin → TRAIL-34 ;
 * verdict → CALC-21 ; affichage → TRAIL-68.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; évaluation ← SRV-SVC-025 ;
 *   graphe ← SRV-SVC-017 ; collecte ← SRV-SVC-021
 *   (`signature-server-services.md`)
 * - État sentier ← SRV-DOM-046 ; path ← SRV-DOM-042 via `trail/index.ts`
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*` ← SHD-CST-004 ; schémas ← SHD-SCH-005/006
 *   (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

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

const FUSEAU_PROCESSUS = "UTC";
const FUSEAU = "+04:00";
const JOUR = "2027-01-15";

/** Horloge injectée : 15/01/2027 07h00 La Réunion. */
const HORLOGE_ISO = `${JOUR}T07:00:00.000${FUSEAU}`;

/** États et prévisions reçus à 06h00, à jour — Données CASE. */
const RECEPTION_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const MAJ_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;

const DEPART_08H = `${JOUR}T08:00:00.000${FUSEAU}`;
const PASSAGE_S2_09H = `${JOUR}T09:00:00.000${FUSEAU}`;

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
const ID_A = uuidTest("trail08-j-a");
const ID_B = uuidTest("trail08-j-b");
const ID_C = uuidTest("trail08-j-c");
const ID_S1 = uuidTest("trail08-sentier-s1");
const ID_S2 = uuidTest("trail08-sentier-s2");
const ID_S3 = uuidTest("trail08-sentier-s3");
const ID_PARCOURS_PILOTE = uuidTest("trail08-parcours-pilote");
const ID_REGLE = uuidTest("trail08-regle-pluie-forte-s2");
const NOM_REGLE = "pluie forte";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const ALT_M = 100;
const LONGUEUR_S1_S2_M = 5000;
const LONGUEUR_S3_M = 12000;
const DENIVELE_ACCEPTE = 500;
const SEUIL_PLUIE_MMH = 10;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail08@exemple.re",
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

/** Situations S2 — Gherkin (état reçu + pluie zone 2). */
const SITUATIONS = Object.freeze([
  Object.freeze({
    n: 1,
    etatRecuS2: "ouvert" as const,
    pluieZ2MmH: 2,
    etatAttenduS2: "ouvert" as const,
    alerteAttendue: "aucune" as const,
  }),
  Object.freeze({
    n: 2,
    etatRecuS2: "ferme" as const,
    pluieZ2MmH: 2,
    etatAttenduS2: "ferme" as const,
    alerteAttendue: "sentier_ferme" as const,
  }),
  Object.freeze({
    n: 3,
    etatRecuS2: "ouvert" as const,
    pluieZ2MmH: 12,
    etatAttenduS2: "desactive" as const,
    alerteAttendue: "regle_pluie_forte" as const,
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
        geometry: polygone(LON_A - 0.02, LON_B),
      },
      {
        type: "Feature" as const,
        id: ID_Z2,
        properties: Object.freeze({
          identifiant: ID_Z2,
          nom: ID_Z2,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_B, LON_C + 0.02),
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
    SESSION_SECRET: "secret-trail08-valide-pour-tests",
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

/** Prévisions : Z1 = 2 mm/h ; Z2 = pluie variable 09h–10h59. */
function payloadPrevisions(zoneId: string, pluiePassageMmH: number): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const pluieH =
      h === 9 || h === 10
        ? zoneId === ID_Z2
          ? pluiePassageMmH
          : 2
        : zoneId === ID_Z1
          ? 2
          : 0;
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: pluieH,
        precipitationMmH: pluieH,
        pluie: pluieH,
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
    ["src-etat-trail08"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [ID_A, LON_A, LAT, ALT_M, ID_B, LON_B, ID_C, LON_C],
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
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0),
       ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($5), 4326), $2, 0, 0),
       ($6, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), $7, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
      LONGUEUR_S1_S2_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
      ]),
      ID_S2,
      geoLine([
        { lon: LON_B, lat: LAT, alt: ALT_M },
        { lon: LON_C, lat: LAT, alt: ALT_M },
      ]),
      ID_S3,
      LONGUEUR_S3_M,
      geoLine([
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_A + 0.02, lat: LAT - 0.03, alt: ALT_M },
        { lon: LON_C, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $4), ($2, $4),
       ($2, $5), ($3, $5),
       ($1, $6), ($3, $6)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [ID_A, ID_B, ID_C, ID_S1, ID_S2, ID_S3],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Parcours pilote TRAIL-08')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_PARCOURS_PILOTE, ID_S2],
  );

  // Règle « pluie forte » sur S2, validée — seuil > 10 mm/h (pas l'état calculé)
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
        donnee: "pluieMmH",
        operateur: ">",
        seuil: SEUIL_PLUIE_MMH,
        unite: "mm/h",
        desactiveSiDeclenche: true,
      }),
      ID_Z2,
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBeTruthy();

  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail08", "etat_sentiers");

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

/** Critères identiques aux 3 situations — Données CASE. */
function criteresRecherche(): Record<string, unknown> {
  return {
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: "aller_simple",
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  };
}

async function appliquerSituation(
  ctx: Contexte,
  etatRecuS2: "ouvert" | "ferme",
  pluieZ2MmH: number,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etatCode =
    etatRecuS2 === "ouvert" ? ETAT_SENTIER_OUVERT : ETAT_SENTIER_FERME;

  // État reçu (pas l'état calculé) — S1 et S3 ouverts ; S2 selon situation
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

  // Miroir BDD éventuel de l'état reçu (source → cache)
  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  await ctx.accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES ($1, $2, $3, $4::timestamptz), ($5, $2, $6, $4::timestamptz), ($7, $2, $3, $4::timestamptz)`,
    [
      ID_S1,
      ctx.sourceEtat.id,
      ETAT_SENTIER_OUVERT,
      RECEPTION_ISO,
      ID_S2,
      etatCode,
      ID_S3,
    ],
  );

  ctx.sourcePrevisions.repondreSecteur(
    ID_Z1,
    payloadPrevisions(ID_Z1, 2),
    MAJ_ISO,
    RECEPTION_ISO,
  );
  ctx.sourcePrevisions.repondreSecteur(
    ID_Z2,
    payloadPrevisions(ID_Z2, pluieZ2MmH),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
}

function extraireTrajetChoisi(corps: unknown): Record<string, unknown> {
  expect(corps, "corps de réponse").toBeTruthy();
  const o = corps as Record<string, unknown>;
  const choisi =
    (o.trajetChoisi as Record<string, unknown> | undefined) ??
    (o.itineraire as Record<string, unknown> | undefined) ??
    ((o.resultat as Record<string, unknown> | undefined)?.trajetChoisi as
      Record<string, unknown> | undefined) ??
    o;
  expect(choisi, "trajet choisi présent").toBeTruthy();
  // Ne pas confondre avec un éventuel trajet conseillé
  expect(
    choisi === o.trajetConseille ||
      (choisi as { type?: string }).type === "conseille",
    "assertion sur le trajet choisi, pas le conseillé",
  ).toBe(false);
  return choisi;
}

function idsSentiersTrajet(trajet: Record<string, unknown>): string[] {
  const passages = (trajet.passages ??
    trajet.troncons ??
    trajet.sentiers ??
    []) as Record<string, unknown>[];
  expect(Array.isArray(passages), "passages du trajet choisi").toBe(true);
  return passages.map((p) =>
    enTexte(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? ""),
  );
}

function longueurKm(trajet: Record<string, unknown>): number | null {
  if (typeof trajet.longueurM === "number") return trajet.longueurM / 1000;
  if (typeof trajet.longueurKm === "number") return trajet.longueurKm;
  if (typeof trajet.distanceM === "number") return trajet.distanceM / 1000;
  return null;
}

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): Record<string, unknown> | null {
  const listes = [
    trajet.sentiers,
    trajet.passages,
    trajet.troncons,
    trajet.etatsSentiers,
    trajet.etats,
  ];
  for (const liste of listes) {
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

  // Alertes éventuellement au niveau réponse, filtrées par sentier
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
    return id === sentierId || id === "";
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

describe("CASE-TRAIL-08 — sentier désactivé conservé avec alerte", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_08_sentier_desactive_conserve_avec_alerte", async () => {
    contexte = await demarrerContexte();
    const client = await connecter(contexte.adresse);

    // S3 reste un itinéraire ouvert A→C plus long (précondition revue)
    expect(LONGUEUR_S3_M).toBeGreaterThan(LONGUEUR_S1_S2_M * 2);

    const trajetsParSituation: string[][] = [];

    for (const situation of SITUATIONS) {
      await appliquerSituation(
        contexte,
        situation.etatRecuS2,
        situation.pluieZ2MmH,
      );

      const { statut, corps } = await lireJson(client, "/api/trail/recherche", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(criteresRecherche()),
      });
      expect(statut, `situation ${situation.n} : recherche acceptée`).toBe(200);

      const choisi = extraireTrajetChoisi(corps);
      const ids = idsSentiersTrajet(choisi);
      trajetsParSituation.push(ids);

      expect(
        ids,
        `situation ${situation.n} : toujours S1 puis S2 (pas S3 ouvert)`,
      ).toEqual([ID_S1, ID_S2]);
      expect(ids).not.toContain(ID_S3);

      const longKm = longueurKm(choisi);
      if (longKm != null) {
        expect(longKm, `situation ${situation.n} : 10 km`).toBe(10);
      }

      // S1 : aucune alerte
      const alertesS1 = alertesDuSentier(choisi, ID_S1, corps);
      expect(
        alertesS1.filter((a) => {
          const t = texteAgrege(a).toLowerCase();
          return (
            t.includes("ferm") ||
            t.includes("désactiv") ||
            t.includes("desactiv") ||
            t.includes("pluie")
          );
        }),
        `situation ${situation.n} : S1 sans alerte fermeture/désactivation`,
      ).toHaveLength(0);

      const infoS2 = infoSentier(choisi, ID_S2);
      expect(infoS2, `situation ${situation.n} : S2 présent`).toBeTruthy();
      const etatS2 = normaliserEtat(
        infoS2!.etat ?? infoS2!.etatSentier ?? infoS2!.statut,
      );
      expect(etatS2, `situation ${situation.n} : état S2`).toBe(
        situation.etatAttenduS2,
      );

      const alertesS2 = alertesDuSentier(choisi, ID_S2, corps);
      const texteS2 = texteAgrege(alertesS2).toLowerCase();

      if (situation.alerteAttendue === "aucune") {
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
          "situation 1 : S2 sans alerte",
        ).toHaveLength(0);
      } else if (situation.alerteAttendue === "sentier_ferme") {
        expect(
          texteS2.includes("ferm") || etatS2 === "ferme",
          "situation 2 : alerte sentier fermé sur S2",
        ).toBe(true);
        expect(texteS2.includes(NOM_REGLE)).toBe(false);
      } else {
        // Situation 3 : règle « pluie forte » + passage à partir de 09h00
        expect(
          texteS2.includes("pluie") || texteAgrege(infoS2).includes(NOM_REGLE),
          "situation 3 : règle pluie forte nommée",
        ).toBe(true);
        const texteInfo = `${texteS2} ${texteAgrege(infoS2)}`;
        expect(
          /09\s*h\s*00|09:00|9:00/.test(texteInfo) ||
            texteInfo.includes(PASSAGE_S2_09H) ||
            texteInfo.includes("09"),
          "situation 3 : heure de passage à partir de 09h00",
        ).toBe(true);
        expect(etatS2).toBe("desactive");
      }
    }

    // Aucun trajet choisi différent selon l'état (Résultat attendu)
    expect(trajetsParSituation).toHaveLength(3);
    expect(trajetsParSituation[0]).toEqual([ID_S1, ID_S2]);
    expect(trajetsParSituation[1]).toEqual(trajetsParSituation[0]);
    expect(trajetsParSituation[2]).toEqual(trajetsParSituation[0]);
  });
});
