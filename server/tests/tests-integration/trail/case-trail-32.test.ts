/**
 * CASE-TRAIL-32 — Aucun autre horaire de départ proposé
 * (SPEC-TRAIL-07 AC-7, cas limite 4 ; R-04).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` + `db-test` ; TZ=UTC. Contrôle 07h00 via moteurs purs
 * (sans appel API) — revue CASE.
 *
 * Frontière : nouvelle heure utilisateur → TRAIL-71 ; choix conseillé →
 * TRAIL-27/28/59 ; aucun candidat → TRAIL-31 ; fidélité IA → CALC-31.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Recherche SRV-SVC-027 ; trajet conseillé SRV-SVC-029 ;
 *   collecte SRV-SVC-021 (`signature-server-services.md`)
 * - `evaluerEtatSentier` ← SRV-DOM-046 ; `choisirTrajetConseille`
 *   ← SRV-DOM-048 via `trail/index.ts` (`signature-server-domain.md`)
 * - `evaluerRegles` ← SRV-DOM-006 via `rules/index.ts`
 * - `POST /api/trail/recherche` | `trajet-conseille` ← SRV-CTL-004
 *   (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_ALLER_SIMPLE`, `SENS_PASSAGE_*`
 *   ← SHD-CST-004 (`signature-shared.md`)
 * - Helpers `creerClientTest`, `creerDependancesTest`, `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

import {
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  SENS_PASSAGE_ALLER,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { evaluerRegles } from "../../../src/domain/rules/index.js";
import { evaluerEtatSentier } from "../../../src/domain/trail/index.js";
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

/** Horloge injectée : 15/01/2027 06h00 La Réunion — Données CASE. */
const HORLOGE_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const RECEPTION_ISO = `${JOUR}T05:00:00.000${FUSEAU}`;
const MAJ_ISO = RECEPTION_ISO;
const DEPART_09H = `${JOUR}T09:00:00.000${FUSEAU}`;
const DEPART_07H = `${JOUR}T07:00:00.000${FUSEAU}`;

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

const ID_Z_S2 = "Z-S2";
const ID_Z_RE = "Z-RE";
const ID_A = uuidTest("trail32-j-a");
const ID_B = uuidTest("trail32-j-b");
const ID_RE_A = uuidTest("trail32-j-re-a");
const ID_RE_B = uuidTest("trail32-j-re-b");
const ID_PN_A = uuidTest("trail32-j-pn-a");
const ID_PN_B = uuidTest("trail32-j-pn-b");

