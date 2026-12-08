/**
 * CASE-TRAIL-71 — Nouvelle heure choisie : tous les résultats recalculés
 * (SPEC-TRAIL-07 cas limite 5 ; REQ-008, R-03, R-04).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011) : `creerApplication` + `Horloge` injectée +
 * `SourceSimulee` + `db-test` ; TZ=UTC. Horloge figée 06h00 pour les
 * trois recherches — revue CASE.
 *
 * Frontière : horaire proposé → TRAIL-32 ; heure passée → TRAIL-04 ;
 * formulaire → TRAIL-01 ; ajustement sentier → TRAIL-09 ; eau/temp →
 * CALC-10 ; GPX → GPX-04 ; écran hors portée.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001/008/013 (`signature-server-fondations.md`)
 * - Recherche SRV-SVC-027 ; trajet conseillé SRV-SVC-029 ;
 *   collecte SRV-SVC-021 ; assessment SRV-SVC-025
 *   (`signature-server-services.md`)
 * - `POST /api/trail/recherche` | `trajet-conseille` | `explication`
 *   ← SRV-CTL-004 (`signature-server-controllers.md`)
 * - `ETAT_SENTIER_*`, `TYPE_SORTIE_ALLER_SIMPLE`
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

/** Horloge injectée : 15/01/2027 06h00 — figée pour les 3 recherches. */
const HORLOGE_ISO = `${JOUR}T06:00:00.000${FUSEAU}`;
const HORLOGE_UTC = "2027-01-15T02:00:00.000Z";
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
const ID_A = uuidTest("trail71-j-a");
const ID_B = uuidTest("trail71-j-b");
const ID_RE_A = uuidTest("trail71-j-re-a");
const ID_RE_B = uuidTest("trail71-j-re-b");
const ID_PN_A = uuidTest("trail71-j-pn-a");
const ID_PN_B = uuidTest("trail71-j-pn-b");

const ID_S2 = uuidTest("trail71-sentier-s2");
const ID_S4 = uuidTest("trail71-sentier-s4");
const ID_S5 = uuidTest("trail71-sentier-s5");

const ID_PARCOURS_LPM = uuidTest("trail71-parcours-lpm");
const ID_PARCOURS_RE = uuidTest("trail71-parcours-re");
const ID_PARCOURS_PN = uuidTest("trail71-parcours-pn");
const NOM_LPM = "La Possession → Mafate";
const NOM_ROCHE_ECRITE = "Roche Écrite";
const NOM_PN = "Piton des Neiges";

const ID_REGLE = uuidTest("trail71-regle-pluie-forte-s2");
const NOM_REGLE = "pluie forte";
const SEUIL_PLUIE_MMH = 10;
/** Données CASE : 1 mm/h avant 09h ; 12 mm/h de 09h à 11h59. */
const PLUIE_FAIBLE = 1;
const PLUIE_FORTE = 12;

const LONGUEUR_S2_M = 5_000;
const LONGUEUR_S4_M = 6_000;
const LONGUEUR_S5_M = 6_000;
const DENIVELE_ACCEPTE = 500;

const VERDICT_FAVORABLE = "favorable";
const VERDICT_A_RISQUE = "a_risque";
const LIBELLE_VESTE = "veste de pluie";

const LAT = -21.1;
const LON_A = 55.3;
const LON_B = 55.35;
const LON_RE_A = 55.5;
const LON_RE_B = 55.55;
const LON_PN_A = 55.6;
const LON_PN_B = 55.65;
const ALT_M = 100;

const COMPTE = Object.freeze({
  identifiant: "utilisateur.trail71@exemple.re",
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

type SnapshotMetier = {
  readonly passageDebut: string | null;
  readonly passageFin: string | null;
  readonly pluieMmH: number | null;
  readonly etatS2: string;
  readonly verdict: string;
  readonly explicationPluieForte: boolean;
  readonly vestePluie: boolean;
  readonly conseilleRoche: boolean;
  readonly heureDepartUtilisateur: string;
};

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur);
}

