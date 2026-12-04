/**
 * CASE-TRAIL-26 — Sentier du panel désactivé : trajet conseillé ajouté
 * (SPEC-TRAIL-07 AC-1, cas limite 6 ; REQ-008, R-02 ; équipe : trajet mixte).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` (état + prévisions) + `db-test` ; TZ processus = UTC.
 *
 * Frontière : candidats → TRAIL-27 ; filtres/classement → TRAIL-28/59 ;
 * hors panel seul → TRAIL-29 ; sans désactivation → TRAIL-30 ;
 * parcours proche → TRAIL-64 ; écran → TRAIL-60 ; explication → CALC-29.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; trajet conseillé ← SRV-SVC-029 ;
 *   forçage ← SRV-SVC-018 ; collecte ← SRV-SVC-021 ; évaluation ← SRV-SVC-025
 *   (`signature-server-services.md`)
 * - Advised ← SRV-DOM-048 ; état ← SRV-DOM-046 ; path ← SRV-DOM-042
 *   via `trail/index.ts` (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` | `trajet-conseille` ← SRV-CTL-004 ;
 *   `PUT/DELETE /api/admin/sentiers/:id/forcage` ← SRV-CTL-010
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_ALLER_SIMPLE` ← SHD-CST-004 ;
 *   `ROLE_*` ← SHD-CST-003 ; schémas ← SHD-SCH-005/006
 *   (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  type ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_DESACTIVE,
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
const ID_Z2 = "Z2";
const ID_A = uuidTest("trail26-j-a");
const ID_B = uuidTest("trail26-j-b");
const ID_C = uuidTest("trail26-j-c");
const ID_RE_A = uuidTest("trail26-j-re-a");
const ID_RE_B = uuidTest("trail26-j-re-b");
const ID_PN_A = uuidTest("trail26-j-pn-a");
const ID_PN_B = uuidTest("trail26-j-pn-b");

const ID_S1 = uuidTest("trail26-sentier-s1");
const ID_S2 = uuidTest("trail26-sentier-s2");
const ID_S4 = uuidTest("trail26-sentier-s4");
const ID_S5 = uuidTest("trail26-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail26-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail26-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail26-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const ID_REGLE = uuidTest("trail26-regle-radier-s2");
const NOM_REGLE = "radier submersible";
const SEUIL_PLUIE_MMH = 10;
const DENIVELE_ACCEPTE = 500;
const LONGUEUR_S1_S2_M = 5_000;
const LONGUEUR_S4_M = 6_000;
const LONGUEUR_S5_M = 6_000;

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const LON_RE_A = 55.5;
const LON_RE_B = 55.55;
const LON_PN_A = 55.6;
const LON_PN_B = 55.65;
const ALT_M = 100;

const UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.trail26@exemple.re",
  motDePasse: "Sentier-2027",
});
const ADMIN = Object.freeze({
  identifiant: "admin.trail26@exemple.re",
  motDePasse: "Admin-Trail-2027",
});
const MOTIF_FORCAGE = "MOTIF-INTERNE-TRAIL26";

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

type Situation = {
  readonly n: 1 | 2 | 3 | 4 | 5;
  readonly etatRecuS1: "ouvert" | "ferme";
  readonly etatRecuS2: "ouvert" | "ferme";
  readonly forcageS2: "aucun" | "ferme";
  readonly pluieS2MmH: number;
  readonly etatAttenduS2: "ouvert" | "ferme" | "desactive";
  readonly trajetConseille: "aucun" | "roche_ecrite";
};

/** Situations — Gherkin (préparées séparément). */
const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1 as const,
    etatRecuS1: "ouvert" as const,
    etatRecuS2: "ouvert" as const,
    forcageS2: "aucun" as const,
    pluieS2MmH: 2,
    etatAttenduS2: "ouvert" as const,
    trajetConseille: "aucun" as const,
  }),
  Object.freeze({
    n: 2 as const,
    etatRecuS1: "ouvert" as const,
    etatRecuS2: "ferme" as const,
    forcageS2: "aucun" as const,
    pluieS2MmH: 2,
    etatAttenduS2: "ferme" as const,
    trajetConseille: "roche_ecrite" as const,
  }),
  Object.freeze({
    n: 3 as const,
    etatRecuS1: "ouvert" as const,
    etatRecuS2: "ouvert" as const,
    forcageS2: "aucun" as const,
    pluieS2MmH: 12,
    etatAttenduS2: "desactive" as const,
    trajetConseille: "roche_ecrite" as const,
  }),
  Object.freeze({
    n: 4 as const,
    etatRecuS1: "ouvert" as const,
    etatRecuS2: "ouvert" as const,
    forcageS2: "ferme" as const,
    pluieS2MmH: 2,
    etatAttenduS2: "ferme" as const,
    trajetConseille: "roche_ecrite" as const,
  }),
  Object.freeze({
    n: 5 as const,
    etatRecuS1: "ferme" as const,
    etatRecuS2: "ferme" as const,
    forcageS2: "aucun" as const,
    pluieS2MmH: 2,
    etatAttenduS2: "ferme" as const,
    trajetConseille: "roche_ecrite" as const,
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
        geometry: polygone(LON_A - 0.05, LON_B),
      },
      {
        type: "Feature" as const,
        id: ID_Z2,
        properties: Object.freeze({
          identifiant: ID_Z2,
          nom: ID_Z2,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_B, LON_PN_B + 0.05),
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
    SESSION_SECRET: "secret-trail26-valide-pour-tests",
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

/** Prévisions Z1 favorables ; Z2 = pluie variable 09h–10h59 (Données CASE). */
function payloadPrevisions(zoneId: string, pluiePassageMmH: number): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const pluieH =
      zoneId === ID_Z2 && (h === 9 || h === 10)
        ? pluiePassageMmH
        : zoneId === ID_Z1
          ? 0
          : 0;
    heures.push(
      gelerProfond({
        debutIso: creneau(h),
        pluieMmH: pluieH,
        precipitationMmH: pluieH,
        pluie: pluieH,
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
    ["src-etat-trail26"],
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
      ID_B,
      LON_B,
      ID_C,
      LON_C,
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
       ($1, 'sentier', 'S1', $5::timestamptz),
       ($2, 'sentier', 'S2', $5::timestamptz),
       ($3, 'sentier', 'S4', $5::timestamptz),
       ($4, 'sentier', 'S5', $5::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S4, ID_S5, MAJ_ISO],
  );

  // S1 hors panel ; S2 panel (LPM) ; S4 Roche Écrite ; S5 Piton — Données CASE
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($3), 4326), $2, 0, 0),
       ($4, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($5), 4326), $2, 0, 0),
       ($6, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), $7, 0, 0),
       ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($11), 4326), $10, 0, 0)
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
      ID_S4,
      LONGUEUR_S4_M,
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
       ($2, $9), ($3, $9),
       ($4, $10), ($5, $10),
       ($6, $11), ($7, $11)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_A,
      ID_B,
      ID_C,
      ID_RE_A,
      ID_RE_B,
      ID_PN_A,
      ID_PN_B,
      ID_S1,
      ID_S2,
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

  // Règle « radier submersible » sur S2, validée — seuil > 10 mm/h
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
  const sourceEtat = creerSource("src-etat-trail26", "etat_sentiers");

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