const ID_S2 = uuidTest("trail32-sentier-s2");
const ID_S4 = uuidTest("trail32-sentier-s4");
const ID_S5 = uuidTest("trail32-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail32-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail32-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail32-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const ID_REGLE = uuidTest("trail32-regle-pluie-forte-s2");
const NOM_REGLE = "pluie forte";
const SEUIL_PLUIE_MMH = 10;
const PLUIE_FAIBLE = 2;
const PLUIE_FORTE = 12;
const DENIVELE_ACCEPTE = 500;
const LONGUEUR_S2_M = 5_000;
const LONGUEUR_S4_M = 6_000;
const LONGUEUR_S5_M = 6_000;

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_RE_A = 55.5;
const LON_RE_B = 55.55;
const LON_PN_A = 55.6;
const LON_PN_B = 55.65;
const ALT_M = 100;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail32@exemple.re",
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

function iso(h: number, m = 0): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`;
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
        id: ID_Z_S2,
        properties: Object.freeze({
          identifiant: ID_Z_S2,
          nom: ID_Z_S2,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_A - 0.05, LON_B + 0.02),
      },
      {
        type: "Feature" as const,
        id: ID_Z_RE,
        properties: Object.freeze({
          identifiant: ID_Z_RE,
          nom: ID_Z_RE,
          type: "secteur_altitude",
        }),
        geometry: polygone(LON_RE_A - 0.02, LON_PN_B + 0.05),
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
    SESSION_SECRET: "secret-trail32-valide-pour-tests",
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

/**
 * Pluie S2 : 2 mm/h avant 09h, 12 mm/h de 09h à 11h59.
 * Zone RE : 2 mm/h toute la journée — Données CASE.
 */
function payloadPrevisions(zoneId: string): unknown {
  const heures: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    let pluie = PLUIE_FAIBLE;
    if (zoneId === ID_Z_S2 && h >= 9 && h <= 11) {
      pluie = PLUIE_FORTE;
    }
    heures.push(
      gelerProfond({
        debutIso: iso(h),
        pluieMmH: pluie,
        precipitationMmH: pluie,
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
    ["src-etat-trail32"],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
       ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $3, $4), 4326)),
       ($9, ST_SetSRID(ST_MakePoint($10, $3, $4), 4326)),
       ($11, ST_SetSRID(ST_MakePoint($12, $3, $4), 4326)),
       ($13, ST_SetSRID(ST_MakePoint($14, $3, $4), 4326))
     ON CONFLICT (id) DO NOTHING`,
    [
      ID_A,
      LON_A,
      LAT,
      ALT_M,
      ID_B,
      LON_B,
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
       ($1, 'sentier', 'S2', $4::timestamptz),
       ($2, 'sentier', 'S4', $4::timestamptz),
       ($3, 'sentier', 'S5', $4::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_S2, ID_S4, ID_S5, MAJ_ISO],
  );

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
        { lon: LON_A, lat: LAT, alt: ALT_M },
        { lon: LON_B, lat: LAT, alt: ALT_M },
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
      ID_Z_S2,
    ],
  );
}

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail32", "etat_sentiers");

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

function criteresRecherche09h(): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart: DEPART_09H,
    heureModifiee: true,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    allerRetour: false,
    deniveleAccepte: DENIVELE_ACCEPTE,
    difficulteMaximale: null,
  });
}

async function preparerEtats(
  ctx: Contexte,
  etatS4: typeof ETAT_SENTIER_OUVERT | typeof ETAT_SENTIER_FERME,
): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etats: Array<[string, string]> = [
    [ID_S2, ETAT_SENTIER_OUVERT],
    [ID_S4, etatS4],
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
    ID_Z_S2,
    payloadPrevisions(ID_Z_S2),
    MAJ_ISO,
    RECEPTION_ISO,
  );
  ctx.sourcePrevisions.repondreSecteur(
    ID_Z_RE,
    payloadPrevisions(ID_Z_RE),
    MAJ_ISO,
    RECEPTION_ISO,
  );

  await ctx.declencherCollecte();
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

