/**
 * CASE-TRAIL-34 — Alertes de l'administrateur sur les deux trajets
 * (SPEC-TRAIL-05 AC-6, cas limites 8 à 10 ; REQ-026, R-02, R-11 ;
 * équipe : alerte affichée même si fin avant le passage).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7) : `creerApplication` +
 * `Horloge` injectée + `SourceSimulee` + `db-test` + alertes admin ; TZ=UTC.
 *
 * Frontière : création/retrait alertes → ADMIN-03 ; page sentier → TRAIL-46..49 ;
 * parcours proche → TRAIL-50 ; ajustement → TRAIL-09 ; choix multi → TRAIL-43 ;
 * affichage → TRAIL-75 ; transverse → ADMIN-04.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; trajet conseillé ← SRV-SVC-029 ;
 *   alertes ← SRV-SVC-019 ; collecte ← SRV-SVC-021
 *   (`signature-server-services.md`)
 * - `trail-status` ← SRV-DOM-046 ; `advised-route` ← SRV-DOM-048
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` | `trajet-conseille` ← SRV-CTL-004 ;
 *   `POST|DELETE /api/admin/alertes` ← SRV-CTL-011
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_*` ← SHD-CST-004 ;
 *   `ROLE_*` ← SHD-CST-003 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_OUVERT,
  ETAT_SENTIER_FERME,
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

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const LENDEMAIN = "2027-01-16";

/** Horloge — Données CASE. */
const H_09 = `${JOUR}T09:00:00.000${FUSEAU}`;
const H_0930 = `${JOUR}T09:30:00.000${FUSEAU}`;
const H_0959 = `${JOUR}T09:59:00.000${FUSEAU}`;
const H_10 = `${JOUR}T10:00:00.000${FUSEAU}`;
const H_1005 = `${JOUR}T10:05:00.000${FUSEAU}`;
const H_11 = `${JOUR}T11:00:00.000${FUSEAU}`;
const H_12 = `${JOUR}T12:00:00.000${FUSEAU}`;
const H_ETAT = `${JOUR}T06:00:00.000${FUSEAU}`;
const EXPIRE_16 = `${LENDEMAIN}T18:00:00.000${FUSEAU}`;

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

const ID_A = uuidTest("trail34-j-a");
const ID_B = uuidTest("trail34-j-b");
const ID_C = uuidTest("trail34-j-c");
const ID_RE_A = uuidTest("trail34-j-re-a");
const ID_RE_B = uuidTest("trail34-j-re-b");
const ID_PN_A = uuidTest("trail34-j-pn-a");
const ID_PN_B = uuidTest("trail34-j-pn-b");
const ID_S9_A = uuidTest("trail34-j-s9-a");
const ID_S9_B = uuidTest("trail34-j-s9-b");

const ID_S1 = uuidTest("trail34-sentier-s1");
const ID_S2 = uuidTest("trail34-sentier-s2");
const ID_S4 = uuidTest("trail34-sentier-s4");
const ID_S5 = uuidTest("trail34-sentier-s5");
const ID_S9 = uuidTest("trail34-sentier-s9");