async function inscrireEtConnecter(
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

async function attribuerRole(
  accesBdd: AccesBdd,
  identifiant: string,
  role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
): Promise<void> {
  const codeRole =
    role === ROLE_ADMINISTRATEUR ? ROLE_ADMINISTRATEUR : "pratiquant";
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [codeRole, identifiant],
  );
}

function cheminForcage(sentierId: string): string {
  return `/api/admin/sentiers/${sentierId}/forcage`;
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

/** Critères identiques aux cinq situations — Données CASE. */
function criteresRecherche(): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart: DEPART_08H,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function retirerForcageS2(
  clientAdmin: ClientTest,
  accesBdd: AccesBdd,
): Promise<void> {
  const actif = await accesBdd.query(
    `SELECT id FROM forcage_etat
      WHERE sentier_id = $1 AND retire_le IS NULL
      LIMIT 1`,
    [ID_S2],
  );
  if (actif.rows.length === 0) return;
  const del = await lireJson(clientAdmin, cheminForcage(ID_S2), {
    method: "DELETE",
    headers: { "content-type": "application/json" },
  });
  expect(del.statut).toBeLessThan(400);
}

async function appliquerForcageFermeS2(
  clientAdmin: ClientTest,
  ctx: Contexte,
): Promise<void> {
  const put = await lireJson(clientAdmin, cheminForcage(ID_S2), {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(
      gelerProfond({
        etat: ETAT_SENTIER_FERME,
        expireLe: null,
        motif: MOTIF_FORCAGE,
      }),
    ),
  });
  expect(put.statut).toBeLessThan(400);
  ctx.horloge.fixer(HORLOGE_ISO);
}

/**
 * Rétablit horloge, états reçus, forçage et prévisions avant chaque situation.
 * Ne fournit jamais l'état calculé ni le trajet conseillé.
 */
async function preparerSituation(
  ctx: Contexte,
  clientAdmin: ClientTest,
  situation: Situation,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);
  await retirerForcageS2(clientAdmin, ctx.accesBdd);

  const codeS1 =
    situation.etatRecuS1 === "ouvert"
      ? ETAT_SENTIER_OUVERT
      : ETAT_SENTIER_FERME;
  const codeS2 =
    situation.etatRecuS2 === "ouvert"
      ? ETAT_SENTIER_OUVERT
      : ETAT_SENTIER_FERME;

  const etats: Array<[string, string]> = [
    [ID_S1, codeS1],
    [ID_S2, codeS2],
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
    ID_Z1,
    payloadPrevisions(ID_Z1, 0),
    MAJ_ISO,
    RECEPTION_ISO,
  );
  ctx.sourcePrevisions.repondreSecteur(
    ID_Z2,
    payloadPrevisions(ID_Z2, situation.pluieS2MmH),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();

  if (situation.forcageS2 === "ferme") {
    await appliquerForcageFermeS2(clientAdmin, ctx);
  }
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
  expect(Array.isArray(passages), "passages du trajet").toBe(true);
  return passages.map((p) =>
    enTexte(p.sentierId ?? p.sentier ?? p.idSentier ?? p.id ?? ""),
  );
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

/**
 * Recherche puis, si besoin, second appel trajet-conseillé
 * avec les mêmes critères (revue CASE).
 */
async function rechercherAvecConseille(
  client: ClientTest,
  corpsRecherche?: unknown,
): Promise<{
  statut: number;
  corps: unknown;
  choisi: Record<string, unknown>;
  conseille: Record<string, unknown> | null;
}> {
  let corps = corpsRecherche;
  let statut = 200;

  if (corps == null) {
    const r = await lireJson(client, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    statut = r.statut;
    corps = r.corps;
  }

  expect(statut, "recherche acceptée").toBe(200);
  const choisi = extraireTrajetChoisi(corps);

  let conseille = extraireTrajetConseille(corps);
  let corpsFinal = corps;

  if (conseille == null && !messageAbsenceTrajetConseille(corps)) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteresRecherche(),
        trajetChoisi: choisi,
      }),
    });
    if (tc.statut === 200 && tc.corps != null) {
      corpsFinal = tc.corps;
      conseille = extraireTrajetConseille(tc.corps);
      if (conseille == null && (tc.corps as Record<string, unknown>).passages) {
        const ids = idsSentiersTrajet(tc.corps as Record<string, unknown>);
        if (ids.includes(ID_S4) && !ids.includes(ID_S1)) {
          conseille = tc.corps as Record<string, unknown>;
        }
      }
    }
  }

  return { statut, corps: corpsFinal, choisi, conseille };
}