function iso(h: number, m = 0): string {
  return `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`;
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
    SESSION_SECRET: "secret-trail71-valide-pour-tests",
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
 * Pluie S2 : 1 mm/h avant 09h, 12 mm/h de 09h à 11h59.
 * Zone RE : 1 mm/h toute la journée — Données CASE.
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
        ventKmh: 5,
        rafalesKmh: 10,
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
    ["src-etat-trail71"],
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

  // Règle « pluie forte » sur S2 — Données CASE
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
  expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBeTruthy();

  const horloge = creerHorloge(HORLOGE_ISO);
  const sourcePrevisions = creerSource("open-meteo-forecast", "previsions");
  const sourceEtat = creerSource("src-etat-trail71", "etat_sentiers");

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
      // Vitesse 5 km/h = VMA 10 × 50 % — Données CASE
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
      // Veste de pluie au-delà de 10 mm/h
      "equipement.veste_pluie.seuil_pluie_mmh": SEUIL_PLUIE_MMH,
      "ia.active": false,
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

  const finHistMs = new Date(`${JOUR}T06:00:00.000${FUSEAU}`).getTime();
  for (let k = 1; k <= 48; k += 1) {
    const creneauIso = new Date(finHistMs - k * 3_600_000).toISOString();
    await dependances.accesBdd.query(
      `INSERT INTO historique_pluie (zone_id, creneau, hauteur, source, maj_le)
       VALUES ($1, $2::timestamptz, 0, 'open-meteo-forecast', $3::timestamptz)
       ON CONFLICT (zone_id, creneau) DO NOTHING`,
      [ID_Z_S2, creneauIso, RECEPTION_ISO],
    );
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
      // VMA profil 10 km/h — Données CASE
      profil: gelerProfond({ vmaKmh: 10 }),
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

  // Profil VMA si l'inscription ne l'a pas pris
  await client.fetch("/api/profil", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ vmaKmh: 10 }),
  });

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

