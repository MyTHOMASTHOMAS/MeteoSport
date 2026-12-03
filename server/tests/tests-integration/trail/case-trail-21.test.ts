/**
 * CASE-TRAIL-21 — Information manquante signalée sans valeur inventée
 * (SPEC-TRAIL-05 AC-4, cas limites 1, 1 bis, 3, 3 bis, 4, 11 et 12 ;
 * REQ-103, REQ-104, R-02, R-07, R-08 ; équipe ; P-16, P-17).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration (ADR-011 pts 1, 2, 6, 7, 9–11) : `creerApplication` +
 * `Horloge` injectée + `SourceSimulee` (une par sentier concerné) +
 * `db-test` ; TZ=UTC. Péremption par l'horloge, pas par statut fabriqué.
 *
 * Frontière : règle déclenchée détaillée → TRAIL-20 ; zone/heure → TRAIL-45 ;
 * affichage → TRAIL-68 ; trajet conseillé → TRAIL-36/37 ; REF → REF-34.
 *
 * Imports imaginés (tdd/docs/signature/, Double DAG) :
 * - `creerApplication` ← SRV-ROOT-002 (`signature-server-src.md`)
 * - `Horloge` / `SourceExterne` / `LecteurDonneesDemarrage`
 *   ← SRV-TYP-001, 008, 013 (`signature-server-fondations.md`)
 * - Recherche ← SRV-SVC-027 ; forçage ← SRV-SVC-018 ;
 *   collecte ← SRV-SVC-021 (`signature-server-services.md`)
 * - `trail-status` ← SRV-DOM-046 ; `forcing` ← SRV-DOM-023 ;
 *   `freshness` ← SRV-DOM-011 ; `rules` ← SRV-DOM-006
 *   (`signature-server-domain.md`)
 * - `POST /api/trail/recherche` ← SRV-CTL-004 ;
 *   `PUT/DELETE /api/admin/sentiers/:id/forcage` ← SRV-CTL-010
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
  ETAT_SENTIER_DESACTIVE,
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_SORTIE_ALLER_SIMPLE,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import type { LecteurDonneesDemarrage } from "../../../src/types/file-store.types.js";
import type { SourceExterne } from "../../../src/types/weather-source.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";

const FUSEAU = "+04:00";
const JOUR = "2027-01-15";
const VEILLE = "2027-01-14";
const AVANT_VEILLE = "2027-01-13";

/** Horloge — Données CASE. */
const H_CALC = `${JOUR}T07:00:00.000${FUSEAU}`;
const H_PANNES = `${JOUR}T06:50:00.000${FUSEAU}`;
const H_ETAT_13 = `${AVANT_VEILLE}T06:00:00.000${FUSEAU}`;
const H_ETAT_14_07 = `${VEILLE}T07:00:00.000${FUSEAU}`;
const H_FORCAGE_S4 = `${VEILLE}T18:00:00.000${FUSEAU}`;
const H_ETAT_15_06 = `${JOUR}T06:00:00.000${FUSEAU}`;
const H_CUMUL_S5 = `${JOUR}T06:30:00.000${FUSEAU}`;
const H_FIN_FORCAGE_S8 = `${JOUR}T06:30:00.000${FUSEAU}`;
const H_RETRAIT_S9 = `${JOUR}T06:45:00.000${FUSEAU}`;
const H_DEPART = `${JOUR}T08:00:00.000${FUSEAU}`;

const AGE_MAX_ETAT_H = 24;
const AGE_MAX_PLUIE_H = 6;
const DENIVELE_ACCEPTE = 500;
const LONGUEUR_M = 1000;
const LAT = -21.1;
const LON0 = 55.3;
const ALT_M = 100;

const ZONE_MAFATE = "Cirque de Mafate";
const ID_ZONE_MAFATE = "Z_MAFATE";
const ID_ZONE_AUTRE = "Z_AUTRE";

const IDS_SENTIERS = Object.freeze([
  "S1",
  "S2",
  "S3",
  "S4",
  "S5",
  "S6",
  "S7",
  "S8",
  "S9",
  "S10",
  "S11",
  "S12",
  "S13",
  "S14",
  "S15",
  "S16",
] as const);

const PANEL = Object.freeze(["S5", "S6", "S7"] as const);