describe("CASE-TRAIL-26 — sentier du panel désactivé, trajet conseillé", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_26_sentier_du_panel_desactive_trajet_conseille", async () => {
    contexte = await demarrerContexte();
    const clientUser = await inscrireEtConnecter(contexte.adresse, UTILISATEUR);
    const clientAdmin = await inscrireEtConnecter(contexte.adresse, ADMIN);
    await attribuerRole(
      contexte.accesBdd,
      ADMIN.identifiant,
      ROLE_ADMINISTRATEUR,
    );

    for (const situation of SITUATIONS) {
      await preparerSituation(contexte, clientAdmin, situation);

      const { corps, choisi, conseille } =
        await rechercherAvecConseille(clientUser);

      // Trajet choisi : toujours S1 puis S2 (mixte panel / hors panel)
      expect(
        idsSentiersTrajet(choisi),
        `situation ${situation.n} : trajet choisi S1 puis S2`,
      ).toEqual([ID_S1, ID_S2]);
      expect(idsSentiersTrajet(choisi)).not.toContain(ID_S4);
      expect(idsSentiersTrajet(choisi)).not.toContain(ID_S5);

      const infoS2 = infoSentier(choisi, ID_S2);
      expect(infoS2, `situation ${situation.n} : S2 présent`).toBeTruthy();
      const etatS2 = normaliserEtat(
        infoS2!.etat ?? infoS2!.etatSentier ?? infoS2!.statut,
      );
      expect(etatS2, `situation ${situation.n} : état de S2`).toBe(
        situation.etatAttenduS2,
      );

      if (situation.trajetConseille === "aucun") {
        // Situation 1 : prouve qu'un trajet conseillé n'est pas toujours ajouté
        expect(
          conseille,
          `situation ${situation.n} : aucun trajet conseillé`,
        ).toBeNull();
      } else {
        expect(
          conseille,
          `situation ${situation.n} : trajet conseillé présent`,
        ).toBeTruthy();
        expect(
          estRocheEcrite(conseille!),
          `situation ${situation.n} : trajet conseillé = Roche Écrite`,
        ).toBe(true);
        expect(
          idsSentiersTrajet(conseille!),
          `situation ${situation.n} : conseillé emprunte seulement S4`,
        ).toEqual([ID_S4]);
        expect(idsSentiersTrajet(conseille!)).not.toContain(ID_S1);
        expect(idsSentiersTrajet(conseille!)).not.toContain(ID_S2);
        expect(idsSentiersTrajet(conseille!)).not.toContain(ID_S5);

        // Le conseillé s'ajoute ; il ne remplace pas le choisi
        expect(idsSentiersTrajet(choisi)).toEqual([ID_S1, ID_S2]);
        expect(idsSentiersTrajet(choisi)).not.toEqual(
          idsSentiersTrajet(conseille!),
        );
      }

      expect(
        messageAbsenceTrajetConseille(corps),
        `situation ${situation.n} : aucun message d'absence de trajet conseillé`,
      ).toBe(false);
    }
  });
});
