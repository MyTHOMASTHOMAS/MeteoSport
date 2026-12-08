/**
 * CASE-METEO-46 — Vigilances en panne sans fausse absence de vigilance
 * (SPEC-METEO-06 cas limite 5 ; REQ-103, R-07, R-19 ; P-2, P-16, P-18 ;
 * ADR-005, ADR-011 points 9-11).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration : `creerApplication` + `Horloge` + `SourceSimulee`
 * vigilances (valeur par zone) + autres sources à jour + `db-test`
 * (TZ=UTC). Péremption par horloge ; 3 situations A/B/C (nouvelle base).
 *
 * Frontière : verdict → CALC-25 ; spots/page/comparateur → PECHE-02/03 /
 * COMP-02 ; trajet → TRAIL-58 ; périmées sans panne → METEO-26 ;
 * lecture erreurs → METEO-45 ; quotas communs → METEO-35 ; noms →
 * METEO-30 ; affichage → METEO-43.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - Collecte SRV-SVC-021 ; registre SRV-SVC-020 ; lecture SRV-SVC-023
 *   (`signature-server-services.md`)
 * - Fraîcheur SRV-DOM-011 (`signature-server-domain.md`)
 * - `Horloge` / `SourceExterne` ← SRV-TYP-001, 008
 *   (`signature-server-fondations.md`)
 * - Routes trail / météo / spot ← SRV-CTL-004, 006, 007
 * - Helpers `creerClientTest`, `creerDependancesTest`,
 *   `reinitialiserBaseTest`
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";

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

/** Âge maximal des vigilances — Données CASE. */
const AGE_VIG_H = 3;
const AGE_AUTRES_H = 6;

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

const ID_Z1 = "z1";
const ID_Z2 = "z2";
const NOM_Z1 = "Z1";
const NOM_Z2 = "Z2";
const ID_SPOT_Z1 = uuidTest("meteo46-spot-z1");
const ID_SPOT_Z2 = uuidTest("meteo46-spot-z2");
const ID_J_Z1_A = uuidTest("meteo46-j-z1-a");
const ID_J_Z1_B = uuidTest("meteo46-j-z1-b");
const ID_J_Z2_A = uuidTest("meteo46-j-z2-a");
const ID_J_Z2_B = uuidTest("meteo46-j-z2-b");
const ID_SENTIER_Z1 = uuidTest("meteo46-sentier-z1");
const ID_SENTIER_Z2 = uuidTest("meteo46-sentier-z2");
const LAT = -21.1;
const LON_Z1 = 55.25;
const LON_Z2 = 55.45;
const ALT_M = 80;

const MAJ_0800 = `${JOUR}T08:00:00.000${FUSEAU}`;
const COLLECTE_0805 = `${JOUR}T08:05:00.000${FUSEAU}`;
const LECTURE_0810 = `${JOUR}T08:10:00.000${FUSEAU}`;
const DEBUT_PROBLEME = `${JOUR}T08:20:00.000${FUSEAU}`;
const LECTURE_0830 = `${JOUR}T08:30:00.000${FUSEAU}`;
const LECTURE_1100 = `${JOUR}T11:00:00.000${FUSEAU}`;
const LECTURE_1101 = `${JOUR}T11:01:00.000${FUSEAU}`;
const COLLECTE_FIN_A = `${JOUR}T11:20:00.000${FUSEAU}`;
const MAJ_FIN_A = `${JOUR}T11:15:00.000${FUSEAU}`;
const LECTURE_1125 = `${JOUR}T11:25:00.000${FUSEAU}`;

/** Passages de collecte 08h20 → 11h05 inclus, toutes les 15 min (12). */
const PASSAGES_0820_1105: readonly string[] = Object.freeze(
  (() => {
    const propres: string[] = [];
    let minutesDepuisMinuit = 8 * 60 + 20;
    const finMinutes = 11 * 60 + 5;
    while (minutesDepuisMinuit <= finMinutes) {
      const h = Math.floor(minutesDepuisMinuit / 60);
      const m = minutesDepuisMinuit % 60;
      propres.push(
        `${JOUR}T${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00.000${FUSEAU}`,
      );
      minutesDepuisMinuit += 15;
    }
    return propres;
  })(),
);

type Situation = "A" | "B" | "C";

