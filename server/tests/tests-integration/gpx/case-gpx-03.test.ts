/**
 * CASE-GPX-03 — Confirmation exigée après rappel des alertes et du verdict
 * (SPEC-GPX-01 AC-3, REQ-004, REQ-029, R-02, R-11, R-19).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` + `SourceSimulee` + forçage admin ; validation
 * `POST /api/gpx/validation` (`SRV-CTL-009`) en session neuve par situation
 * (`it.each`). Hors portée : relecture entre affichage et validation
 * (`CASE-GPX-06`), calcul verdict/état (`CALC`/`TRAIL`), UI confirmation,
 * session expirée (`CASE-AUTH-14`).
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ROLE_ADMINISTRATEUR,
  ROLE_UTILISATEUR,
} from "@meteosport/shared/constants/role.constants.js";
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
  TYPE_PARCOURS_PROCHE,
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_DEFAVORABLE,
  VERDICT_FAVORABLE,
} from "@meteosport/shared/constants/verdict.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Heure de la demande — Données CASE : 15/01/2027 à 06h00 (La Réunion). */
const INSTANT_DEMANDE_ISO = "2027-01-15T06:00:00.000+04:00";
/** Fin d'alerte R-11 — Données CASE : 20/01/2027. */
const EXPIRE_ALERTE_R11_ISO = "2027-01-20T23:59:59.000+04:00";
const MAJ_SOURCES_ISO = "2027-01-15T05:30:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Auteur / motif forçage S3 — Données CASE (jamais exposés, R-08). */
const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin@exemple.re",
  motDePasse: "Mafate-2025",
});
const MOTIF_FORCAGE_S3 = "Travaux ONF";
const TEXTE_ALERTE_R11 = "éboulement signalé";

function uuidTest(cle: string): string {
  const graines = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35] as const;
  const hex = graines
    .map((graine, idx) => {
      let acc: number = graine;
      for (let i = 0; i < cle.length; i += 1) {
        acc ^= cle.charCodeAt(i) + idx * 131;
        acc = Math.imul(acc, 0x01000193);
      }
      acc ^= acc >>> 16;
      acc = Math.imul(acc, 0x85ebca6b);
      acc ^= acc >>> 13;
      return (acc >>> 0).toString(16).padStart(8, "0");
    })
    .join("");
  const v = ((Number.parseInt(hex.slice(16, 17), 16) & 0x3) | 0x8).toString(16);
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${v}${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

const ID_S1 = uuidTest("gpx03-sentier-s1");
const ID_S2 = uuidTest("gpx03-sentier-s2");
const ID_S3 = uuidTest("gpx03-sentier-s3");
const ID_S4 = uuidTest("gpx03-sentier-s4");
const ID_J_A = uuidTest("gpx03-jonction-a");
const ID_J_B = uuidTest("gpx03-jonction-b");
const ID_J_C = uuidTest("gpx03-jonction-c");
const ID_PARCOURS_1 = uuidTest("gpx03-parcours-1");
const ID_PARCOURS_2 = uuidTest("gpx03-parcours-2");
const ID_CRITERE_RADIER = uuidTest("gpx03-critere-radier-s2");
const ID_VIGILANCE_ORANGE = uuidTest("gpx03-vigilance-orange");
const ZONE_SECTEUR = "gpx03-zone-secteur";

const SOURCE_ETATS_SENTIERS = "etats-sentiers";
const SOURCE_METEO = "open-meteo-forecast";
const SOURCE_VIGILANCES = "meteo-france-vigilance";

const CRENEAUX_HORAIRES = Object.freeze([
  "2027-01-15T06:00:00.000+04:00",
  "2027-01-15T07:00:00.000+04:00",
  "2027-01-15T08:00:00.000+04:00",
  "2027-01-15T09:00:00.000+04:00",
]);

const GEOJSON_EMPRISE_REUNION = JSON.stringify({
  type: "MultiPolygon",
  coordinates: [
    [
      [
        [55.2, -21.4],
        [55.85, -21.4],
        [55.85, -20.85],
        [55.2, -20.85],
        [55.2, -21.4],
      ],
    ],
  ],
});

const PT_A = Object.freeze({ lon: 55.3352, lat: -20.9305, alt: 100 });
const PT_B = Object.freeze({ lon: 55.3502, lat: -20.9405, alt: 200 });
const PT_C = Object.freeze({ lon: 55.3658, lat: -20.9495, alt: 300 });
const PT_S2_M = Object.freeze({ lon: 55.358, lat: -20.945, alt: 250 });
const PT_S3_M = Object.freeze({ lon: 55.352, lat: -20.955, alt: 250 });
const PT_S4_M = Object.freeze({ lon: 55.36, lat: -20.938, alt: 150 });

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly confirmationAttendue: boolean;
  readonly rappelS2: boolean;
  readonly rappelAlerteR11: boolean;
  readonly rappelVerdict: boolean;
  readonly rappelVigilancePrioritaire: boolean;
  readonly verdictAttenduDansRappel: string | null;
  readonly preparer:
    | "s2_desactive_a_risque"
    | "s3_ferme_a_risque"
    | "ouverts_a_risque"
    | "ouverts_defavorable"
    | "ouverts_vigilance"
    | "parcours_proche_a_risque"
    | "s2_desactive_et_r11"
    | "ouverts_favorable_r11";
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: true,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s2_desactive_a_risque",
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s3_ferme_a_risque",
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "ouverts_a_risque",
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_DEFAVORABLE,
    preparer: "ouverts_defavorable",
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: true,
    verdictAttenduDansRappel: null,
    preparer: "ouverts_vigilance",
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_PARCOURS_PROCHE,
    confirmationAttendue: true,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "parcours_proche_a_risque",
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: true,
    rappelS2: true,
    rappelAlerteR11: true,
    rappelVerdict: true,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_A_RISQUE,
    preparer: "s2_desactive_et_r11",
  }),
  Object.freeze({
    n: 8,
    typeTrace: TYPE_TRAJET_CHOISI,
    confirmationAttendue: false,
    rappelS2: false,
    rappelAlerteR11: false,
    rappelVerdict: false,
    rappelVigilancePrioritaire: false,
    verdictAttenduDansRappel: VERDICT_FAVORABLE,
    preparer: "ouverts_favorable_r11",
  }),
]);