const LIBELLE_INCONNU = "inconnu — source indisponible";
const LIBELLE_DEFAUT = "aucune information d'état — disponible par défaut";

const COMPTE_USER = Object.freeze({
  identifiant: "user.trail21@exemple.re",
  motDePasse: "Sentier-2027",
});
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.trail21@exemple.re",
  motDePasse: "Admin-2027",
});

type ClientTest = ReturnType<typeof creerClientTest>;

type AccesBdd = {
  query: (
    sql: string,
    params?: unknown[],
  ) => Promise<{ rows: Record<string, unknown>[] }>;
};

type HorlogeTest = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = SourceExterne & {
  id: string;
  typeDonnee: string;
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
  etreEnPanne: () => void;
  collecter: (secteur: Record<string, unknown>) => Promise<unknown>;
};

type Contexte = {
  adresse: string;
  horloge: HorlogeTest;
  sourcesEtat: Map<string, SourceSimulee>;
  sourcePrevisions: SourceSimulee;
  accesBdd: AccesBdd;
  fermer: () => Promise<void>;
  declencherCollecte: () => Promise<void>;
};

type AttenduSentier = {
  readonly id: string;
  readonly etat: "inconnu" | "defaut" | "ferme" | "ouvert" | "desactive";
  readonly date: string | null;
  readonly desactive: boolean;
  readonly inviteVerifier: boolean;
  readonly msgSourceIndispo: boolean;
  readonly alerteFermeture: boolean;
  readonly regleNonEvaluable: boolean;
};

/** Résultats attendus — Gherkin « Alors ». */
const ATTENDUS: readonly AttenduSentier[] = Object.freeze([
  Object.freeze({
    id: "S1",
    etat: "inconnu" as const,
    date: H_ETAT_13,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S2",
    etat: "inconnu" as const,
    date: H_ETAT_13,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S3",
    etat: "defaut" as const,
    date: null,
    desactive: false,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S4",
    etat: "ferme" as const,
    date: H_FORCAGE_S4,
    desactive: true,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: true,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S5",
    etat: "desactive" as const,
    date: H_CUMUL_S5,
    desactive: true,
    inviteVerifier: false,
    msgSourceIndispo: true,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S6",
    etat: "ouvert" as const,
    date: H_ETAT_15_06,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: true,
  }),
  Object.freeze({
    id: "S7",
    etat: "ferme" as const,
    date: H_ETAT_15_06,
    desactive: true,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: true,
    regleNonEvaluable: true,
  }),
  Object.freeze({
    id: "S8",
    etat: "inconnu" as const,
    date: H_ETAT_13,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S9",
    etat: "defaut" as const,
    date: null,
    desactive: false,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S10",
    etat: "ouvert" as const,
    date: H_ETAT_14_07,
    desactive: false,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S11",
    etat: "inconnu" as const,
    date: null,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S12",
    etat: "defaut" as const,
    date: null,
    desactive: false,
    inviteVerifier: false,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S13",
    etat: "ferme" as const,
    date: H_ETAT_15_06,
    desactive: true,
    inviteVerifier: false,
    msgSourceIndispo: true,
    alerteFermeture: true,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S14",
    etat: "inconnu" as const,
    date: H_ETAT_15_06,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S15",
    etat: "ferme" as const,
    date: H_ETAT_14_07,
    desactive: true,
    inviteVerifier: false,
    msgSourceIndispo: true,
    alerteFermeture: true,
    regleNonEvaluable: false,
  }),
  Object.freeze({
    id: "S16",
    etat: "inconnu" as const,
    date: H_ETAT_13,
    desactive: false,
    inviteVerifier: true,
    msgSourceIndispo: false,
    alerteFermeture: false,
    regleNonEvaluable: false,
  }),
]);