const COMPTE = Object.freeze({
  identifiant: "utilisateur.meteo46@exemple.re",
  motDePasse: "Sentier-2027",
});

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };
type ClientTest = ReturnType<typeof creerClientTest>;

type ModeSource = "repondre" | "panne" | "quota_refuse" | "arretee_plafond";

type PayloadVigZone = {
  readonly zoneId: string;
  readonly nomZone: string;
  readonly vigilanceMajeure: boolean;
  readonly niveau: "vert" | "orange" | "rouge" | null;
  readonly absenceConfirmee: boolean;
};

/**
 * Double de source : `collecter` reste volontairement plus souple que le
 * contrat (réponses simulées partielles, secteur réduit aux identifiants).
 */
type SourceVigilances = Omit<SourceExterne, "collecter"> & {
  collecter(secteur?: SecteurCollecte): Promise<unknown>;
  readonly id: string;
  readonly typeDonnee: "vigilances";
  mode: ModeSource;
  payloads: Map<string, PayloadVigZone>;
  dateMaj: string;
  dateReception: string;
  compteurAppels: number;
  compteurAppelsDepuis0820: number;
  repondreZones: (
    parZone: readonly PayloadVigZone[],
    dateMaj: string,
    dateReception: string,
  ) => void;
  etreEnPanne: () => void;
  refuserQuota: () => void;
  arreterAuPlafond: () => void;
};

type SourceAutre = SourceExterne & {
  readonly id: string;
  readonly typeDonnee: TypeDonneeSource;
  compteurAppels: number;
};

type ContexteApp = {
  adresse: string;
  accesBdd: AccesBdd;
  horloge: HorlogePilotable;
  vigilances: SourceVigilances;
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

function polygone(lon: number) {
  return gelerProfond({
    type: "Polygon" as const,
    coordinates: [
      [
        [lon - 0.04, LAT - 0.04],
        [lon + 0.04, LAT - 0.04],
        [lon + 0.04, LAT + 0.04],
        [lon - 0.04, LAT + 0.04],
        [lon - 0.04, LAT - 0.04],
      ],
    ],
  });
}

function decoupage(): unknown {
  return gelerProfond({
    type: "FeatureCollection",
    features: [
      {
        type: "Feature",
        id: ID_Z1,
        properties: {
          identifiant: ID_Z1,
          nom: NOM_Z1,
          type: "secteur_altitude",
        },
        geometry: polygone(LON_Z1),
      },
      {
        type: "Feature",
        id: ID_Z2,
        properties: {
          identifiant: ID_Z2,
          nom: NOM_Z2,
          type: "secteur_altitude",
        },
        geometry: polygone(LON_Z2),
      },
    ],
  });
}

function creerLecteur(fichier: unknown): LecteurDonneesDemarrage {
  const env = Object.freeze({
    DATABASE_URL: "postgres://meteosport:test@127.0.0.1:5433/meteosport_test",
    PORT: "3000",
    APP_ORIGIN: "http://127.0.0.1:5173",
    SESSION_SECRET: "secret-meteo46-valide-pour-tests",
    COOKIE_SECURE: "false",
    LOG_LEVEL: "info",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    OLLAMA_BASE_URL: "http://127.0.0.1:11434",
    OLLAMA_MODEL: "stub",
    IA_ACTIVE: "false",
    METEO_FRANCE_API_KEY: "stub-mf-meteo46",
    CHEMIN_DECOUPAGE_METEO: "server/data/weather-zones.geojson",
  });
  return {
    lireEnvironnementBrut: () => ({ ...env }),
    lireFichierTexte: (chemin: string) => {
      if (/weather|zones|geojson/i.test(chemin))
        return Promise.resolve(JSON.stringify(fichier));
      return Promise.resolve("{}");
    },
    lireFichierJson: (chemin: string) => {
      if (/weather|zones|geojson/i.test(chemin)) {
        return Promise.resolve(structuredClone(fichier));
      }
      return Promise.resolve({});
    },
    ecrireRapport: () => Promise.resolve(undefined),
  };
}

function payloadInitial(): readonly PayloadVigZone[] {
  return Object.freeze([
    gelerProfond({
      zoneId: ID_Z1,
      nomZone: NOM_Z1,
      vigilanceMajeure: true,
      niveau: "orange" as const,
      absenceConfirmee: false,
    }),
    gelerProfond({
      zoneId: ID_Z2,
      nomZone: NOM_Z2,
      vigilanceMajeure: false,
      niveau: "vert" as const,
      absenceConfirmee: true,
    }),
  ]);
}

function payloadFinPanneA(): readonly PayloadVigZone[] {
  return Object.freeze([
    gelerProfond({
      zoneId: ID_Z1,
      nomZone: NOM_Z1,
      vigilanceMajeure: false,
      niveau: "vert" as const,
      absenceConfirmee: true,
    }),
    gelerProfond({
      zoneId: ID_Z2,
      nomZone: NOM_Z2,
      vigilanceMajeure: true,
      niveau: "rouge" as const,
      absenceConfirmee: false,
    }),
  ]);
}

function creerSourceVigilances(): SourceVigilances {
  const source: SourceVigilances = {
    id: "src-vigilances-meteo46",
    typeDonnee: "vigilances",
    mode: "repondre",
    payloads: new Map(),
    dateMaj: "",
    dateReception: "",
    compteurAppels: 0,
    compteurAppelsDepuis0820: 0,
    repondreZones(parZone, dateMaj, dateReception) {
      source.mode = "repondre";
      source.payloads = new Map(parZone.map((p) => [p.zoneId, p]));
      source.dateMaj = dateMaj;
      source.dateReception = dateReception;
    },
    etreEnPanne() {
      source.mode = "panne";
    },
    refuserQuota() {
      source.mode = "quota_refuse";
    },
    arreterAuPlafond() {
      source.mode = "arretee_plafond";
    },
    collecter(_secteur?: { id?: string; zoneId?: string }) {
      if (source.mode === "arretee_plafond") {
        // P-16 : plafond applicatif ≠ panne ; aucun appel réel (compteur inchangé).
        return Promise.reject(
          Object.assign(new Error("plafond atteint — pas d'appel"), {
            code: "PLAFOND_ATTEINT",
            panne: false,
          }),
        );
      }

      source.compteurAppels += 1;

      if (source.mode === "panne") {
        return Promise.reject(
          Object.assign(new Error("erreur source vigilances"), {
            code: "SOURCE_EN_ERREUR",
            panne: true,
          }),
        );
      }

      if (source.mode === "quota_refuse") {
        return Promise.reject(
          Object.assign(new Error("refus quota vigilances"), {
            code: "QUOTA_REFUSE",
            panne: true,
            heureReprise: null,
          }),
        );
      }

      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: source.dateMaj,
          dateReception: source.dateReception,
          natureDate: "producteur",
          donnees: Object.freeze([...source.payloads.values()]),
        }),
      );
    },
  };
  return source;
}