/** Données externes inchangées pendant le test (revue CASE). */
async function preparerDonneesExternes(ctx: Contexte): Promise<void> {
  ctx.horloge.fixer(HORLOGE_ISO);

  const etats: Array<[string, string]> = [
    [ID_S2, ETAT_SENTIER_OUVERT],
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
  ctx.horloge.fixer(HORLOGE_ISO);
}

function criteresRecherche(heureDepart: string): Record<string, unknown> {
  return gelerProfond({
    depart: ID_A,
    arrivee: ID_B,
    departId: ID_A,
    arriveeId: ID_B,
    heureDepart,
    // Toujours indiquée comme modifiée par l'utilisateur (revue CASE)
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

function extraireTrajetChoisi(corps: unknown): Record<string, unknown> {
  const o = corps as Record<string, unknown>;
  const c =
    o.trajetChoisi ??
    o.itineraire ??
    (o.resultat as Record<string, unknown> | undefined)?.trajetChoisi;
  expect(c, "trajet choisi").toBeTruthy();
  return c as Record<string, unknown>;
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

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
): Record<string, unknown> | null {
  const fusion: Record<string, unknown> = {};
  let trouve = false;
  const listes = [
    trajet.etatsSentiers,
    trajet.troncons,
    trajet.passages,
    trajet.sentiers,
  ];
  for (const liste of listes) {
    if (!Array.isArray(liste)) continue;
    for (const item of liste) {
      if (item == null || typeof item !== "object") continue;
      const o = item as Record<string, unknown>;
      const id = enTexte(o.sentierId ?? o.sentier ?? o.id ?? "");
      if (id === sentierId) {
        Object.assign(fusion, o);
        trouve = true;
      }
    }
  }
  return trouve ? fusion : null;
}

function normaliserEtat(valeur: unknown): string {
  if (valeur !== null && typeof valeur === "object" && "etat" in valeur) {
    return normaliserEtat((valeur as Record<string, unknown>).etat);
  }
  const t = normaliser(enTexte(valeur ?? ""));
  if (t.includes("desactiv") || t.includes("regle")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert")) return "ouvert";
  if (valeur === ETAT_SENTIER_DESACTIVE) return "desactive";
  if (valeur === ETAT_SENTIER_OUVERT) return "ouvert";
  if (valeur === ETAT_SENTIER_FERME) return "ferme";
  return t;
}

function lireVerdict(corps: unknown, trajet: Record<string, unknown>): string {
  const o = corps as Record<string, unknown>;
  const brut =
    trajet.verdict ??
    (trajet.resultats as Record<string, unknown> | undefined)?.verdict ??
    (o.resultats as Record<string, unknown> | undefined)?.verdict ??
    o.verdict;
  const v =
    brut !== null && typeof brut === "object" && "valeur" in brut
      ? (brut as Record<string, unknown>).valeur
      : brut;
  return normaliser(enTexte(v ?? ""));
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

function pluieDuPassage(
  info: Record<string, unknown>,
  corps: unknown,
): number | null {
  const candidats = [
    info.pluieMm,
    info.pluieMmH,
    info.pluiePassage,
    info.precipitationMmH,
    (info.meteo as Record<string, unknown> | undefined)?.pluieMm,
    (info.meteo as Record<string, unknown> | undefined)?.pluieMmH,
    (info.meteoAuPassage as Record<string, unknown> | undefined)?.pluieMm,
    (info.meteoAuPassage as Record<string, unknown> | undefined)?.pluieMmH,
  ];
  for (const c of candidats) {
    if (typeof c === "number") return c;
  }
  const texte = normaliser(texteAgrege(info) + " " + texteAgrege(corps));
  const m = texte.match(/(\d+(?:[.,]\d+)?)\s*mm/);
  if (m) return Number(m[1]!.replace(",", "."));
  return null;
}

function heuresPassage(info: Record<string, unknown>): {
  debut: string | null;
  fin: string | null;
} {
  const debut =
    info.debut != null
      ? enTexte(info.debut)
      : info.heureDebut != null
        ? enTexte(info.heureDebut)
        : info.heurePassage != null
          ? enTexte(info.heurePassage)
          : null;
  let fin =
    info.fin != null
      ? enTexte(info.fin)
      : info.heureFin != null
        ? enTexte(info.heureFin)
        : null;
  if (
    fin === null &&
    debut !== null &&
    typeof info.dureeMinutes === "number" &&
    Number.isFinite(info.dureeMinutes)
  ) {
    const ms = Date.parse(debut) + info.dureeMinutes * 60_000 + 4 * 3_600_000;
    if (Number.isFinite(ms)) {
      fin = new Date(ms).toISOString().replace(/Z$/, "+04:00");
    }
  }
  return { debut, fin };
}

function contientHeure(texte: string, h: number): boolean {
  const t = normaliser(texte);
  const hh = String(h).padStart(2, "0");
  return (
    t.includes(`${hh}:00`) || t.includes(`${hh}h00`) || t.includes(`t${hh}:00`)
  );
}

function aVestePluie(corps: unknown): boolean {
  const o = corps as Record<string, unknown>;
  const choisi = o.trajetChoisi as Record<string, unknown> | undefined;
  const sources = [
    o.equipement,
    o.equipements,
    (o.resultats as Record<string, unknown> | undefined)?.equipement,
    choisi?.equipement,
    (choisi?.resultats as Record<string, unknown> | undefined)?.equipement,
  ];
  const texte = normaliser(sources.map((s) => texteAgrege(s)).join(" "));
  return (
    (texte.includes("veste") && texte.includes("pluie")) ||
    texte.includes(normaliser(LIBELLE_VESTE))
  );
}

function explicationMentionnePluieForte(corps: unknown): boolean {
  const o = corps as Record<string, unknown>;
  const texte = normaliser(
    texteAgrege(o.explication) +
      " " +
      texteAgrege(o.explications) +
      " " +
      texteAgrege(
        (o.resultats as Record<string, unknown> | undefined)?.explication,
      ) +
      " " +
      texteAgrege(o.criteresEnCause) +
      " " +
      texteAgrege(o),
  );
  return (
    texte.includes(normaliser(NOM_REGLE)) ||
    (texte.includes("pluie") && texte.includes("forte") && texte.includes("s2"))
  );
}

/**
 * Recherche + éventuels appels conseillé / explication
 * (revue CASE : refaits après chaque recherche).
 */
async function rechercherComplet(
  client: ClientTest,
  heureDepart: string,
): Promise<{
  corps: unknown;
  choisi: Record<string, unknown>;
  conseille: Record<string, unknown> | null;
  snapshot: SnapshotMetier;
}> {
  const criteres = criteresRecherche(heureDepart);
  const r = await lireJson(client, "/api/trail/recherche", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(criteres),
  });
  expect(r.statut, `recherche ${heureDepart}`).toBe(200);

  let corps: unknown = r.corps;
  const choisi = extraireTrajetChoisi(corps);
  let conseille = extraireTrajetConseille(corps);

  if (conseille == null) {
    const tc = await lireJson(client, "/api/trail/trajet-conseille", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...criteres,
        trajetChoisi: choisi,
      }),
    });
    if (tc.statut === 200 && tc.corps != null) {
      const c2 = extraireTrajetConseille(tc.corps);
      if (c2 != null) {
        conseille = c2;
        corps = gelerProfond({
          ...(corps as object),
          trajetConseille: c2,
        });
      } else if (
        tc.corps != null &&
        typeof tc.corps === "object" &&
        idsSentiersDuCorps(tc.corps).includes(ID_S4)
      ) {
        conseille = tc.corps as Record<string, unknown>;
        corps = gelerProfond({
          ...(corps as object),
          trajetConseille: conseille,
        });
      }
    }
  }

  const expl = await lireJson(client, "/api/trail/explication", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...criteres,
      trajetChoisi: choisi,
      trajetConseille: conseille,
    }),
  });
  if (expl.statut === 200 && expl.corps != null) {
    corps = gelerProfond({
      ...(corps as object),
      explication: expl.corps,
    });
  }

  const infoS2 = infoSentier(choisi, ID_S2);
  expect(infoS2, "S2 dans le trajet choisi").toBeTruthy();
  const heures = heuresPassage(infoS2!);
  const etat = normaliserEtat(
    infoS2!.etat ??
      infoS2!.etatSentier ??
      infoS2!.etatAffiche ??
      infoS2!.statut,
  );
  const verdict = lireVerdict(corps, choisi);
  const pluie = pluieDuPassage(infoS2!, corps);

  const snapshot: SnapshotMetier = gelerProfond({
    passageDebut: heures.debut,
    passageFin: heures.fin,
    pluieMmH: pluie,
    etatS2: etat,
    verdict,
    explicationPluieForte: explicationMentionnePluieForte(corps),
    vestePluie: aVestePluie(corps),
    conseilleRoche: conseille != null && estRocheEcrite(conseille),
    heureDepartUtilisateur: heureDepart,
  });

  return { corps, choisi, conseille, snapshot };
}