function creerSourceSimulee(id: string): SourceSimulee {
  let mode: "ok" | "panne" | "quota" = "ok";
  let donnees: unknown = null;
  let dateProducteur: string | null = null;
  return {
    id,
    repondre(d, date) {
      mode = "ok";
      donnees = d;
      dateProducteur = date;
      void mode;
      void donnees;
      void dateProducteur;
    },
    etreEnPanne(derniereDate = null) {
      mode = "panne";
      donnees = null;
      dateProducteur = derniereDate;
    },
    atteindreQuota() {
      mode = "quota";
    },
  };
}

function geoJsonLineStringZ(
  points: readonly {
    readonly lon: number;
    readonly lat: number;
    readonly alt: number;
  }[],
): string {
  return JSON.stringify({
    type: "LineString",
    coordinates: points.map((p) => [p.lon, p.lat, p.alt]),
  });
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (typeof valeur === "number" || typeof valeur === "boolean") {
    acc.push(String(valeur));
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const el of valeur) {
      collecterChaines(el, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const v of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(v, acc);
    }
  }
  return acc;
}

function texteAgrege(corps: unknown): string {
  return collecterChaines(corps).join("\n");
}

function lireIssue(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["issue", "statut", "resultat"] as const) {
    if (typeof e[cle] === "string") {
      return e[cle];
    }
  }
  return "";
}

function contientTraceValide(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const e = corps as Record<string, unknown>;
  for (const cle of ["traceValide", "trace_valide"] as const) {
    if (e[cle] !== null && typeof e[cle] === "object") {
      return true;
    }
  }
  return false;
}

function estConfirmationRequise(issue: string): boolean {
  return /confirmation/i.test(issue);
}

function estValide(issue: string): boolean {
  return /valid/i.test(issue) && !estConfirmationRequise(issue);
}