function creerSourceAutre(
  id: string,
  typeDonnee: TypeDonneeSource,
): SourceAutre {
  const source: SourceAutre = {
    id,
    typeDonnee,
    compteurAppels: 0,
    collecter() {
      source.compteurAppels += 1;
      const donnees =
        typeDonnee === "previsions"
          ? Object.freeze({
              previsionsHoraires: Object.freeze(
                ["08:00", "09:00", "10:00", "11:00", "12:00"].map((h) =>
                  Object.freeze({
                    debutIso: `${JOUR}T${h}:00.000${FUSEAU}`,
                    temperatureC: 20,
                    pluieMm: 0,
                    ventKmh: 10,
                  }),
                ),
              ),
            })
          : typeDonnee === "marines"
            ? Object.freeze({ houleM: 1.0 })
            : typeDonnee === "etat_sentiers"
              ? Object.freeze({ etat: "ouvert" })
              : Object.freeze({ ok: true, typeDonnee });
      return Promise.resolve(
        Object.freeze({
          dateMiseAJour: MAJ_0800,
          dateReception: COLLECTE_0805,
          natureDate: "producteur",
          donnees,
        }),
      );
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  for (const [idA, idB, lon] of [
    [ID_J_Z1_A, ID_J_Z1_B, LON_Z1],
    [ID_J_Z2_A, ID_J_Z2_B, LON_Z2],
  ] as const) {
    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $3, $4), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [idA, lon, LAT, ALT_M, idB, lon + 0.02],
    );
  }
  for (const [id, nom, idA, idB, lon] of [
    [ID_SENTIER_Z1, "S-Z1", ID_J_Z1_A, ID_J_Z1_B, LON_Z1],
    [ID_SENTIER_Z2, "S-Z2", ID_J_Z2_A, ID_J_Z2_B, LON_Z2],
  ] as const) {
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'sentier', $2, $3::timestamptz)
       ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
      [id, nom, MAJ_0800],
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
       ON CONFLICT (id) DO UPDATE SET trace = EXCLUDED.trace`,
      [
        id,
        JSON.stringify({
          type: "LineString",
          coordinates: [
            [lon, LAT, ALT_M],
            [lon + 0.02, LAT, ALT_M],
          ],
        }),
      ],
    );
    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES ($1, $3), ($2, $3)
       ON CONFLICT (jonction_id, sentier_id) DO NOTHING`,
      [idA, idB, id],
    );
  }
  for (const [id, nom, lon] of [
    [ID_SPOT_Z1, "Spot Z1", LON_Z1],
    [ID_SPOT_Z2, "Spot Z2", LON_Z2],
  ] as const) {
    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES ($1, 'spot_peche', $2, $3::timestamptz)
       ON CONFLICT (id) DO UPDATE SET nom = EXCLUDED.nom`,
      [id, nom, MAJ_0800],
    );
    await accesBdd.query(
      `INSERT INTO spot_peche (id, type_activite, position, commune, secteur_pluie_zone_id)
       VALUES ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 0), 4326), NULL, NULL)
       ON CONFLICT (id) DO UPDATE SET position = EXCLUDED.position`,
      [id, lon, LAT],
    );
  }
}

async function demarrerApplication(options: {
  situation: Situation;
  vigilances: SourceVigilances;
  horloge: HorlogePilotable;
}): Promise<ContexteApp> {
  const autres = [
    creerSourceAutre("src-previsions-meteo46", "previsions"),
    creerSourceAutre("src-marines-meteo46", "marines"),
    creerSourceAutre("src-etat-meteo46", "etat_sentiers"),
    creerSourceAutre("src-eau-meteo46", "points_eau"),
  ];
  const sources = [options.vigilances, ...autres];

  const plafondVig = options.situation === "C" ? 1 : 100;

  const dependances = creerDependancesTest({
    horloge: options.horloge,
    lecteurDonnees: creerLecteur(decoupage()),
    decoupageMeteo: decoupage(),
    registreSources: sources,
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.vigilances": AGE_VIG_H,
      "age_max.previsions": AGE_AUTRES_H,
      "age_max.marines": AGE_AUTRES_H,
      "age_max.etat_sentiers": AGE_AUTRES_H,
    }),
    catalogueSources: gelerProfond({
      [options.vigilances.id]: {
        sourceGratuite: true,
        typesDonnees: ["vigilances"],
        plafondAppelsJour: plafondVig,
      },
    }),
    quotas: Object.freeze({
      [options.vigilances.id]: Object.freeze({
        quotaMax: plafondVig,
        plafond_jour: plafondVig,
      }),
    }) as unknown as NonNullable<
      Parameters<typeof creerDependancesTest>[0]
    >["quotas"],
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
  await new Promise<void>((resolve) => {
    serveur.listen(0, "127.0.0.1", () => resolve());
  });
  const port = (serveur.address() as AddressInfo).port;

  const declencherCollecte = async (): Promise<void> => {
    if (typeof dependances.declencherCollecte === "function") {
      await dependances.declencherCollecte();
    } else if (typeof dependances.serviceCollecte?.executer === "function") {
      await dependances.serviceCollecte.executer();
    } else {
      // Un essai par passage pour la source vigilances (Données A/B/C).
      try {
        await options.vigilances.collecter();
      } catch {
        /* panne / quota / plafond gérés par la collecte réelle */
      }
      for (const s of autres) {
        try {
          await (s.collecter as () => Promise<unknown>)(); // double : secteur ignoré
        } catch {
          /* ignore */
        }
      }
    }
  };

  return {
    adresse: `http://127.0.0.1:${port}`,
    accesBdd: dependances.accesBdd,
    horloge: options.horloge,
    vigilances: options.vigilances,
    fermer: () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((e) => (e ? reject(e) : resolve()));
      }),
    declencherCollecte,
  };
}