const ID_LPM = uuidTest("trail34-parcours-lpm");
const ID_RE = uuidTest("trail34-parcours-re");
const ID_PN = uuidTest("trail34-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_RE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const ID_Z1 = "Z1";
const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_C = 55.4;
const ALT_M = 100;
const DENIVELE_ACCEPTE = 500;

const ALERTE_TRAVAUX = "travaux";
const ALERTE_CHUTE = "chute de pierres";
const ALERTE_ENCOMBRE = "passage encombré";
const ALERTE_ANCIEN = "ancien chantier";
const ALERTE_BALISAGE = "balisage en cours";
const ALERTE_PASSERELLE = "passerelle glissante";
const ALERTE_EBOULEMENT = "éboulement signalé";
const ALERTE_ARBRE = "arbre tombé";

const COMPTE_USER = Object.freeze({
  identifiant: "user.trail34@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail34@exemple.re",
  motDePasse: "Admin-2027",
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

function sansAccents(texte: string): string {
  return texte.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function geoLine(
  points: ReadonlyArray<{ lon: number; lat: number; alt: number }>,
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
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
        geometry: polygone(LON_A - 0.05, 55.7),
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
    SESSION_SECRET: "secret-trail34-valide-pour-tests",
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

function creerSource(id: string, typeDonnee: TypeDonneeSource): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: H_ETAT,
    recDefaut: H_ETAT,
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
        secteur.sentierId ?? secteur.zoneId ?? secteur.id ?? "",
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

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  await accesBdd.query(
    `INSERT INTO source (
       code_source, producteur, donnees_fournies, frequence_maj,
       quotas, conditions_utilisation, justification_fiabilite
     )
     VALUES ($1, 'Source test état sentiers', 'État des sentiers', 'horaire', 'configurable', 'licence test', 'source simulée test')
     ON CONFLICT (code_source) DO NOTHING`,
    ["src-etat-trail34"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint(55.5, $3, $4), 4326)),
       ($10, ST_SetSRID(ST_MakePoint(55.55, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint(55.6, $3, $4), 4326)),
       ($12, ST_SetSRID(ST_MakePoint(55.65, $3, $4), 4326)),
       ($13, ST_SetSRID(ST_MakePoint(55.7, $3, $4), 4326)),
       ($14, ST_SetSRID(ST_MakePoint(55.75, $3, $4), 4326))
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
      ID_RE_B,
      ID_PN_A,
      ID_PN_B,
      ID_S9_A,
      ID_S9_B,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'S1', $6::timestamptz),
       ($2, 'sentier', 'S2', $6::timestamptz),
       ($3, 'sentier', 'S4', $6::timestamptz),
       ($4, 'sentier', 'S5', $6::timestamptz),
       ($5, 'sentier', 'S9', $6::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S1, ID_S2, ID_S4, ID_S5, ID_S9, H_ETAT],
  );

  // S1 hors panel 5 km ; S2 panel LPM 5 km ; S4 Roche 6 km ; S5 Piton ; S9 hors trajets.
  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 5000, 0, 0),
       ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 5000, 0, 0),
       ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 6000, 0, 0),
       ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 8000, 0, 0),
       ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($10), 4326), 1000, 0, 0)
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_S1,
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
      geoLine([
        { lon: 55.5, lat: LAT, alt: ALT_M },
        { lon: 55.55, lat: LAT, alt: ALT_M },
      ]),
      ID_S5,
      geoLine([
        { lon: 55.6, lat: LAT, alt: ALT_M },
        { lon: 55.65, lat: LAT, alt: ALT_M },
      ]),
      ID_S9,
      geoLine([
        { lon: 55.7, lat: LAT, alt: ALT_M },
        { lon: 55.75, lat: LAT, alt: ALT_M },
      ]),
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $10), ($2, $10),
       ($2, $11), ($3, $11),
       ($4, $12), ($5, $12),
       ($6, $13), ($7, $13),
       ($8, $14), ($9, $14)
     ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
    [
      ID_A,
      ID_B,
      ID_C,
      ID_RE_A,
      ID_RE_B,
      ID_PN_A,
      ID_PN_B,
      ID_S9_A,
      ID_S9_B,
      ID_S1,
      ID_S2,
      ID_S4,
      ID_S5,
      ID_S9,
    ],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom) VALUES ($1,$2),($3,$4),($5,$6)
     ON CONFLICT (id) DO NOTHING`,
    [ID_LPM, NOM_LPM, ID_RE, NOM_RE, ID_PN, NOM_PN],
  );
  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($3, 1, $4), ($5, 1, $6)
     ON CONFLICT (parcours_id, ordre) DO NOTHING`,
    [ID_LPM, ID_S2, ID_RE, ID_S4, ID_PN, ID_S5],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_09);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail34", "etat_sentiers");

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