function extraireTrajetChoisi(corps: unknown): Record<string, unknown> {
  const o = corps as Record<string, unknown>;
  const choisi =
    (o.trajetChoisi as Record<string, unknown> | undefined) ??
    (o.itineraire as Record<string, unknown> | undefined) ??
    ((o.resultat as Record<string, unknown> | undefined)?.trajetChoisi as
      Record<string, unknown> | undefined) ??
    o;
  expect(choisi, "trajet choisi").toBeTruthy();
  return choisi;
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

function normaliserEtat(brut: unknown): string {
  // Contrat : sentiers[].etat est un objet { etat, miseAJour, ... }.
  if (brut !== null && typeof brut === "object" && "etat" in brut) {
    return normaliserEtat(brut.etat);
  }
  const t = normaliser(enTexte(brut ?? ""));
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert")) return "ouvert";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_OUVERT) return "ouvert";
  return t;
}

function heureDepartDuTrajet(trajet: Record<string, unknown>): string | null {
  const brut = enTexte(
    trajet.heureDepart ??
      trajet.departIso ??
      trajet.debut ??
      (Array.isArray(trajet.passages) &&
      trajet.passages[0] != null &&
      typeof trajet.passages[0] === "object"
        ? (trajet.passages[0] as Record<string, unknown>).debut
        : "") ??
      "",
  );
  return brut.length > 0 ? brut : null;
}

function contientHeure09(valeur: string): boolean {
  return (
    valeur.includes("09:00") ||
    valeur.includes("T09:") ||
    /09\s*h\s*00/.test(valeur) ||
    valeur.includes(DEPART_09H)
  );
}

/**
 * Détecte une autre heure de départ proposée (pas passage / arrivée / météo).
 * 07h00 serait praticable mais ne doit jamais être proposée — revue CASE.
 */
function detecteAutreHorairePropose(corps: unknown): {
  autreHeure: boolean;
  conseilTemporel: boolean;
  detail: string;
} {
  const o = corps as Record<string, unknown>;
  const exclus = new Set([
    "heurePassage",
    "debutPassage",
    "finPassage",
    "heureArrivee",
    "arriveeEstimee",
    "dateMiseAJour",
    "dateReception",
    "recueLe",
    "miseAJourLe",
    "heurePrevision",
    "debutIso",
    "previsionsHoraires",
  ]);

  const horairesDepart: string[] = [];
  const piles: Array<{ cle: string; valeur: unknown }> = [
    { cle: "racine", valeur: o },
  ];

  while (piles.length > 0) {
    const { cle, valeur } = piles.pop()!;
    if (valeur == null) continue;
    if (exclus.has(cle)) continue;
    if (Array.isArray(valeur)) {
      if (
        cle.toLowerCase().includes("horaire") ||
        cle.toLowerCase().includes("depart") ||
        cle.toLowerCase().includes("proposition")
      ) {
        for (const item of valeur) {
          horairesDepart.push(String(item));
        }
      }
      for (const item of valeur) {
        piles.push({ cle, valeur: item });
      }
      continue;
    }
    if (typeof valeur === "object") {
      for (const [k, v] of Object.entries(valeur as Record<string, unknown>)) {
        piles.push({ cle: k, valeur: v });
      }
      continue;
    }
    if (
      typeof valeur === "string" &&
      (cle.toLowerCase().includes("horaire") ||
        cle.toLowerCase().includes("autredepart") ||
        cle.toLowerCase().includes("departpropose") ||
        cle.toLowerCase().includes("heurepropose"))
    ) {
      horairesDepart.push(valeur);
    }
  }

  const autres = horairesDepart.filter((h) => {
    const n = normaliser(h);
    if (contientHeure09(h) || n.includes("09:00") || n.includes("t09:")) {
      return false;
    }
    return (
      n.includes("07:00") ||
      n.includes("t07:") ||
      n.includes("07h") ||
      n.includes("08:00") ||
      n.includes("06:00") ||
      /\d{1,2}\s*h/.test(n)
    );
  });

  const texte = normaliser(texteAgrege(corps));
  const conseilTemporel =
    (texte.includes("partir plus tot") ||
      texte.includes("partir plus tard") ||
      texte.includes("partez plus tot") ||
      texte.includes("partez plus tard") ||
      texte.includes("decalage") ||
      texte.includes("autre horaire") ||
      texte.includes("autre heure de depart") ||
      texte.includes("essayez a 07") ||
      texte.includes("depart a 07") ||
      texte.includes("partez a 07")) &&
    !texte.includes("heure de passage");

  // 07h00 dans un champ d'horaire proposé (pas seulement météo/passage)
  const septDansPropose = autres.some(
    (h) =>
      normaliser(h).includes("07") ||
      h.includes("07:00") ||
      h.includes(DEPART_07H),
  );

  return {
    autreHeure: autres.length > 0 || septDansPropose,
    conseilTemporel,
    detail: autres.join(" | "),
  };
}

function messageAucunConseille(corps: unknown): boolean {
  const t = normaliser(texteAgrege(corps));
  const type = normaliser(
    enTexte(
      (corps as Record<string, unknown>).typeMessage ??
        (corps as Record<string, unknown>).issue ??
        "",
    ),
  );
  return (
    type.includes("aucun_trajet_conseille") ||
    t.includes("aucun trajet conseille disponible") ||
    (t.includes("aucun trajet conseille") && !t.includes("pour ce parcours"))
  );
}

function estRocheEcrite(trajet: Record<string, unknown>): boolean {
  const ids = (
    (trajet.passages ?? trajet.sentiers ?? trajet.sentierIds ?? []) as unknown[]
  ).map((p) =>
    typeof p === "object" && p != null
      ? enTexte(
          (p as Record<string, unknown>).sentierId ??
            (p as Record<string, unknown>).id ??
            "",
        )
      : String(p),
  );
  if (ids.includes(ID_S4)) return true;
  const t = normaliser(texteAgrege(trajet));
  return t.includes("roche") || t.includes(ID_PARCOURS_RE);
}

/**
 * Contrôle hors API : départ 07h00 → S2 disponible (pluie 2 ≤ 10).
 * Prouve que 07h00 serait praticable mais ne doit pas être proposé.
 */
function controlerDisponibilite07hSansApi(): void {
  const evaluation = evaluerRegles(
    gelerProfond({
      criteres: Object.freeze([
        gelerProfond({
          id: ID_REGLE,
          sensibilite: NOM_REGLE,
          donnee: "pluiePassage",
          agregation: "valeur_a_heure_passage",
          operateur: ">",
          seuil: SEUIL_PLUIE_MMH,
          unite: "mm/h",
          zoneId: ID_Z_S2,
          valideALaRecette: true,
        }),
      ]),
      contexte: gelerProfond({
        sentierId: ID_S2,
        zoneId: ID_Z_S2,
        sensPassage: SENS_PASSAGE_ALLER,
        heurePassage: new Date(DEPART_07H),
        heurePassageEstimable: true,
        debutPassage: new Date(DEPART_07H),
        finPassage: new Date(iso(8)),
        heurePrevision: new Date(DEPART_07H),
        observations: gelerProfond({
          [ID_Z_S2]: gelerProfond({ pluiePassage: PLUIE_FAIBLE }),
        }),
        ageMaxPrevisionsHeures: 24,
        instant: new Date(HORLOGE_ISO),
      }),
    }) as unknown as Parameters<typeof evaluerRegles>[0],
  );

  const resultat = evaluerEtatSentier(
    gelerProfond({
      sentierId: ID_S2,
      sentier: gelerProfond({
        id: ID_S2,
        dansPanelPilote: true,
        zoneId: ID_Z_S2,
      }),
      informationsEtat: Object.freeze([
        gelerProfond({
          etat: ETAT_SENTIER_OUVERT,
          recueLe: RECEPTION_ISO,
          aJour: true,
        }),
      ]),
      forcage: null,
      passages: Object.freeze([
        gelerProfond({
          sens: SENS_PASSAGE_ALLER,
          debut: DEPART_07H,
          fin: iso(8),
          heurePrevision: DEPART_07H,
        }),
      ]),
      evaluationRegles: evaluation,
      ageMaxHeures: 24,
      instant: new Date(HORLOGE_ISO),
    }),
  );

  const etat = normaliserEtat(
    (resultat as Record<string, unknown>).etat ??
      (resultat as Record<string, unknown>).etatSentier,
  );
  expect(etat, "contrôle 07h00 hors API : S2 disponible (2 ≤ 10 mm/h)").toBe(
    "ouvert",
  );
  expect(etat).not.toBe("desactive");
}

async function rechercherEtConseille(client: ClientTest): Promise<{
  corps: unknown;
  choisi: Record<string, unknown>;
  conseille: Record<string, unknown> | null;
}> {
  const r = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteresRecherche09h()),
  });
  expect(r.statut).toBe(200);

  let corps = r.corps;
  const choisi = extraireTrajetChoisi(corps);
  let conseille = extraireTrajetConseille(corps);

  if (conseille == null && !messageAucunConseille(corps)) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteresRecherche09h(),
        trajetChoisi: choisi,
      }),
    });
    if (tc.statut === 200 && tc.corps != null) {
      corps = tc.corps;
      conseille = extraireTrajetConseille(tc.corps);
    }
  }

  // Explications éventuelles (textes types, IA désactivée)
  const expl = await lireJson(client, "/api/trail/explication", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...criteresRecherche09h(),
      trajetChoisi: choisi,
      trajetConseille: conseille,
    }),
  });
  if (expl.statut === 200 && expl.corps != null) {
    const fusion = gelerProfond({
      ...(corps as object),
      explication: expl.corps,
    });
    return { corps: fusion, choisi, conseille };
  }

  return { corps, choisi, conseille };
}