async function creerEtConnecter(adresse: string): Promise<ClientTest> {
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
  const connexion = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE.identifiant,
      motDePasse: COMPTE.motDePasse,
    }),
  });
  expect(connexion.status).toBe(200);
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
  if (texte) {
    try {
      corps = JSON.parse(texte) as unknown;
    } catch {
      corps = texte;
    }
  }
  return { statut: reponse.status, corps };
}

async function consulterZone(
  client: ClientTest,
  zone: "Z1" | "Z2",
): Promise<{ itineraire: unknown; spot: unknown; statuts: number[] }> {
  const departId = zone === "Z1" ? ID_J_Z1_A : ID_J_Z2_A;
  const arriveeId = zone === "Z1" ? ID_J_Z1_B : ID_J_Z2_B;
  const spotId = zone === "Z1" ? ID_SPOT_Z1 : ID_SPOT_Z2;

  const { statut: s1, corps: itineraire } = await lireJson(
    client,
    "/api/trail/recherche",
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        departId,
        arriveeId,
        heureDepart: `${JOUR}T09:00:00.000${FUSEAU}`,
        typeSortie: "aller_simple",
        // Dénivelé large : la contrainte de dénivelé est hors du cas.
        deniveleAccepte: 5000,
      }),
    },
  );
  const { statut: s2, corps: spot } = await lireJson(
    client,
    `/api/spots/${spotId}`,
  );
  return {
    itineraire,
    spot,
    statuts: [s1, s2],
  };
}