function gelerProfond<T>(valeur: T): T {
  return Object.freeze(valeur) as T;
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

function normaliserIso(valeur: string | Date | null | undefined): string | null {
  if (valeur === null || valeur === undefined || valeur === "") return null;
  const date = valeur instanceof Date ? valeur : new Date(String(valeur));
  if (Number.isNaN(date.getTime())) return String(valeur);
  return date.toISOString();
}

function sansAccents(texte: string): string {
  return texte
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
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
  // S6/S7 dans Cirque de Mafate (jonctions ~ indices 5–7).
  const lonS5 = LON0 + 5 * 0.01;
  const lonS7 = LON0 + 7 * 0.01;
  return gelerProfond({
    type: "FeatureCollection" as const,
    features: [
      {
        type: "Feature" as const,
        id: ID_ZONE_MAFATE,
        properties: Object.freeze({
          identifiant: ID_ZONE_MAFATE,
          nom: ZONE_MAFATE,
          type: "cirque",
        }),
        geometry: polygone(lonS5 - 0.005, lonS7 + 0.005),
      },
      {
        type: "Feature" as const,
        id: ID_ZONE_AUTRE,
        properties: Object.freeze({
          identifiant: ID_ZONE_AUTRE,
          nom: ID_ZONE_AUTRE,
          type: "secteur",
        }),
        geometry: polygone(LON0 - 0.02, lonS5 - 0.005),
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
    SESSION_SECRET: "secret-trail21-valide-pour-tests",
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
    lireFichierTexte: async () => JSON.stringify(fichier),
    lireFichierJson: async () => structuredClone(fichier),
    ecrireRapport: async () => undefined,
  } as LecteurDonneesDemarrage;
}

function creerSource(id: string, typeDonnee: string): SourceSimulee {
  const source: SourceSimulee = {
    id,
    typeDonnee,
    mode: "repondre",
    payloads: new Map(),
    payloadDefaut: null,
    majDefaut: H_ETAT_15_06,
    recDefaut: H_ETAT_15_06,
    repondreDefaut(payload, maj, rec) {
      source.mode = "repondre";
      source.payloadDefaut = payload;
      source.majDefaut = maj;
      source.recDefaut = rec;
    },
    repondreSecteur(secteurId, payload, maj, rec) {
      source.mode = "repondre";
      source.payloads.set(secteurId, Object.freeze({ payload, maj, rec }));
    },
    etreEnPanne() {
      source.mode = "panne";
    },
    async collecter(secteur: Record<string, unknown>) {
      if (source.mode === "panne") {
        throw Object.assign(new Error("source en panne"), {
          code: "SOURCE_INDISPONIBLE",
        });
      }
      const sid = String(
        secteur.sentierId ?? secteur.zoneId ?? secteur.id ?? "",
      );
      const cible = sid ? source.payloads.get(sid) : undefined;
      if (cible) {
        return gelerProfond({
          payload: cible.payload,
          dateMiseAJour: cible.maj,
          dateReception: cible.rec,
          natureDate: "producteur",
        });
      }
      return gelerProfond({
        payload: source.payloadDefaut,
        dateMiseAJour: source.majDefaut,
        dateReception: source.recDefaut,
        natureDate: "producteur",
      });
    },
  };
  return source;
}

async function preparerReferentiel(accesBdd: AccesBdd): Promise<void> {
  // Jonctions J0..J16
  for (let i = 0; i <= 16; i += 1) {
    await accesBdd.query(
      `INSERT INTO jonctions (id, nom, latitude, longitude, altitude_m)
       VALUES ($1, $1, $2, $3, $4)
       ON CONFLICT (id) DO NOTHING`,
      [`J${i}`, LAT, LON0 + i * 0.01, ALT_M],
    );
  }

  for (let i = 0; i < 16; i += 1) {
    const sid = IDS_SENTIERS[i]!;
    const panel = (PANEL as readonly string[]).includes(sid);
    const lonA = LON0 + i * 0.01;
    const lonB = LON0 + (i + 1) * 0.01;
    await accesBdd.query(
      `INSERT INTO sentiers (
         id, nom, longueur_m, denivele_positif_m, denivele_negatif_m,
         cotation, panel_pilote, jonction_depart_id, jonction_arrivee_id, geometrie
       ) VALUES (
         $1, $1, $2, 0, 0, 'facile', $3, $4, $5, ST_GeomFromGeoJSON($6)
       ) ON CONFLICT (id) DO NOTHING`,
      [
        sid,
        LONGUEUR_M,
        panel,
        `J${i}`,
        `J${i + 1}`,
        geoLine([
          { lon: lonA, lat: LAT, alt: ALT_M },
          { lon: lonB, lat: LAT, alt: ALT_M },
        ]),
      ],
    );
  }

  // Zones : S6/S7 → Mafate ; S5 → autre (cumul).
  await accesBdd.query(
    `INSERT INTO sentier_zones (sentier_id, zone_id)
     VALUES ('S5', $1), ('S6', $2), ('S7', $2)
     ON CONFLICT DO NOTHING`,
    [ID_ZONE_AUTRE, ID_ZONE_MAFATE],
  );

  await accesBdd.query(
    `INSERT INTO criteres_securite_sentiers (
       id, sentier_id, nom, donnee, operateur, seuil, unite, zone_id,
       desactive_si_declenche, statut_validation, valide_a_la_recette
     ) VALUES
       ('regle-pluies-s5', 'S5', 'pluies récentes', 'cumul24h', '>', 50, 'mm', $1,
        TRUE, 'valide', TRUE),
       ('regle-pluie-s6', 'S6', 'pluie forte', 'pluieMmH', '>', 10, 'mm/h', $2,
        TRUE, 'valide', TRUE),
       ('regle-pluie-s7', 'S7', 'pluie forte', 'pluieMmH', '>', 10, 'mm/h', $2,
        TRUE, 'valide', TRUE)
     ON CONFLICT (id) DO NOTHING`,
    [ID_ZONE_AUTRE, ID_ZONE_MAFATE],
  );
}

/** Sentiers qui ont une source d'état (pas S3 ni S9). */
const SENTIERS_AVEC_SOURCE = Object.freeze([
  "S1",
  "S2",
  "S4",
  "S5",
  "S6",
  "S7",
  "S8",
  "S10",
  "S11",
  "S12",
  "S13",
  "S14",
  "S15",
  "S16",
] as const);

async function demarrerContexte(): Promise<Contexte> {
  const horloge = creerHorloge(H_ETAT_13);
  const sourcesEtat = new Map<string, SourceSimulee>();
  for (const sid of SENTIERS_AVEC_SOURCE) {
    sourcesEtat.set(sid, creerSource(`src-etat-${sid}`, "etat_sentiers"));
  }
  const sourcePrevisions = creerSource("src-prev-trail21", "previsions");

  // S11 en panne dès le début — Données / revue.
  sourcesEtat.get("S11")!.etreEnPanne();

  const registre = [
    ...sourcesEtat.values(),
    sourcePrevisions,
  ];

  const dependances = creerDependancesTest({
    horloge,
    lecteurDonnees: creerLecteur(),
    registreSources: registre,
    ordreCollecte: registre.map((s) => s.id),
    cacheExterneVide: true,
    parametresMetier: Object.freeze({
      "age_max.etat_sentiers": AGE_MAX_ETAT_H,
      "age_max.previsions": AGE_MAX_PLUIE_H,
      "age_max.pluie": AGE_MAX_PLUIE_H,
      "vma.defaut_kmh": 10,
      "vitesse.facteur_vma": 0.5,
    }),
    catalogueSources: gelerProfond(
      Object.fromEntries(
        registre.map((s) => [
          s.id,
          { sourceGratuite: true, typesDonnees: [s.typeDonnee] },
        ]),
      ),
    ),
  }) as {
    accesBdd: AccesBdd;
    declencherCollecte?: () => Promise<void>;
    serviceCollecte?: { executer?: () => Promise<void> };
  } & Record<string, unknown>;

  await reinitialiserBaseTest(dependances.accesBdd);
  await preparerReferentiel(dependances.accesBdd);

  // Rattachement source ↔ sentier (sauf S3, S9).
  for (const sid of SENTIERS_AVEC_SOURCE) {
    await dependances.accesBdd.query(
      `INSERT INTO sentier_sources_etat (sentier_id, source_id)
       VALUES ($1, $2)
       ON CONFLICT DO NOTHING`,
      [sid, `src-etat-${sid}`],
    );
  }

  const application = creerApplication(dependances);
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
    sourcesEtat,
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
  await accesBdd.query(`UPDATE comptes SET role = $1 WHERE identifiant = $2`, [
    role,
    compte.identifiant,
  ]);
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

async function publierEtat(
  ctx: Contexte,
  sentierId: string,
  etat: string,
  dateIso: string,
): Promise<void> {
  const source = ctx.sourcesEtat.get(sentierId);
  expect(source, `source ${sentierId}`).toBeDefined();
  source!.repondreSecteur(
    sentierId,
    gelerProfond({ sentierId, etat }),
    dateIso,
    dateIso,
  );
  await ctx.accesBdd.query(
    `INSERT INTO etats_sources_sentiers
       (sentier_id, etat, recue_le, mise_a_jour_le, source_id)
     VALUES ($1, $2, $3::timestamptz, $3::timestamptz, $4)
     ON CONFLICT (sentier_id) DO UPDATE
       SET etat = EXCLUDED.etat,
           recue_le = EXCLUDED.recue_le,
           mise_a_jour_le = EXCLUDED.mise_a_jour_le,
           source_id = EXCLUDED.source_id`,
    [sentierId, etat, dateIso, source!.id],
  );
}

function extraireTrajet(corps: unknown): Record<string, unknown> {
  if (corps === null || typeof corps !== "object") return {};
  const o = corps as Record<string, unknown>;
  const c = o.trajetChoisi ?? o.trajet ?? o.itineraire ?? o.resultat ?? o;
  return c !== null && typeof c === "object"
    ? (c as Record<string, unknown>)
    : o;
}

function infoSentier(
  trajet: Record<string, unknown>,
  sentierId: string,
  corps: unknown,
): Record<string, unknown> | null {
  const listes = [
    trajet.passages,
    trajet.troncons,
    trajet.sentiers,
    trajet.etatsSentiers,
    trajet.etats,
  ];
  for (const liste of listes) {
    if (!Array.isArray(liste)) continue;
    for (const e of liste) {
      if (e == null || typeof e !== "object") continue;
      const o = e as Record<string, unknown>;
      const id = String(o.sentierId ?? o.sentier ?? o.idSentier ?? o.id ?? "");
      if (id === sentierId) return o;
    }
  }
  // Fallback : messages globaux indexés par sentier
  const root = corps as Record<string, unknown>;
  for (const cle of ["etatsSentiers", "etats", "messagesParSentier"]) {
    const v = root[cle];
    if (v != null && typeof v === "object" && !Array.isArray(v)) {
      const item = (v as Record<string, unknown>)[sentierId];
      if (item != null && typeof item === "object") {
        return item as Record<string, unknown>;
      }
    }
  }
  return null;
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

function lireEtat(info: Record<string, unknown> | null): string {
  if (!info) return "";
  const brut =
    info.etatAffiche ??
    info.libelleEtat ??
    info.libelle ??
    info.indicateurEtat ??
    info.messageEtat ??
    info.etat;
  const t = sansAccents(String(brut ?? ""));
  if (
    t.includes("aucune information") ||
    t.includes("disponible par defaut")
  ) {
    return "defaut";
  }
  if (t.includes("inconnu") || t.includes("source indisponible")) {
    return "inconnu";
  }
  if (t.includes("desactiv")) return "desactive";
  if (t.includes("ferm")) return "ferme";
  if (t.includes("ouvert") || brut === ETAT_SENTIER_OUVERT) return "ouvert";
  if (brut === ETAT_SENTIER_FERME) return "ferme";
  if (brut === ETAT_SENTIER_DESACTIVE) return "desactive";
  return t;
}

function lireDate(info: Record<string, unknown> | null): string | null {
  if (!info) return null;
  return normaliserIso(
    (info.dateInfoEtat ??
      info.dateEtat ??
      info.date ??
      info.dateInformation ??
      null) as string | Date | null,
  );
}

function estDesactive(info: Record<string, unknown> | null): boolean {
  if (!info) return false;
  if (info.estDesactive === true) return true;
  if (info.desactive === true) return true;
  const etat = lireEtat(info);
  return etat === "ferme" || etat === "desactive";
}

function messagesDuSentier(
  info: Record<string, unknown> | null,
  corps: unknown,
  sentierId: string,
): string {
  const locaux: unknown[] = [];
  if (info) {
    for (const cle of [
      "message",
      "messages",
      "alerte",
      "alertes",
      "indisponibilites",
      "avertissements",
    ]) {
      const v = info[cle];
      if (Array.isArray(v)) locaux.push(...v);
      else if (v != null && v !== false) locaux.push(v);
    }
  }
  const root = corps as Record<string, unknown>;
  for (const cle of ["messages", "alertes", "indisponibilites", "avertissements"]) {
    const v = root[cle];
    if (!Array.isArray(v)) continue;
    for (const m of v) {
      if (m == null || typeof m !== "object") {
        locaux.push(m);
        continue;
      }
      const id = String(
        (m as Record<string, unknown>).sentierId ??
          (m as Record<string, unknown>).sentier ??
          "",
      );
      if (id === sentierId || id === "") locaux.push(m);
    }
  }
  return sansAccents(`${texteAgrege(locaux)} ${texteAgrege(info)}`);
}

function aAlerteFermeture(texte: string): boolean {
  return texte.includes("fermeture") || (texte.includes("ferme") && texte.includes("alerte"));
}

function aInvitationVerifier(texte: string): boolean {
  return (
    texte.includes("verifier") ||
    texte.includes("vérifier") ||
    texte.includes("avant de partir")
  );
}

function aMsgSourceIndispo(texte: string, sentierId: string): boolean {
  const t = sansAccents(texte);
  return (
    t.includes(sansAccents(sentierId)) &&
    (t.includes("source") &&
      (t.includes("indisponible") || t.includes("en panne") || t.includes("panne")))
  );
}

function aRegleNonEvaluable(texte: string, info: Record<string, unknown> | null): boolean {
  const t = sansAccents(`${texte} ${texteAgrege(info)}`);
  return t.includes("non evaluable") || t.includes("non_evaluable");
}

function contientPluieInventee(
  info: Record<string, unknown> | null,
  corps: unknown,
  sentierId: string,
): boolean {
  const texte = sansAccents(
    `${texteAgrege(info)} ${texteAgrege(corps)}`,
  );
  // Aucune valeur de pluie inventée pour S6/S7 (pas de 0 de remplacement).
  if (!texte.includes(sansAccents(sentierId))) return false;
  const indicesPluie = [
    ...texte.matchAll(/pluie[^0-9]*([0-9]+(?:\.[0-9]+)?)/g),
  ];
  return indicesPluie.some((m) => m[1] !== undefined);
}

describe("CASE-TRAIL-21 — information manquante signalée", () => {
  let contexte: Contexte | undefined;

  afterEach(async () => {
    if (contexte) {
      await contexte.fermer();
      contexte = undefined;
    }
  });

  it("test_CASE_TRAIL_21_information_manquante_signalee", async () => {
    contexte = await demarrerContexte();
    const { adresse, horloge, accesBdd, sourcesEtat, sourcePrevisions } =
      contexte;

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

    // ——— 13/01 06h00 : états reçus à leur date ———
    horloge.fixer(H_ETAT_13);
    await publierEtat(contexte, "S1", ETAT_SENTIER_OUVERT, H_ETAT_13);
    await publierEtat(contexte, "S2", ETAT_SENTIER_FERME, H_ETAT_13);
    await publierEtat(contexte, "S4", ETAT_SENTIER_OUVERT, H_ETAT_13);
    await publierEtat(contexte, "S5", ETAT_SENTIER_OUVERT, H_ETAT_13);
    await publierEtat(contexte, "S8", ETAT_SENTIER_OUVERT, H_ETAT_13);
    await publierEtat(contexte, "S16", ETAT_SENTIER_FERME, H_ETAT_13);
    await contexte.declencherCollecte();

    // ——— 14/01 07h00 : S10 ouvert, S15 fermé (exactement 24 h à 07h00 le 15) ———
    horloge.fixer(H_ETAT_14_07);
    await publierEtat(contexte, "S10", ETAT_SENTIER_OUVERT, H_ETAT_14_07);
    await publierEtat(contexte, "S15", ETAT_SENTIER_FERME, H_ETAT_14_07);
    await contexte.declencherCollecte();

    // ——— 14/01 18h00 : forçage S4 fermé sans limite ; forçage S8/S9 créés ———
    horloge.fixer(H_FORCAGE_S4);
    const putS4 = await lireJson(
      clientAdmin,
      `/api/admin/sentiers/S4/forcage`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            etat: ETAT_SENTIER_FERME,
            expireLe: null,
            motif: "MOTIF-S4",
          }),
        ),
      },
    );
    expect(putS4.statut).toBeLessThan(400);

    const putS8 = await lireJson(
      clientAdmin,
      `/api/admin/sentiers/S8/forcage`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            etat: ETAT_SENTIER_FERME,
            expireLe: H_FIN_FORCAGE_S8,
            motif: "MOTIF-S8",
          }),
        ),
      },
    );
    expect(putS8.statut).toBeLessThan(400);

    const putS9 = await lireJson(
      clientAdmin,
      `/api/admin/sentiers/S9/forcage`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            etat: ETAT_SENTIER_OUVERT,
            expireLe: null,
            motif: "MOTIF-S9",
          }),
        ),
      },
    );
    expect(putS9.statut).toBeLessThan(400);

    // ——— 15/01 06h00 : états à jour S6/S7/S13/S14 ———
    horloge.fixer(H_ETAT_15_06);
    await publierEtat(contexte, "S6", ETAT_SENTIER_OUVERT, H_ETAT_15_06);
    await publierEtat(contexte, "S7", ETAT_SENTIER_FERME, H_ETAT_15_06);
    await publierEtat(contexte, "S13", ETAT_SENTIER_FERME, H_ETAT_15_06);
    await publierEtat(contexte, "S14", ETAT_SENTIER_OUVERT, H_ETAT_15_06);
    await contexte.declencherCollecte();

    // ——— 15/01 06h30 : cumul S5 ; fin forçage S8 (échéance) ———
    horloge.fixer(H_CUMUL_S5);
    // Cumul 72 mm pour S5 — Données CASE (pas de prévision inventée pour Mafate).
    await accesBdd.query(
      `INSERT INTO cumuls_pluie (zone_id, cumul_mm, mis_a_jour_le, complet)
       VALUES ($1, 72, $2::timestamptz, TRUE)
       ON CONFLICT (zone_id) DO UPDATE
         SET cumul_mm = 72, mis_a_jour_le = EXCLUDED.mis_a_jour_le, complet = TRUE`,
      [ID_ZONE_AUTRE, H_CUMUL_S5],
    );
    // Prévisions : zone autre OK ; Mafate absente (pas de 0).
    sourcePrevisions.repondreSecteur(
      ID_ZONE_AUTRE,
      gelerProfond({
        zoneId: ID_ZONE_AUTRE,
        previsionsHoraires: Object.freeze([]),
      }),
      H_CUMUL_S5,
      H_CUMUL_S5,
    );
    // Pas de payload pour Z_MAFATE.
    await contexte.declencherCollecte();

    // ——— 15/01 06h45 : retrait forçage S9 ———
    horloge.fixer(H_RETRAIT_S9);
    const delS9 = await lireJson(
      clientAdmin,
      `/api/admin/sentiers/S9/forcage`,
      { method: "DELETE" },
    );
    expect(delS9.statut).toBeLessThan(400);

    // ——— 15/01 06h50 : pannes (sauf S11 déjà en panne) — revue ———
    horloge.fixer(H_PANNES);
    for (const sid of SENTIERS_AVEC_SOURCE) {
      if (sid === "S11" || sid === "S12") continue;
      // S12 reste disponible sans jamais avoir reçu d'état (P-16 contraste).
      if (
        sid === "S1" ||
        sid === "S2" ||
        sid === "S4" ||
        sid === "S5" ||
        sid === "S8" ||
        sid === "S13" ||
        sid === "S14" ||
        sid === "S15" ||
        sid === "S16"
      ) {
        sourcesEtat.get(sid)!.etreEnPanne();
      }
    }
    // S6 et S7 : sources d'état restent disponibles (états à jour du 15/01 06h00).
    // S10 : disponible. S12 : disponible sans état.

    // ——— 15/01 07h00 : recherche ———
    horloge.fixer(H_CALC);

    const { statut, corps } = await lireJson(
      clientUser,
      "/api/trail/recherche",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(
          gelerProfond({
            depart: "J0",
            arrivee: "J16",
            departId: "J0",
            arriveeId: "J16",
            heureDepart: H_DEPART,
            heureModifiee: true,
            typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
            deniveleAccepte: DENIVELE_ACCEPTE,
            difficulteMaximale: null,
          }),
        ),
      },
    );
    expect(statut).toBe(200);

    const trajet = extraireTrajet(corps);
    let desactives = 0;
    let inconnus = 0;
    let defauts = 0;
    let invites = 0;
    let nonEval = 0;

    for (const att of ATTENDUS) {
      const info = infoSentier(trajet, att.id, corps);
      expect(info, `${att.id} présent`).toBeTruthy();

      expect(lireEtat(info), `${att.id} état`).toBe(att.etat);
      expect(lireDate(info), `${att.id} date`).toBe(
        att.date === null ? null : normaliserIso(att.date),
      );
      expect(estDesactive(info), `${att.id} désactivé`).toBe(att.desactive);

      // S3, S9, S11, S12 : aucune date inventée (même vide / = calcul).
      if (att.id === "S3" || att.id === "S9" || att.id === "S11" || att.id === "S12") {
        expect(lireDate(info), `${att.id} sans date`).toBeNull();
        expect(lireDate(info)).not.toBe(normaliserIso(H_CALC));
      }

      // S3/S9/S12 ≠ ouvert et ≠ inconnu.
      if (att.etat === "defaut") {
        expect(lireEtat(info)).not.toBe("ouvert");
        expect(lireEtat(info)).not.toBe("inconnu");
        defauts += 1;
      }
      if (att.etat === "inconnu") inconnus += 1;
      if (att.desactive) desactives += 1;

      const msg = messagesDuSentier(info, corps, att.id);

      if (att.inviteVerifier) {
        expect(aInvitationVerifier(msg), `${att.id} invite`).toBe(true);
        invites += 1;
      }

      if (att.msgSourceIndispo) {
        expect(aMsgSourceIndispo(msg, att.id), `${att.id} msg source`).toBe(
          true,
        );
      }

      // S3, S9, S12 : aucun message de source indisponible.
      if (att.id === "S3" || att.id === "S9" || att.id === "S12") {
        expect(
          aMsgSourceIndispo(msg, att.id),
          `${att.id} sans msg source indispo`,
        ).toBe(false);
        expect(sansAccents(msg)).not.toContain("source indisponible");
      }

      if (att.alerteFermeture) {
        expect(
          aAlerteFermeture(msg) || lireEtat(info) === "ferme",
          `${att.id} alerte fermeture`,
        ).toBe(true);
      }

      if (att.regleNonEvaluable) {
        expect(aRegleNonEvaluable(msg, info), `${att.id} non évaluable`).toBe(
          true,
        );
        // Message nomme le sentier et la zone sans prévision.
        expect(sansAccents(msg)).toContain(sansAccents(att.id));
        expect(sansAccents(msg)).toContain("mafate");
        // Prévision absente ≠ 0.
        expect(contientPluieInventee(info, corps, att.id)).toBe(false);
        nonEval += 1;
      }
    }

    // Totaux — Résultat attendu.
    expect(desactives).toBe(5);
    expect(inconnus).toBe(6);
    expect(defauts).toBe(3);
    expect(invites).toBe(7);
    expect(nonEval).toBe(2);

    // S10 et S15 : âge exact 24 h encore à jour.
    expect(lireEtat(infoSentier(trajet, "S10", corps))).toBe("ouvert");
    expect(lireEtat(infoSentier(trajet, "S15", corps))).toBe("ferme");
    expect(estDesactive(infoSentier(trajet, "S15", corps))).toBe(true);

    // S13/S14 : même date, panne ; seul l'état reçu diffère (P-17).
    expect(lireDate(infoSentier(trajet, "S13", corps))).toBe(
      normaliserIso(H_ETAT_15_06),
    );
    expect(lireDate(infoSentier(trajet, "S14", corps))).toBe(
      normaliserIso(H_ETAT_15_06),
    );
    expect(lireEtat(infoSentier(trajet, "S13", corps))).toBe("ferme");
    expect(lireEtat(infoSentier(trajet, "S14", corps))).toBe("inconnu");

    // S11 ≠ disponible par défaut (P-16).
    expect(lireEtat(infoSentier(trajet, "S11", corps))).toBe("inconnu");
    expect(lireEtat(infoSentier(trajet, "S12", corps))).toBe("defaut");

    // Libellés exacts pour les deux formes.
    const tS1 = sansAccents(texteAgrege(infoSentier(trajet, "S1", corps)));
    expect(tS1).toContain(sansAccents(LIBELLE_INCONNU));
    const tS3 = sansAccents(texteAgrege(infoSentier(trajet, "S3", corps)));
    expect(tS3).toContain(sansAccents(LIBELLE_DEFAUT));
  });
});