describe("CASE-TRAIL-32 — aucun autre horaire de départ proposé", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_32_aucun_autre_horaire_propose", async () => {
    // Contrôle hors API : 07h00 rendrait S2 disponible (revue CASE)
    controlerDisponibilite07hSansApi();

    expect(PLUIE_FORTE).toBeGreaterThan(SEUIL_PLUIE_MMH);
    expect(PLUIE_FAIBLE).toBeLessThanOrEqual(SEUIL_PLUIE_MMH);

    contexte = await demarrerContexte();
    const client = await connecter(contexte.adresse);

    // ------------------------------------------------------------------
    // Essai 1 — avec trajet conseillé (Roche Écrite ouverte)
    // ------------------------------------------------------------------
    await preparerEtats(contexte, ETAT_SENTIER_OUVERT);
    const essai1 = await rechercherEtConseille(client);

    const infoS2_1 = infoSentier(essai1.choisi, ID_S2);
    expect(infoS2_1, "essai 1 : S2 présent").toBeTruthy();
    expect(
      normaliserEtat(
        infoS2_1!.etat ?? infoS2_1!.etatSentier ?? infoS2_1!.statut,
      ),
      "essai 1 : S2 désactivé",
    ).toBe("desactive");

    expect(essai1.conseille, "essai 1 : trajet conseillé").toBeTruthy();
    expect(estRocheEcrite(essai1.conseille!)).toBe(true);

    const depChoisi1 = heureDepartDuTrajet(essai1.choisi);
    const depConseille1 = heureDepartDuTrajet(essai1.conseille!);
    if (depChoisi1 != null) {
      expect(
        contientHeure09(depChoisi1),
        "essai 1 : trajet choisi part à 09h00",
      ).toBe(true);
    }
    if (depConseille1 != null) {
      expect(
        contientHeure09(depConseille1),
        "essai 1 : trajet conseillé part à 09h00",
      ).toBe(true);
    }

    const horaires1 = detecteAutreHorairePropose(essai1.corps);
    expect(
      horaires1.autreHeure,
      `essai 1 : aucune autre heure proposée (${horaires1.detail})`,
    ).toBe(false);
    expect(
      horaires1.conseilTemporel,
      "essai 1 : aucun conseil de partir plus tôt/tard",
    ).toBe(false);

    // ------------------------------------------------------------------
    // Essai 2 — sans trajet conseillé (Roche Écrite fermée)
    // ------------------------------------------------------------------
    await preparerEtats(contexte, ETAT_SENTIER_FERME);
    const essai2 = await rechercherEtConseille(client);

    const infoS2_2 = infoSentier(essai2.choisi, ID_S2);
    expect(infoS2_2, "essai 2 : S2 présent").toBeTruthy();
    expect(
      normaliserEtat(
        infoS2_2!.etat ?? infoS2_2!.etatSentier ?? infoS2_2!.statut,
      ),
      "essai 2 : S2 désactivé",
    ).toBe("desactive");

    expect(essai2.conseille, "essai 2 : aucun trajet conseillé").toBeNull();
    expect(
      messageAucunConseille(essai2.corps),
      "essai 2 : message aucun trajet conseillé disponible",
    ).toBe(true);

    const depChoisi2 = heureDepartDuTrajet(essai2.choisi);
    if (depChoisi2 != null) {
      expect(
        contientHeure09(depChoisi2),
        "essai 2 : trajet choisi part à 09h00",
      ).toBe(true);
    }

    const horaires2 = detecteAutreHorairePropose(essai2.corps);
    expect(
      horaires2.autreHeure,
      `essai 2 : aucune autre heure proposée (${horaires2.detail})`,
    ).toBe(false);
    expect(
      horaires2.conseilTemporel,
      "essai 2 : aucun conseil de partir plus tôt/tard",
    ).toBe(false);
  });
});