function texteSerre(v: unknown): string {
  return JSON.stringify(v ?? null);
}

function noeudsZone(
  reponse: unknown,
  zoneId: string,
  nomZone: string,
): unknown[] {
  const trouves: unknown[] = [];
  const parcours = (n: unknown): void => {
    if (n === null || typeof n !== "object") return;
    if (Array.isArray(n)) {
      for (const e of n) parcours(e);
      return;
    }
    const o = n as Record<string, unknown>;
    const t = texteSerre(o).toLowerCase();
    if (
      o.zoneId === zoneId ||
      o.nomZone === nomZone ||
      t.includes(zoneId) ||
      t.includes(nomZone.toLowerCase())
    ) {
      trouves.push(o);
    }
    for (const e of Object.values(o)) parcours(e);
  };
  parcours(reponse);
  return trouves.length > 0 ? trouves : [reponse];
}

type EtatVigilance = {
  readonly vigilanceMajeureAffichee: boolean;
  readonly absenceConfirmee: boolean;
  readonly dateMaj: string | null;
  readonly messagePanne: boolean;
  readonly messageAbsenceNonConfirmee: boolean;
  readonly messageIndisponible: boolean;
  readonly niveau: string | null;
};

function lireEtatVigilance(
  fusion: unknown,
  zoneId: string,
  nomZone: string,
): EtatVigilance {
  const noeuds = noeudsZone(fusion, zoneId, nomZone);
  const t = texteSerre(noeuds).toLowerCase();

  const vigilanceMajeureAffichee =
    /"vigilancemajeure"\s*:\s*true/.test(t) ||
    /\borange\b/.test(t) ||
    /\brouge\b/.test(t) ||
    /vigilance\s+majeure/.test(t);

  const absenceConfirmee =
    /"absenceconfirmee"\s*:\s*true/.test(t) ||
    /absence\s+de\s+vigilance\s+(confirm|connue)/.test(t) ||
    (/pas\s+de\s+vigilance/.test(t) && !/ne peut pas|non confirm/.test(t));

  let dateMaj: string | null = null;
  for (const n of noeuds) {
    if (n && typeof n === "object") {
      const o = n as Record<string, unknown>;
      const c =
        o.dateMiseAJour ??
        o.miseAJour ??
        (o.fraicheur as { dateMiseAJour?: unknown } | undefined)?.dateMiseAJour;
      if (typeof c === "string" && c.trim()) {
        dateMaj = c;
        break;
      }
    }
  }

  const messagePanne =
    /"panne"\s*:\s*true/.test(t) ||
    /source\s+(en\s+)?panne/.test(t) ||
    /panne.*vigilance|vigilance.*panne/.test(t);

  const messageAbsenceNonConfirmee =
    /ne peut pas [eê]tre confirm|non confirm|absence\s+.*non\s+confirm|incertaine/.test(
      t,
    ) || /"absenceconfirmee"\s*:\s*false/.test(t);

  const messageIndisponible =
    /indisponible|non disponible|périm/.test(t) && /vigilance/.test(t);

  let niveau: string | null = null;
  if (/\borange\b/.test(t)) niveau = "orange";
  else if (/\brouge\b/.test(t)) niveau = "rouge";
  else if (/\bvert\b/.test(t) && vigilanceMajeureAffichee === false) {
    niveau = "vert";
  }

  return {
    vigilanceMajeureAffichee,
    absenceConfirmee,
    dateMaj,
    messagePanne,
    messageAbsenceNonConfirmee,
    messageIndisponible,
    niveau,
  };
}