function assertSnapshot09h(
  s: SnapshotMetier,
  conseille: Record<string, unknown> | null,
  label: string,
): void {
  // Passage 09h00–10h00
  if (s.passageDebut != null) {
    expect(
      contientHeure(s.passageDebut, 9),
      `${label} : début passage 09h`,
    ).toBe(true);
  }
  if (s.passageFin != null) {
    expect(contientHeure(s.passageFin, 10), `${label} : fin passage 10h`).toBe(
      true,
    );
  }
  expect(s.pluieMmH, `${label} : pluie 12 mm/h`).toBe(PLUIE_FORTE);
  expect(s.etatS2, `${label} : S2 désactivé`).toBe("desactive");
  expect(s.verdict, `${label} : verdict à risque`).toBe(VERDICT_A_RISQUE);
  expect(s.explicationPluieForte, `${label} : explication pluie forte`).toBe(
    true,
  );
  expect(s.vestePluie, `${label} : veste de pluie`).toBe(true);
  expect(s.conseilleRoche, `${label} : Roche Écrite conseillée`).toBe(true);
  expect(conseille).toBeTruthy();
  // Trajet conseillé part à 09h00 (heure choisie)
  const dep = enTexte(
    conseille!.heureDepart ??
      conseille!.debut ??
      (conseille!.passages as Record<string, unknown>[] | undefined)?.[0]
        ?.debut ??
      "",
  );
  if (dep.length > 0) {
    expect(contientHeure(dep, 9), `${label} : conseillé départ 09h00`).toBe(
      true,
    );
  }
}