async function creerEtConnecter(
  adresse: string,
  accesBdd: AccesBdd,
  compte: { identifiant: string; motDePasse: string },
  role: typeof ROLE_ADMINISTRATEUR | typeof ROLE_UTILISATEUR,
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
  const codeRole =
    role === ROLE_ADMINISTRATEUR ? ROLE_ADMINISTRATEUR : "pratiquant";
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     SELECT id, $1 FROM compte WHERE lower(email) = lower($2)
     ON CONFLICT DO NOTHING`,
    [codeRole, compte.identifiant],
  );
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
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_C,
    departId: ID_A,
    arriveeId: ID_C,
    heureDepart: H_12,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function appliquerEtats(
  ctx: Contexte,
  etatS2: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
): Promise<void> {
  for (const sid of [ID_S1, ID_S4, ID_S9]) {
    ctx.sourceEtat.repondreSecteur(
      sid,
      gelerProfond({ sentierId: sid, etat: ETAT_SENTIER_OUVERT }),
      H_ETAT,
      H_ETAT,
    );
  }
  ctx.sourceEtat.repondreSecteur(
    ID_S2,
    gelerProfond({ sentierId: ID_S2, etat: etatS2 }),
    H_ETAT,
    H_ETAT,
  );
  // Piton non disponible : S5 fermé.
  ctx.sourceEtat.repondreSecteur(
    ID_S5,
    gelerProfond({ sentierId: ID_S5, etat: ETAT_SENTIER_FERME }),
    H_ETAT,
    H_ETAT,
  );

  await ctx.accesBdd.query(`DELETE FROM etat_sentier_recu`);
  await ctx.accesBdd.query(
    `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
     VALUES
       ($1, $10, $2, $3::timestamptz),
       ($4, $10, $5, $3::timestamptz),
       ($6, $10, $2, $3::timestamptz),
       ($7, $10, $2, $3::timestamptz),
       ($8, $10, $9, $3::timestamptz)
     ON CONFLICT (sentier_id, source) DO UPDATE
       SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
    [
      ID_S1,
      ETAT_SENTIER_OUVERT,
      H_ETAT,
      ID_S2,
      etatS2,
      ID_S4,
      ID_S9,
      ID_S5,
      ETAT_SENTIER_FERME,
      ctx.sourceEtat.id,
    ],
  );

  // Prévisions favorables, aucune vigilance.
  ctx.sourcePrevisions.repondreSecteur(
    ID_Z1,
    gelerProfond({
      zoneId: ID_Z1,
      previsionsHoraires: Object.freeze([
        Object.freeze({
          debutIso: H_12,
          pluieMmH: 0,
          temperatureC: 22,
        }),
      ]),
      vigilances: Object.freeze([]),
    }),
    H_ETAT,
    H_ETAT,
  );

  await ctx.declencherCollecte();
}

type AlerteCreee = { readonly id: string; readonly message: string };

async function creerAlertes(
  clientAdmin: ClientTest,
): Promise<readonly AlerteCreee[]> {
  const definitions = Object.freeze([
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_TRAVAUX,
      expireLe: EXPIRE_16,
    }),
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_CHUTE,
      expireLe: null,
    }),
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_ENCOMBRE,
      expireLe: H_11,
    }),
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_ANCIEN,
      expireLe: H_0959,
    }),
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_BALISAGE,
      expireLe: H_10,
    }),
    Object.freeze({
      sid: ID_S1,
      msg: ALERTE_PASSERELLE,
      expireLe: EXPIRE_16,
    }),
    Object.freeze({
      sid: ID_S4,
      msg: ALERTE_EBOULEMENT,
      expireLe: EXPIRE_16,
    }),
    Object.freeze({
      sid: ID_S9,
      msg: ALERTE_ARBRE,
      expireLe: null,
    }),
  ]);

  const creees: AlerteCreee[] = [];
  for (const a of definitions) {
    const { statut, corps } = await lireJson(
      clientAdmin,
      "/api/admin/alertes",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            activiteIds: [a.sid],
            expireLe: a.expireLe,
            contenu: a.msg,
          }),
        ),
      },
    );
    expect(statut, `création « ${a.msg} »`).toBeLessThan(400);
    const id = enTexte(
      (corps as Record<string, unknown>)?.id ??
        (corps as Record<string, unknown>)?.alerteId ??
        "",
    );
    expect(id.length, `id alerte « ${a.msg} »`).toBeGreaterThan(0);
    creees.push(Object.freeze({ id, message: a.msg }));
  }
  expect(creees).toHaveLength(8);
  return Object.freeze(creees);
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