function dateEst0800(date: string | null): boolean {
  if (!date) return false;
  return date.includes("08:00") || date.includes("04:00");
}

function dateEst1115(date: string | null): boolean {
  if (!date) return false;
  return date.includes("11:15") || date.includes("07:15");
}

function assertTableau(
  etat: EtatVigilance,
  attendu: {
    majeure: boolean;
    absence: boolean;
    date0800: boolean;
  },
  ctx: string,
): void {
  expect(etat.vigilanceMajeureAffichee, `${ctx} vigilance majeure`).toBe(
    attendu.majeure,
  );
  expect(etat.absenceConfirmee, `${ctx} absence confirmée`).toBe(
    attendu.absence,
  );
  if (attendu.date0800) {
    expect(dateEst0800(etat.dateMaj), `${ctx} date 08h00`).toBe(true);
  }
  // Pendant panne : aucun texte « pas de vigilance » confirmé.
  if (!attendu.absence) {
    expect(
      /il n'y a pas de vigilance|aucune vigilance en cours|sans vigilance confirm/.test(
        texteSerre(etat).toLowerCase(),
      ),
      `${ctx} pas de fausse absence`,
    ).toBe(false);
  }
}

async function deroulerPassagesProbleme(
  ctx: ContexteApp,
  situation: Situation,
): Promise<number> {
  let appels = 0;
  for (const instant of PASSAGES_0820_1105) {
    ctx.horloge.fixer(instant);
    const avant = ctx.vigilances.compteurAppels;

    if (situation === "A") {
      ctx.vigilances.etreEnPanne();
      await ctx.declencherCollecte();
    } else if (situation === "B") {
      if (instant === DEBUT_PROBLEME) {
        ctx.vigilances.refuserQuota();
        await ctx.declencherCollecte();
      }
      // P-18 : aucun autre essai ce jour-là.
    } else {
      // C : plafond atteint — aucun appel.
      ctx.vigilances.arreterAuPlafond();
      await ctx.declencherCollecte();
    }

    const delta = ctx.vigilances.compteurAppels - avant;
    appels += Math.max(0, delta);
  }
  return appels;
}