describe("CASE-GPX-03 — confirmation après rappel alertes et verdict", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: Horloge;
  let sourceMeteo: SourceSimulee;
  let sourceVigilances: SourceSimulee;

  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_DEMANDE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        vigilances: sourceVigilances,
      },
      tablesRegles: {
        verdict: Object.freeze({
          identifiant: "verdict-test-gpx-03",
          version: "test-1",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "pluie",
              operateur: ">=",
              seuil: 15,
              resultat: VERDICT_DEFAVORABLE,
            }),
            Object.freeze({
              donnee: "vent",
              operateur: ">=",
              seuil: 50,
              resultat: VERDICT_A_RISQUE,
            }),
          ]),
        }),
        securiteSentier: Object.freeze({
          identifiant: "securite-test-gpx-03",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "radier",
              nom: "radier submersible",
              operateur: ">",
              seuil: 0,
              resultat: "desactive",
            }),
          ]),
        }),
      },
    });
    accesBdd = dependances.accesBdd;

    const application = creerApplication(dependances);
    const serveur = createServer(application);
    await new Promise<void>((resolve) => {
      serveur.listen(0, "127.0.0.1", () => resolve());
    });
    const port = (serveur.address() as AddressInfo).port;
    adresse = `http://127.0.0.1:${port}`;
    fermerServeur = () =>
      new Promise<void>((resolve, reject) => {
        serveur.close((erreur) => (erreur ? reject(erreur) : resolve()));
      });
  });

  afterAll(async () => {
    await fermerServeur();
  });

  beforeEach(async () => {
    await reinitialiserBaseTest(accesBdd);
    sourceMeteo.repondre(
      Object.freeze({ zones: Object.freeze({}) }),
      MAJ_SOURCES_ISO,
    );
    sourceVigilances.repondre(
      Object.freeze({ vigilances: Object.freeze([]) }),
      MAJ_SOURCES_ISO,
    );
  });

  async function insererSerieMeteoZone(
    pluieMm: number,
    ventKmh: number,
    temperatureC: number,
    ensoleillement: number,
  ): Promise<void> {
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', $3, $7, $8::timestamptz),
           ($1, $2::timestamptz, 'vent', $4, $7, $8::timestamptz),
           ($1, $2::timestamptz, 'temperature', $5, $7, $8::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', $6, $7, $8::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
           SET valeur = EXCLUDED.valeur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [
          ZONE_SECTEUR,
          creneau,
          pluieMm,
          ventKmh,
          temperatureC,
          ensoleillement,
          SOURCE_METEO,
          MAJ_SOURCES_ISO,
        ],
      );
    }
  }

  async function preparerReferentielBase(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       ) VALUES
         ($1, 'Source états sentiers test', 'État ouverture sentiers', 'horaire', NULL, 'Licence ouverte test', 'Source test'),
         ($2, 'Open-Meteo', 'Prévisions horaires météo', 'horaire', '10000 appels/j', 'CC BY 4.0', 'Source test'),
         ($3, 'Météo-France', 'Vigilances officielles', '15min', NULL, 'Licence ouverte', 'Source test')
       ON CONFLICT (code_source) DO NOTHING`,
      [SOURCE_ETATS_SENTIERS, SOURCE_METEO, SOURCE_VIGILANCES],
    );

    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur GPX 03', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), NULL, NULL)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $5::timestamptz),
         ($2, 'sentier', 'S2', $5::timestamptz),
         ($3, 'sentier', 'S3', $5::timestamptz),
         ($4, 'sentier', 'S4', $5::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S3, ID_S4, INSTANT_DEMANDE_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0),
         ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 2800, 100, 0),
         ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 2600, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_A, PT_B]),
        ID_S2,
        geoJsonLineStringZ([PT_B, PT_S2_M, PT_C]),
        ID_S3,
        geoJsonLineStringZ([PT_B, PT_S3_M, PT_C]),
        ID_S4,
        geoJsonLineStringZ([PT_A, PT_S4_M, PT_B]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326)),
         ($9, ST_SetSRID(ST_MakePoint($10, $11, $12), 4326))
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_J_A,
        PT_A.lon,
        PT_A.lat,
        PT_A.alt,
        ID_J_B,
        PT_B.lon,
        PT_B.lat,
        PT_B.alt,
        ID_J_C,
        PT_C.lon,
        PT_C.lat,
        PT_C.alt,
      ],
    );

    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES
         ($1, $4),
         ($1, $7),
         ($2, $4),
         ($2, $5),
         ($2, $6),
         ($2, $7),
         ($3, $5),
         ($3, $6)
       ON CONFLICT DO NOTHING`,
      [ID_J_A, ID_J_B, ID_J_C, ID_S1, ID_S2, ID_S3, ID_S4],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES
         ($1, 'La Possession → Mafate'),
         ($2, 'La Possession → Mafate (S3)')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_1, ID_PARCOURS_2],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES
         ($1, 1, $3),
         ($1, 2, $4),
         ($2, 1, $3),
         ($2, 2, $5)
       ON CONFLICT DO NOTHING`,
      [ID_PARCOURS_1, ID_PARCOURS_2, ID_S1, ID_S2, ID_S3],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $5, $6, $7::timestamptz),
         ($2, $5, $6, $7::timestamptz),
         ($3, $5, $6, $7::timestamptz),
         ($4, $5, $6, $7::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        ID_S3,
        ID_S4,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_DEMANDE_ISO,
      ],
    );
  }

  async function creerCompte(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/inscription", {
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
    expect(reponse.status).toBeLessThan(500);
  }

  async function connecter(
    client: ClientTest,
    compte: { identifiant: string; motDePasse: string },
  ): Promise<void> {
    const reponse = await client.fetch("/api/auth/connexion", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        identifiant: compte.identifiant,
        motDePasse: compte.motDePasse,
      }),
    });
    expect(reponse.status).toBe(200);
  }

  async function attribuerRole(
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

  async function desactiverS2ParRadier(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_CRITERE_RADIER,
        ID_S2,
        "radier submersible",
        JSON.stringify({
          donnee: "pluie",
          agregation: "valeur_a_heure_passage",
          operateur: ">",
          seuil: 10,
          unite: "mm",
          resultat: "desactive",
        }),
        ZONE_SECTEUR,
      ],
    );
    await insererSerieMeteoZone(40, 55, 24, 20);
    // Conditions source qui déclenchent la règle à l'heure de passage (Données)
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_SECTEUR]: Object.freeze({
            radier: 1,
            heurePassage: INSTANT_DEMANDE_ISO,
          }),
        }),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  async function forcerS3Ferme(clientAdmin: ClientTest): Promise<void> {
    const reponse = await clientAdmin.fetch(
      `/api/admin/sentiers/${ID_S3}/forcage`,
      {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          etat: ETAT_SENTIER_FERME,
          expireLe: null,
          motif: MOTIF_FORCAGE_S3,
        }),
      },
    );
    expect(reponse.status).toBeLessThan(400);
  }

  async function creerAlerteR11SurS4(clientAdmin: ClientTest): Promise<void> {
    const reponse = await clientAdmin.fetch("/api/admin/alertes", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        activiteIds: Object.freeze([ID_S4]),
        expireLe: EXPIRE_ALERTE_R11_ISO,
        contenu: TEXTE_ALERTE_R11,
      }),
    });
    expect(reponse.status).toBeLessThan(400);
  }

  async function desactiverS2PourConseille(): Promise<void> {
    const zoneCritereS2 = `${ZONE_SECTEUR}-radier-s2`;
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur radier S2', 'secteur_altitude', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 3000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [zoneCritereS2, GEOJSON_EMPRISE_REUNION],
    );
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', 50, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'vent', 10, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $3, $4::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $3, $4::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
           SET valeur = EXCLUDED.valeur, source = EXCLUDED.source, maj_le = EXCLUDED.maj_le`,
        [zoneCritereS2, creneau, SOURCE_METEO, MAJ_SOURCES_ISO],
      );
    }
    await accesBdd.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_CRITERE_RADIER,
        ID_S2,
        "radier submersible",
        JSON.stringify({
          donnee: "pluie",
          agregation: "valeur_a_heure_passage",
          operateur: ">",
          seuil: 10,
          unite: "mm",
          resultat: "desactive",
        }),
        zoneCritereS2,
      ],
    );
  }

  async function configurerMeteoPourVerdict(niveau: string): Promise<void> {
    // Données source simulée : les moteurs CALC produisent le verdict (pas le test)
    const charge =
      niveau === VERDICT_DEFAVORABLE
        ? Object.freeze({ pluieMm: 20, ventKmh: 15, cumulRisque: 3 })
        : niveau === VERDICT_A_RISQUE
          ? Object.freeze({ pluieMm: 40, ventKmh: 55, cumulRisque: 1 })
          : Object.freeze({ pluieMm: 0, ventKmh: 10, cumulRisque: 0 });
    await insererSerieMeteoZone(
      charge.pluieMm,
      charge.ventKmh,
      24,
      niveau === VERDICT_FAVORABLE ? 60 : 10,
    );
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({ [ZONE_SECTEUR]: charge }),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  async function configurerVigilanceMajeure(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO vigilance (id, zone_id, niveau, debut, fin, source, maj_le)
       VALUES ($1, $2, 'orange', $3::timestamptz, $4::timestamptz, $5, $6::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_VIGILANCE_ORANGE,
        ZONE_SECTEUR,
        INSTANT_DEMANDE_ISO,
        EXPIRE_ALERTE_R11_ISO,
        SOURCE_VIGILANCES,
        MAJ_SOURCES_ISO,
      ],
    );
    sourceVigilances.repondre(
      Object.freeze({
        vigilances: Object.freeze([
          Object.freeze({
            niveau: "orange",
            zoneId: ZONE_SECTEUR,
            majeure: true,
            libelle: "vigilance officielle majeure",
          }),
        ]),
      }),
      MAJ_SOURCES_ISO,
    );
  }

  async function preparerSessionAdmin(): Promise<ClientTest> {
    const clientAdmin = creerClientTest(adresse);
    await creerCompte(clientAdmin, COMPTE_ADMIN);
    await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
    await connecter(clientAdmin, COMPTE_ADMIN);
    return clientAdmin;
  }

  async function afficherRechercheOuSuggestion(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    const corpsRecherche = Object.freeze({
      depart: {
        latitude: PT_A.lat,
        longitude: PT_A.lon,
        libelle: "La Possession",
      },
      arrivee: {
        latitude: PT_C.lat,
        longitude: PT_C.lon,
        libelle: "Mafate",
      },
      heureDepart: INSTANT_DEMANDE_ISO,
      heureModifiee: false,
      typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
      deniveleAccepte: 1500,
    });

    const reponseRecherche = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corpsRecherche),
    });
    expect(reponseRecherche.status).toBe(200);

    if (
      situation.preparer === "s2_desactive_et_r11" ||
      situation.preparer === "ouverts_favorable_r11"
    ) {
      const ajustement = await client.fetch("/api/trail/ajustement", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...corpsRecherche,
          sentierRemplaceId: ID_S1,
          sentierRemplacantId: ID_S4,
        }),
      });
      expect(ajustement.status).toBe(200);
    }

    if (situation.typeTrace === TYPE_TRAJET_CONSEILLE) {
      const reponseConseille = await client.fetch(
        "/api/trail/trajet-conseille",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(corpsRecherche),
        },
      );
      expect(reponseConseille.status).toBe(200);
    }
  }

  async function preparerSituation(situation: Situation): Promise<void> {
    await preparerReferentielBase();
    const clientAdmin = await preparerSessionAdmin();

    switch (situation.preparer) {
      case "s2_desactive_a_risque":
        await desactiverS2ParRadier();
        await configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "s3_ferme_a_risque":
        await forcerS3Ferme(clientAdmin);
        await configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_a_risque":
        await desactiverS2PourConseille();
        await configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_defavorable":
        await desactiverS2PourConseille();
        await configurerMeteoPourVerdict(VERDICT_DEFAVORABLE);
        break;
      case "ouverts_vigilance":
        await configurerMeteoPourVerdict(VERDICT_FAVORABLE);
        await configurerVigilanceMajeure();
        break;
      case "parcours_proche_a_risque": {
        // Contrainte bloquante de dénivelé sur S2 et S3 (D+ 2000 > deniveleAccepte 1500)
        // → aucun itinéraire valide A→C, parcours proche S1 (A→B, D+ 100) réalisable (SPEC-TRAIL-03)
        const traceBloqueeS2 = geoJsonLineStringZ([
          PT_B,
          { ...PT_S2_M, alt: 2200 },
          PT_C,
        ]);
        const traceBloqueeS3 = geoJsonLineStringZ([
          PT_B,
          { ...PT_S3_M, alt: 2200 },
          PT_C,
        ]);
        await accesBdd.query(
          `UPDATE sentier
              SET denivele_positif = 2000,
                  denivele_negatif = 1900,
                  trace = ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)
            WHERE id = $1`,
          [ID_S2, traceBloqueeS2],
        );
        await accesBdd.query(
          `UPDATE sentier
              SET denivele_positif = 2000,
                  denivele_negatif = 1900,
                  trace = ST_SetSRID(ST_GeomFromGeoJSON($2), 4326)
            WHERE id = $1`,
          [ID_S3, traceBloqueeS3],
        );
        await configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      }
      case "s2_desactive_et_r11":
        await desactiverS2ParRadier();
        await creerAlerteR11SurS4(clientAdmin);
        await configurerMeteoPourVerdict(VERDICT_A_RISQUE);
        break;
      case "ouverts_favorable_r11":
        await creerAlerteR11SurS4(clientAdmin);
        await configurerMeteoPourVerdict(VERDICT_FAVORABLE);
        break;
      default: {
        const _exhaustive: never = situation.preparer;
        void _exhaustive;
      }
    }
  }

  async function valider(
    client: ClientTest,
    typeTrace: string,
    confirmation?: boolean,
  ): Promise<unknown> {
    const corps: Record<string, unknown> = { type: typeTrace };
    if (confirmation === true) {
      corps.confirmation = true;
    }
    const reponse = await client.fetch("/api/gpx/validation", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    expect(reponse.status).toBe(200);
    return reponse.json();
  }

  function assertSansAuteurNiMotifForcage(corps: unknown): void {
    const texte = texteAgrege(corps);
    expect(texte).not.toContain(MOTIF_FORCAGE_S3);
    expect(texte).not.toContain(COMPTE_ADMIN.identifiant);
  }

  it.each(SITUATIONS)(
    "test_CASE_GPX_03_confirmation_exigee_apres_rappel_alertes_verdict_situation_$n",
    async (situation) => {
      await preparerSituation(situation);

      // Session neuve Julien pour chaque situation (revue CASE)
      const client = creerClientTest(adresse);
      await creerCompte(client, COMPTE_JULIEN);
      await attribuerRole(COMPTE_JULIEN.identifiant, ROLE_UTILISATEUR);
      await connecter(client, COMPTE_JULIEN);
      await afficherRechercheOuSuggestion(client, situation);

      // --- Demande sans confirmer ---
      const corpsSansConfirmation = await valider(client, situation.typeTrace);
      assertSansAuteurNiMotifForcage(corpsSansConfirmation);

      const issue1 = lireIssue(corpsSansConfirmation);

      if (situation.confirmationAttendue) {
        // Situations 1 à 7 : confirmation requise, aucun tracé validé
        expect(estConfirmationRequise(issue1)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(false);

        const rappel = texteAgrege(corpsSansConfirmation).toLocaleLowerCase(
          "fr-FR",
        );

        if (situation.rappelS2) {
          expect(rappel).toMatch(/s2|radier/);
        }
        if (situation.rappelAlerteR11) {
          expect(rappel).toContain(TEXTE_ALERTE_R11.toLocaleLowerCase("fr-FR"));
        }
        if (situation.rappelVerdict && situation.verdictAttenduDansRappel) {
          const verdict = situation.verdictAttenduDansRappel.replace(/_/g, " ");
          expect(rappel).toMatch(
            new RegExp(
              situation.verdictAttenduDansRappel.replace(/_/g, "[_\\s]?") +
                "|" +
                verdict,
              "i",
            ),
          );
        }
        if (situation.rappelVigilancePrioritaire) {
          expect(rappel).toMatch(/vigilance/);
        }

        // --- Renouvellement avec confirmation → tracé validé ---
        const corpsAvecConfirmation = await valider(
          client,
          situation.typeTrace,
          true,
        );
        assertSansAuteurNiMotifForcage(corpsAvecConfirmation);
        expect(estValide(lireIssue(corpsAvecConfirmation))).toBe(true);
        expect(contientTraceValide(corpsAvecConfirmation)).toBe(true);
      } else {
        // Situation 8 : alerte R-11 seule, sentiers ouverts, verdict favorable
        // → validée directement (échoue si confirmation exigée à tort)
        expect(estConfirmationRequise(issue1)).toBe(false);
        expect(estValide(issue1)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(true);
      }
    },
  );
});