function assertSnapshot07h(s: SnapshotMetier, label: string): void {
  if (s.passageDebut != null) {
    expect(
      contientHeure(s.passageDebut, 7),
      `${label} : début passage 07h`,
    ).toBe(true);
  }
  if (s.passageFin != null) {
    expect(contientHeure(s.passageFin, 8), `${label} : fin passage 08h`).toBe(
      true,
    );
  }
  expect(s.pluieMmH, `${label} : pluie 1 mm/h`).toBe(PLUIE_FAIBLE);
  expect(s.etatS2, `${label} : S2 ouvert`).toBe("ouvert");
  expect(s.verdict, `${label} : verdict favorable`).toBe(VERDICT_FAVORABLE);
  expect(s.explicationPluieForte, `${label} : pas de pluie forte`).toBe(false);
  expect(s.vestePluie, `${label} : pas de veste`).toBe(false);
  expect(s.conseilleRoche, `${label} : aucun conseillé`).toBe(false);
}

/** Compare snapshots métier (hors éléments techniques de réponse). */
function snapshotsIdentiques(a: SnapshotMetier, b: SnapshotMetier): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

describe("CASE-TRAIL-71 — résultats recalculés pour la nouvelle heure", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_71_resultats_recalcules_pour_la_nouvelle_heure", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(new Date(HORLOGE_ISO).toISOString()).toBe(HORLOGE_UTC);
    expect(PLUIE_FORTE).toBeGreaterThan(SEUIL_PLUIE_MMH);
    expect(PLUIE_FAIBLE).toBeLessThanOrEqual(SEUIL_PLUIE_MMH);
    // Durée passage = 5 km ÷ 5 km/h = 1 h
    expect(LONGUEUR_S2_M / 1000 / 5).toBe(1);

    contexte = await demarrerContexte();
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);

    const client = await connecter(contexte.adresse);
    await preparerDonneesExternes(contexte);

    // ——— Recherche 1 : départ 09h00 ———
    const r1 = await rechercherComplet(client, DEPART_09H);
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);
    expect(idsSentiersDuCorps(r1.choisi)).toContain(ID_S2);
    assertSnapshot09h(r1.snapshot, r1.conseille, "recherche 1");

    // ——— Recherche 2 : départ 07h00 (seule l'heure change) ———
    const r2 = await rechercherComplet(client, DEPART_07H);
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);
    expect(idsSentiersDuCorps(r2.choisi)).toContain(ID_S2);
    assertSnapshot07h(r2.snapshot, "recherche 2");
    expect(r2.conseille, "recherche 2 : aucun trajet conseillé").toBeNull();

    // Les 7 résultats diffèrent entre 09h et 07h
    expect(r1.snapshot.passageDebut).not.toBe(r2.snapshot.passageDebut);
    expect(r1.snapshot.pluieMmH).not.toBe(r2.snapshot.pluieMmH);
    expect(r1.snapshot.etatS2).not.toBe(r2.snapshot.etatS2);
    expect(r1.snapshot.verdict).not.toBe(r2.snapshot.verdict);
    expect(r1.snapshot.explicationPluieForte).not.toBe(
      r2.snapshot.explicationPluieForte,
    );
    expect(r1.snapshot.vestePluie).not.toBe(r2.snapshot.vestePluie);
    expect(r1.snapshot.conseilleRoche).not.toBe(r2.snapshot.conseilleRoche);

    // ——— Recherche 3 : départ 09h00 de nouveau ———
    const r3 = await rechercherComplet(client, DEPART_09H);
    expect(contexte.horloge.maintenant().toISOString()).toBe(HORLOGE_UTC);
    expect(idsSentiersDuCorps(r3.choisi)).toContain(ID_S2);
    assertSnapshot09h(r3.snapshot, r3.conseille, "recherche 3");

    // Identique à la première (hors éléments techniques)
    expect(
      snapshotsIdentiques(r1.snapshot, r3.snapshot),
      "recherche 3 ≡ recherche 1",
    ).toBe(true);

    // Trajets conseillés : 1, 0, 1
    expect(r1.snapshot.conseilleRoche).toBe(true);
    expect(r2.snapshot.conseilleRoche).toBe(false);
    expect(r3.snapshot.conseilleRoche).toBe(true);

    // Chaque départ utilisé = celui choisi par l'utilisateur
    expect(r1.snapshot.heureDepartUtilisateur).toBe(DEPART_09H);
    expect(r2.snapshot.heureDepartUtilisateur).toBe(DEPART_07H);
    expect(r3.snapshot.heureDepartUtilisateur).toBe(DEPART_09H);
  });
});