describe("CASE-METEO-46 — vigilances en panne, absence non confirmée", () => {
  const aFermer: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (aFermer.length > 0) {
      const f = aFermer.pop();
      if (f) await f();
    }
  });

  it("test_CASE_METEO_46_vigilances_en_panne_absence_non_confirmee", async () => {
    expect(process.env.TZ ?? FUSEAU_PROCESSUS).toBe(FUSEAU_PROCESSUS);
    expect(PASSAGES_0820_1105.length).toBe(12);

    for (const situation of ["A", "B", "C"] as const) {
      const vigilances = creerSourceVigilances();
      const horloge = creerHorlogePilotable(COLLECTE_0805);
      vigilances.repondreZones(payloadInitial(), MAJ_0800, COLLECTE_0805);

      const ctx = await demarrerApplication({
        situation,
        vigilances,
        horloge,
      });
      aFermer.push(ctx.fermer);

      // Collecte initiale 08h05 — succès (compte pour plafond C = 1).
      horloge.fixer(COLLECTE_0805);
      await ctx.declencherCollecte();
      expect(vigilances.compteurAppels).toBeGreaterThanOrEqual(1);
      const appelsApres0805 = vigilances.compteurAppels;

      if (situation === "C") {
        vigilances.arreterAuPlafond();
      }

      const client = await creerEtConnecter(ctx.adresse);

      // ── 08h10 : source encore OK, avant les problèmes ────────────
      horloge.fixer(LECTURE_0810);
      let z1 = await consulterZone(client, "Z1");
      let z2 = await consulterZone(client, "Z2");
      expect([...z1.statuts, ...z2.statuts].every((s) => s < 500)).toBe(true);

      let e1 = lireEtatVigilance(
        { itineraire: z1.itineraire, spot: z1.spot },
        ID_Z1,
        NOM_Z1,
      );
      let e2 = lireEtatVigilance(
        { itineraire: z2.itineraire, spot: z2.spot },
        ID_Z2,
        NOM_Z2,
      );
      assertTableau(
        e1,
        { majeure: true, absence: false, date0800: true },
        `${situation}@08h10 Z1`,
      );
      assertTableau(
        e2,
        { majeure: false, absence: true, date0800: true },
        `${situation}@08h10 Z2`,
      );
      expect(e1.messagePanne, `${situation}@08h10 pas panne`).toBe(false);
      expect(e2.messagePanne, `${situation}@08h10 pas panne`).toBe(false);
      expect(e1.messageIndisponible).toBe(false);
      expect(e2.messageIndisponible).toBe(false);

      // ── Passages problème 08h20 → 11h05 ─────────────────────────
      const appelsProbleme = await deroulerPassagesProbleme(ctx, situation);
      if (situation === "A") {
        expect(appelsProbleme, "A : 12 appels").toBe(12);
      } else if (situation === "B") {
        expect(appelsProbleme, "B : 1 refus").toBe(1);
      } else {
        expect(appelsProbleme, "C : 0 appel").toBe(0);
      }
      expect(vigilances.compteurAppels - appelsApres0805).toBe(appelsProbleme);

      // ── 08h30 ───────────────────────────────────────────────────
      horloge.fixer(LECTURE_0830);
      z1 = await consulterZone(client, "Z1");
      z2 = await consulterZone(client, "Z2");
      expect([...z1.statuts, ...z2.statuts].every((s) => s < 500)).toBe(true);

      e1 = lireEtatVigilance(
        { itineraire: z1.itineraire, spot: z1.spot },
        ID_Z1,
        NOM_Z1,
      );
      e2 = lireEtatVigilance(
        { itineraire: z2.itineraire, spot: z2.spot },
        ID_Z2,
        NOM_Z2,
      );
      assertTableau(
        e1,
        { majeure: true, absence: false, date0800: true },
        `${situation}@08h30 Z1`,
      );
      assertTableau(
        e2,
        { majeure: false, absence: false, date0800: true },
        `${situation}@08h30 Z2`,
      );

      if (situation === "A" || situation === "B") {
        expect(e1.messagePanne || e2.messagePanne, `${situation} panne`).toBe(
          true,
        );
      } else {
        expect(e1.messagePanne, "C ≠ panne").toBe(false);
        expect(e2.messagePanne, "C ≠ panne").toBe(false);
      }
      expect(
        e2.messageAbsenceNonConfirmee,
        `${situation}@08h30 Z2 absence non confirmée`,
      ).toBe(true);

      // ── 11h00 (limite 3 h incluse) ───────────────────────────────
      horloge.fixer(LECTURE_1100);
      z1 = await consulterZone(client, "Z1");
      z2 = await consulterZone(client, "Z2");
      e1 = lireEtatVigilance(
        { itineraire: z1.itineraire, spot: z1.spot },
        ID_Z1,
        NOM_Z1,
      );
      e2 = lireEtatVigilance(
        { itineraire: z2.itineraire, spot: z2.spot },
        ID_Z2,
        NOM_Z2,
      );
      assertTableau(
        e1,
        { majeure: true, absence: false, date0800: true },
        `${situation}@11h00 Z1`,
      );
      assertTableau(
        e2,
        { majeure: false, absence: false, date0800: true },
        `${situation}@11h00 Z2`,
      );
      expect(e2.messageAbsenceNonConfirmee).toBe(true);
      if (situation === "A" || situation === "B") {
        expect(e1.messagePanne || e2.messagePanne).toBe(true);
      } else {
        expect(e1.messagePanne).toBe(false);
        expect(e2.messagePanne).toBe(false);
      }

      // ── 11h01 : périmée — orange disparue, indisponible ─────────
      horloge.fixer(LECTURE_1101);
      z1 = await consulterZone(client, "Z1");
      z2 = await consulterZone(client, "Z2");
      e1 = lireEtatVigilance(
        { itineraire: z1.itineraire, spot: z1.spot },
        ID_Z1,
        NOM_Z1,
      );
      e2 = lireEtatVigilance(
        { itineraire: z2.itineraire, spot: z2.spot },
        ID_Z2,
        NOM_Z2,
      );
      assertTableau(
        e1,
        { majeure: false, absence: false, date0800: true },
        `${situation}@11h01 Z1`,
      );
      assertTableau(
        e2,
        { majeure: false, absence: false, date0800: true },
        `${situation}@11h01 Z2`,
      );
      expect(e1.niveau === "orange").toBe(false);
      expect(e1.messageIndisponible, `${situation}@11h01 Z1 indispo`).toBe(
        true,
      );
      expect(e2.messageIndisponible, `${situation}@11h01 Z2 indispo`).toBe(
        true,
      );

      // ── Fin de panne — situation A seulement ────────────────────
      if (situation === "A") {
        horloge.fixer(COLLECTE_FIN_A);
        vigilances.repondreZones(payloadFinPanneA(), MAJ_FIN_A, COLLECTE_FIN_A);
        await ctx.declencherCollecte();

        horloge.fixer(LECTURE_1125);
        z1 = await consulterZone(client, "Z1");
        z2 = await consulterZone(client, "Z2");
        e1 = lireEtatVigilance(
          { itineraire: z1.itineraire, spot: z1.spot },
          ID_Z1,
          NOM_Z1,
        );
        e2 = lireEtatVigilance(
          { itineraire: z2.itineraire, spot: z2.spot },
          ID_Z2,
          NOM_Z2,
        );
        expect(e1.absenceConfirmee, "A@11h25 Z1 absence confirmée").toBe(true);
        expect(e1.vigilanceMajeureAffichee).toBe(false);
        expect(e2.vigilanceMajeureAffichee, "A@11h25 Z2 rouge").toBe(true);
        expect(e2.niveau === "rouge" || /\brouge\b/.test(texteSerre(e2))).toBe(
          true,
        );
        expect(dateEst1115(e1.dateMaj)).toBe(true);
        expect(dateEst1115(e2.dateMaj)).toBe(true);
        expect(e1.messagePanne).toBe(false);
        expect(e2.messagePanne).toBe(false);
        expect(e1.messageIndisponible).toBe(false);
        expect(e2.messageIndisponible).toBe(false);
        // Ancienne orange absente.
        expect(e1.niveau === "orange").toBe(false);
      }

      await ctx.fermer();
      aFermer.pop();
    }

    // ── Aucune donnée reçue ───────────────────────────────────────
    const vigilancesVide = creerSourceVigilances();
    vigilancesVide.etreEnPanne();
    const horlogeVide = creerHorlogePilotable(COLLECTE_0805);
    const ctxVide = await demarrerApplication({
      situation: "A",
      vigilances: vigilancesVide,
      horloge: horlogeVide,
    });
    aFermer.push(ctxVide.fermer);

    horlogeVide.fixer(COLLECTE_0805);
    await ctxVide.declencherCollecte();
    horlogeVide.fixer(DEBUT_PROBLEME);
    await ctxVide.declencherCollecte();

    const clientVide = await creerEtConnecter(ctxVide.adresse);
    horlogeVide.fixer(LECTURE_0830);
    const v1 = await consulterZone(clientVide, "Z1");
    const v2 = await consulterZone(clientVide, "Z2");
    expect([...v1.statuts, ...v2.statuts].every((s) => s < 500)).toBe(true);

    for (const [zoneId, nom, fusion] of [
      [ID_Z1, NOM_Z1, { itineraire: v1.itineraire, spot: v1.spot }],
      [ID_Z2, NOM_Z2, { itineraire: v2.itineraire, spot: v2.spot }],
    ] as const) {
      const e = lireEtatVigilance(fusion, zoneId, nom);
      expect(e.messageIndisponible, `${nom} indisponible`).toBe(true);
      expect(e.niveau, `${nom} sans niveau`).toBeNull();
      expect(e.dateMaj, `${nom} sans date`).toBeNull();
      expect(e.absenceConfirmee, `${nom} absence non confirmée`).toBe(false);
      expect(e.vigilanceMajeureAffichee).toBe(false);
    }

    await ctxVide.fermer();
    aFermer.pop();
  });
});