function extraireTrajet(
  corps: unknown,
  clefs: readonly string[],
): Record<string, unknown> | null {
  if (corps === null || typeof corps !== "object") return null;
  const o = corps as Record<string, unknown>;
  for (const k of clefs) {
    const v = o[k];
    if (v != null && typeof v === "object") {
      return v as Record<string, unknown>;
    }
  }
  return null;
}

function infoSentier(
  trajet: Record<string, unknown> | null,
  sentierId: string,
): Record<string, unknown> | null {
  if (!trajet) return null;
  for (const cle of [
    "sentiers",
    "passages",
    "troncons",
    "etatsSentiers",
    "etats",
  ]) {
    const liste = trajet[cle];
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

function alertesDuSentier(
  trajet: Record<string, unknown> | null,
  sentierId: string,
  corps: unknown,
): readonly string[] {
  const messages: string[] = [];
  const info = infoSentier(trajet, sentierId);
  if (info) {
    for (const cle of ["alerte", "alertes", "alertesSentier", "messages"]) {
      const v = info[cle];
      if (Array.isArray(v)) {
        for (const a of v) {
          const t =
            typeof a === "string"
              ? a
              : enTexte(
                  (a as Record<string, unknown>)?.message ??
                    (a as Record<string, unknown>)?.contenu ??
                    (a as Record<string, unknown>)?.texte ??
                    (a as Record<string, unknown>)?.titre ??
                    texteAgrege(a),
                );
          if (t) messages.push(t);
        }
      } else if (typeof v === "string" && v.length > 0) {
        messages.push(v);
      }
    }
  }

  const root = corps as Record<string, unknown>;
  for (const cle of ["alertes", "alertesSentiers"]) {
    const v = root[cle];
    if (!Array.isArray(v)) continue;
    for (const a of v) {
      if (a == null || typeof a !== "object") continue;
      const o = a as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? "");
      if (id !== sentierId && id !== "") continue;
      const t = enTexte(
        o.message ?? o.contenu ?? o.texte ?? o.titre ?? texteAgrege(a),
      );
      if (t) messages.push(t);
    }
  }

  return Object.freeze([
    ...new Set(messages.map((m) => sansAccents(m)).filter((m) => m.length > 0)),
  ]);
}

function contientAlerte(alertes: readonly string[], libelle: string): boolean {
  const cible = sansAccents(libelle);
  return alertes.some((a) => a.includes(cible));
}

function lireEtat(info: Record<string, unknown> | null): string {
  if (!info) return "";
  const etatObjet =
    info.etat !== null && typeof info.etat === "object"
      ? (info.etat as Record<string, unknown>).etat
      : info.etat;
  const brut =
    info.etatAffiche ?? info.libelleEtat ?? etatObjet ?? info.libelle;
  const t = sansAccents(enTexte(brut ?? ""));
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert")) return "ouvert";
  return t;
}

function estDesactive(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  if (info.estDesactive === true || info.desactive === true) return true;
  const e = lireEtat(info);
  return e === "ferme" || e === "desactive";
}

function estRocheEcrite(conseille: Record<string, unknown> | null): boolean {
  if (!conseille) return false;
  const texte = sansAccents(texteAgrege(conseille));
  if (texte.includes("roche") && texte.includes("ecrite")) return true;
  const nom = enTexte(
    conseille.nom ?? conseille.parcoursNom ?? conseille.libelle ?? "",
  );
  return sansAccents(nom).includes("roche");
}

describe("CASE-TRAIL-34 — alertes sur les deux trajets", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_34_alertes_sur_les_deux_trajets", async () => {
    contexte = await demarrerContexte();
    const { adresse, horloge, accesBdd } = contexte;

    const clientAdmin = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_ADMIN,
      ROLE_ADMINISTRATEUR,
    );
    const clientUser = await creerEtConnecter(
      adresse,
      accesBdd,
      COMPTE_USER,
      ROLE_UTILISATEUR,
    );

    // ——— Avant 09h00 : huit alertes créées ———
    horloge.fixer(H_09);
    const alertes = await creerAlertes(clientAdmin);
    const idChute = alertes.find((a) => a.message === ALERTE_CHUTE)!.id;
    const idPasserelle = alertes.find(
      (a) => a.message === ALERTE_PASSERELLE,
    )!.id;

    // Passerelle retirée à 09h30 (avant la 1ʳᵉ recherche).
    horloge.fixer(H_0930);
    const delPass = await lireJson(
      clientAdmin,
      `/api/admin/alertes/${idPasserelle}`,
      { method: "DELETE" },
    );
    expect(delPass.statut).toBeLessThan(400);

    // ——— Essai 1 : S2 fermé → trajet conseillé Roche Écrite ———
    horloge.fixer(H_10);
    await appliquerEtats(contexte, ETAT_SENTIER_FERME);

    const r1 = await lireJson(clientUser, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    expect(r1.statut).toBe(200);

    let corps1 = r1.corps;
    const choisi1 = extraireTrajet(corps1, [
      "trajetChoisi",
      "trajet",
      "itineraire",
    ]);
    let conseille1 = extraireTrajet(corps1, [
      "trajetConseille",
      "conseille",
      "itineraireConseille",
    ]);

    // Second appel éventuel pour le trajet conseillé — revue.
    if (!conseille1) {
      const tc = await lireJson(clientUser, "/api/trail/trajet-conseille", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(criteresRecherche()),
      });
      expect(tc.statut).toBeLessThan(400);
      conseille1 =
        extraireTrajet(tc.corps, [
          "trajetConseille",
          "conseille",
          "itineraire",
          "trajet",
        ]) ?? (tc.corps as Record<string, unknown>);
      corps1 = { ...(corps1 as object), trajetConseille: conseille1 };
    }

    expect(choisi1, "trajet choisi essai 1").toBeTruthy();
    expect(conseille1, "trajet conseillé essai 1").toBeTruthy();
    expect(estRocheEcrite(conseille1)).toBe(true);

    const alertesS1_1 = alertesDuSentier(choisi1, ID_S1, corps1);
    expect(contientAlerte(alertesS1_1, ALERTE_TRAVAUX)).toBe(true);
    expect(contientAlerte(alertesS1_1, ALERTE_CHUTE)).toBe(true);
    expect(contientAlerte(alertesS1_1, ALERTE_ENCOMBRE)).toBe(true);
    expect(contientAlerte(alertesS1_1, ALERTE_ANCIEN)).toBe(false);
    expect(contientAlerte(alertesS1_1, ALERTE_BALISAGE)).toBe(false);
    expect(contientAlerte(alertesS1_1, ALERTE_PASSERELLE)).toBe(false);
    expect(contientAlerte(alertesS1_1, ALERTE_ARBRE)).toBe(false);
    expect(
      alertesS1_1.filter((a) =>
        [ALERTE_TRAVAUX, ALERTE_CHUTE, ALERTE_ENCOMBRE].some((l) =>
          a.includes(sansAccents(l)),
        ),
      ),
    ).toHaveLength(3);

    const alertesS4_1 = alertesDuSentier(conseille1, ID_S4, corps1);
    expect(contientAlerte(alertesS4_1, ALERTE_EBOULEMENT)).toBe(true);
    expect(
      alertesS4_1.filter((a) => a.includes(sansAccents(ALERTE_EBOULEMENT))),
    ).toHaveLength(1);

    const infoS1_1 = infoSentier(choisi1, ID_S1);
    const infoS4_1 = infoSentier(conseille1, ID_S4);
    expect(lireEtat(infoS1_1)).toBe("ouvert");
    expect(estDesactive(infoS1_1)).toBe(false);
    expect(lireEtat(infoS4_1)).toBe("ouvert");
    expect(estDesactive(infoS4_1)).toBe(false);

    // ——— Essai 2 : seul S2 passe à ouvert — pas de trajet conseillé ———
    await appliquerEtats(contexte, ETAT_SENTIER_OUVERT);
    horloge.fixer(H_10);

    const r2 = await lireJson(clientUser, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    expect(r2.statut).toBe(200);

    const choisi2 = extraireTrajet(r2.corps, [
      "trajetChoisi",
      "trajet",
      "itineraire",
    ]);
    const conseille2 = extraireTrajet(r2.corps, [
      "trajetConseille",
      "conseille",
      "itineraireConseille",
    ]);
    expect(choisi2).toBeTruthy();
    expect(conseille2 == null || Object.keys(conseille2).length === 0).toBe(
      true,
    );

    const alertesS1_2 = alertesDuSentier(choisi2, ID_S1, r2.corps);
    expect(contientAlerte(alertesS1_2, ALERTE_TRAVAUX)).toBe(true);
    expect(contientAlerte(alertesS1_2, ALERTE_CHUTE)).toBe(true);
    expect(contientAlerte(alertesS1_2, ALERTE_ENCOMBRE)).toBe(true);
    expect(
      alertesS1_2.filter((a) =>
        [ALERTE_TRAVAUX, ALERTE_CHUTE, ALERTE_ENCOMBRE].some((l) =>
          a.includes(sansAccents(l)),
        ),
      ),
    ).toHaveLength(3);
    expect(contientAlerte(alertesS1_2, ALERTE_ARBRE)).toBe(false);

    // Alerte seule ne déclenche pas de trajet conseillé.
    expect(lireEtat(infoSentier(choisi2, ID_S1))).toBe("ouvert");
    expect(estDesactive(infoSentier(choisi2, ID_S1))).toBe(false);

    // ——— Essai 3 : retrait « chute de pierres » à 10h05 ———
    horloge.fixer(H_1005);
    const delChute = await lireJson(
      clientAdmin,
      `/api/admin/alertes/${idChute}`,
      { method: "DELETE" },
    );
    expect(delChute.statut).toBeLessThan(400);

    const r3 = await lireJson(clientUser, "/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(criteresRecherche()),
    });
    expect(r3.statut).toBe(200);

    const choisi3 = extraireTrajet(r3.corps, [
      "trajetChoisi",
      "trajet",
      "itineraire",
    ]);
    const conseille3 = extraireTrajet(r3.corps, [
      "trajetConseille",
      "conseille",
      "itineraireConseille",
    ]);
    expect(conseille3 == null || Object.keys(conseille3).length === 0).toBe(
      true,
    );

    const alertesS1_3 = alertesDuSentier(choisi3, ID_S1, r3.corps);
    expect(contientAlerte(alertesS1_3, ALERTE_TRAVAUX)).toBe(true);
    expect(contientAlerte(alertesS1_3, ALERTE_ENCOMBRE)).toBe(true);
    expect(contientAlerte(alertesS1_3, ALERTE_CHUTE)).toBe(false);
    expect(
      alertesS1_3.filter((a) =>
        [ALERTE_TRAVAUX, ALERTE_ENCOMBRE].some((l) =>
          a.includes(sansAccents(l)),
        ),
      ),
    ).toHaveLength(2);

    // Totaux trajets conseillés : 1, 0, 0.
    expect(conseille1).toBeTruthy();
    expect(conseille2 == null || Object.keys(conseille2).length === 0).toBe(
      true,
    );
    expect(conseille3 == null || Object.keys(conseille3).length === 0).toBe(
      true,
    );
  });
});
