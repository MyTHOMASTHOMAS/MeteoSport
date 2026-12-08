/**
 * CASE-GPX-06 — État, verdict et vigilances relus au moment de la validation
 * (SPEC-GPX-01 AC-6, R-02, R-19, SPEC-TRAIL-07 AC-8/AC-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` pilotable + `SourceSimulee` (`etreEnPanne`) + forçage admin ;
 * affichage puis changement puis validation **sans nouvelle recherche**.
 * Hors portée : situations déjà connues à l'affichage (`CASE-GPX-03`),
 * relecture au téléchargement (`CASE-GPX-14`), choix du nouveau conseillé /
 * calcul état inconnu (`TRAIL`/`CALC`).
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
  TYPE_SORTIE_ALLER_SIMPLE,
  TYPE_TRAJET_CHOISI,
  TYPE_TRAJET_CONSEILLE,
} from "@meteosport/shared/constants/trail.constants.js";
import {
  VERDICT_A_RISQUE,
  VERDICT_FAVORABLE,
} from "@meteosport/shared/constants/verdict.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Affichage — Données CASE : 15/01/2027 à 06h00 (La Réunion). */
const INSTANT_AFFICHAGE_ISO = "2027-01-15T06:00:00.000+04:00";
/** Changement — Données CASE : 06h10. */
const INSTANT_CHANGEMENT_ISO = "2027-01-15T06:10:00.000+04:00";
/** Validation — Données CASE : 06h15. */
const INSTANT_VALIDATION_ISO = "2027-01-15T06:15:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

const COMPTE_ADMIN = Object.freeze({
  identifiant: "admin.gpx06@exemple.re",
  motDePasse: "Mafate-2025",
});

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

const ID_S1 = uuidTest("gpx06-sentier-s1");
const ID_S2 = uuidTest("gpx06-sentier-s2");
const ID_S3 = uuidTest("gpx06-sentier-s3");
const ID_S3_PRIME = uuidTest("gpx06-sentier-s3-prime");
const ID_S6 = uuidTest("gpx06-sentier-s6");
const ID_J_A = uuidTest("gpx06-jonction-a");
const ID_J_B = uuidTest("gpx06-jonction-b");
const ID_J_C = uuidTest("gpx06-jonction-c");
const ID_J_D = uuidTest("gpx06-jonction-d");
const ID_PARCOURS_S1_S2 = uuidTest("gpx06-pilote-s1-s2");
const ID_PARCOURS_S1_S3 = uuidTest("gpx06-pilote-s1-s3");
const ID_PARCOURS_S6_S3P = uuidTest("gpx06-pilote-s6-s3p");
const ID_CRITERE_S2 = uuidTest("gpx06-critere-s2");
const ID_CRITERE_S3 = uuidTest("gpx06-critere-s3");
const ID_VIGILANCE_ORANGE = uuidTest("gpx06-vigilance-orange");
const ZONE_SECTEUR = "gpx06-zone-secteur";
const ZONE_CRITERE_S2 = "gpx06-zone-critere-s2";
const ZONE_CRITERE_S3 = "gpx06-zone-critere-s3";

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
const PT_D = Object.freeze({ lon: 55.37, lat: -20.952, alt: 250 });
const PT_S3_M = Object.freeze({ lon: 55.352, lat: -20.955, alt: 250 });

type ClientTest = ReturnType<typeof creerClientTest>;

type HorlogePilotable = Horloge & { fixer: (iso: string) => void };

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly outcome: "confirmation_requise" | "refus_recalcul" | "valide_direct";
  readonly changement:
    | "s2_force_ferme"
    | "s3_desactive_regle"
    | "s1_source_panne"
    | "s3_source_panne"
    | "verdict_a_risque"
    | "vigilance_majeure"
    | "aucun";
  /** Situations 2 et 4 : S2 déjà désactivé à l'affichage pour montrer le conseillé. */
  readonly s2DesactiveAAffichage: boolean;
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "s2_force_ferme",
    s2DesactiveAAffichage: false,
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    outcome: "refus_recalcul",
    changement: "s3_desactive_regle",
    s2DesactiveAAffichage: true,
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "s1_source_panne",
    s2DesactiveAAffichage: false,
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    outcome: "refus_recalcul",
    changement: "s3_source_panne",
    s2DesactiveAAffichage: true,
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "verdict_a_risque",
    s2DesactiveAAffichage: false,
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "vigilance_majeure",
    s2DesactiveAAffichage: false,
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "valide_direct",
    changement: "aucun",
    s2DesactiveAAffichage: false,
  }),
]);

function creerHorlogePilotable(isoInitial: string): HorlogePilotable {
  let instant = new Date(isoInitial);
  return {
    maintenant: () => new Date(instant.getTime()),
    fixer: (iso: string) => {
      instant = new Date(iso);
    },
  };
}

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

function estRefuse(issue: string): boolean {
  return /refus|reject|interdit|recalcul/i.test(issue);
}

function estValide(issue: string): boolean {
  return /valid/i.test(issue) && !estConfirmationRequise(issue);
}

/** Trajet conseillé recalculé renvoyé avec le refus (revue CASE). */
function extraireTrajetConseilleRecalcule(
  corps: unknown,
): Record<string, unknown> | undefined {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const e = corps as Record<string, unknown>;
  const candidats = [
    e.trajetConseille,
    e.trajet_conseille,
    e.trajetConseilleRecalcule,
    e.recalcul,
    (e.recalcul as Record<string, unknown> | undefined)?.trajetConseille,
  ];
  for (const c of candidats) {
    if (c !== null && typeof c === "object" && !Array.isArray(c)) {
      return c as Record<string, unknown>;
    }
  }
  return undefined;
}

function emprunteS3(trajet: Record<string, unknown>): boolean {
  const texte = texteAgrege(trajet);
  return (
    texte.includes(ID_S3) || /(?:^|[^a-z0-9-])s3(?![a-z0-9-])/i.test(texte)
  );
}

describe("CASE-GPX-06 — relecture état verdict vigilance à la validation", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;
  let sourceMeteo: SourceSimulee;
  let sourceVigilances: SourceSimulee;
  let sourceEtatsSentiers: SourceSimulee;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_AFFICHAGE_ISO);
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    sourceEtatsSentiers = creerSourceSimulee("etats-sentiers");

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        vigilances: sourceVigilances,
        etatsSentiers: sourceEtatsSentiers,
      },
      tablesRegles: {
        verdict: Object.freeze({
          identifiant: "verdict-test-gpx-06",
          version: "test-1",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "pluieMm",
              operateur: ">",
              seuil: 30,
              resultat: VERDICT_A_RISQUE,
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
    horloge.fixer(INSTANT_AFFICHAGE_ISO);
    await reinitialiserBaseTest(accesBdd);
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_SECTEUR]: Object.freeze({ pluieMm: 0, ventKmh: 10 }),
        }),
      }),
      INSTANT_AFFICHAGE_ISO,
    );
    sourceVigilances.repondre(
      Object.freeze({ vigilances: Object.freeze([]) }),
      INSTANT_AFFICHAGE_ISO,
    );
    sourceEtatsSentiers.repondre(
      Object.freeze({
        etats: Object.freeze({
          [ID_S1]: ETAT_SENTIER_OUVERT,
          [ID_S2]: ETAT_SENTIER_OUVERT,
          [ID_S3]: ETAT_SENTIER_OUVERT,
          [ID_S3_PRIME]: ETAT_SENTIER_OUVERT,
          [ID_S6]: ETAT_SENTIER_OUVERT,
        }),
      }),
      INSTANT_AFFICHAGE_ISO,
    );
  });

  async function insererSerieMeteoZone(
    zoneId: string,
    pluieMm: number,
    ventKmh: number,
    majLeIso: string,
  ): Promise<void> {
    for (const creneau of CRENEAUX_HORAIRES) {
      await accesBdd.query(
        `INSERT INTO serie_meteo (zone_id, creneau, type_donnee, valeur, source, maj_le)
         VALUES
           ($1, $2::timestamptz, 'pluie', $3, $5, $6::timestamptz),
           ($1, $2::timestamptz, 'vent', $4, $5, $6::timestamptz),
           ($1, $2::timestamptz, 'temperature', 22, $5, $6::timestamptz),
           ($1, $2::timestamptz, 'ensoleillement', 60, $5, $6::timestamptz)
         ON CONFLICT (zone_id, creneau, type_donnee) DO UPDATE
           SET valeur = EXCLUDED.valeur,
               source = EXCLUDED.source,
               maj_le = EXCLUDED.maj_le`,
        [zoneId, creneau, pluieMm, ventKmh, SOURCE_METEO, majLeIso],
      );
    }
  }

  async function preparerReferentiel(): Promise<void> {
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
       VALUES ($1, 'Secteur GPX 06', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0, 10, INSTANT_AFFICHAGE_ISO);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $6::timestamptz),
         ($2, 'sentier', 'S2', $6::timestamptz),
         ($3, 'sentier', 'S3', $6::timestamptz),
         ($4, 'sentier', 'S6', $6::timestamptz),
         ($5, 'sentier', 'S3-prime', $6::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S3, ID_S6, ID_S3_PRIME, INSTANT_AFFICHAGE_ISO],
    );

    await accesBdd.query(
      `INSERT INTO sentier (
         id, type_activite, cotation, trace, longueur, denivele_positif, denivele_negatif
       ) VALUES
         ($1, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 1900, 100, 0),
         ($3, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($4), 4326), 1900, 100, 0),
         ($5, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($6), 4326), 2600, 100, 0),
         ($7, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($8), 4326), 3500, 100, 0),
         ($9, 'sentier', 'facile', ST_SetSRID(ST_GeomFromGeoJSON($10), 4326), 3500, 100, 0)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_S1,
        geoJsonLineStringZ([PT_A, PT_B]),
        ID_S2,
        geoJsonLineStringZ([PT_B, PT_C]),
        ID_S3,
        geoJsonLineStringZ([PT_B, PT_S3_M, PT_C]),
        ID_S6,
        geoJsonLineStringZ([PT_A, PT_D]),
        ID_S3_PRIME,
        geoJsonLineStringZ([PT_D, PT_C]),
      ],
    );

    await accesBdd.query(
      `INSERT INTO point_jonction (id, position)
       VALUES
         ($1, ST_SetSRID(ST_MakePoint($2, $3, $4), 4326)),
         ($5, ST_SetSRID(ST_MakePoint($6, $7, $8), 4326)),
         ($9, ST_SetSRID(ST_MakePoint($10, $11, $12), 4326)),
         ($13, ST_SetSRID(ST_MakePoint($14, $15, $16), 4326))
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
        ID_J_D,
        PT_D.lon,
        PT_D.lat,
        PT_D.alt,
      ],
    );

    await accesBdd.query(
      `INSERT INTO jonction_sentier (jonction_id, sentier_id)
       VALUES
         ($1, $5),
         ($1, $8),
         ($2, $5),
         ($2, $6),
         ($2, $7),
         ($3, $6),
         ($3, $7),
         ($3, $9),
         ($4, $8),
         ($4, $9)
       ON CONFLICT DO NOTHING`,
      [ID_J_A, ID_J_B, ID_J_C, ID_J_D, ID_S1, ID_S2, ID_S3, ID_S6, ID_S3_PRIME],
    );

    await accesBdd.query(
      `INSERT INTO parcours_pilote (id, nom)
       VALUES
         ($1, 'La Possession → Mafate'),
         ($2, 'Roche Écrite'),
         ($3, 'Piton des Neiges')
       ON CONFLICT (id) DO NOTHING`,
      [ID_PARCOURS_S1_S2, ID_PARCOURS_S1_S3, ID_PARCOURS_S6_S3P],
    );

    await accesBdd.query(
      `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
       VALUES
         ($1, 1, $4),
         ($1, 2, $5),
         ($2, 1, $4),
         ($2, 2, $6),
         ($3, 1, $7),
         ($3, 2, $8)
       ON CONFLICT DO NOTHING`,
      [
        ID_PARCOURS_S1_S2,
        ID_PARCOURS_S1_S3,
        ID_PARCOURS_S6_S3P,
        ID_S1,
        ID_S2,
        ID_S3,
        ID_S6,
        ID_S3_PRIME,
      ],
    );

    await accesBdd.query(
      `INSERT INTO etat_sentier_recu (sentier_id, source, etat, maj_le)
       VALUES
         ($1, $6, $7, $8::timestamptz),
         ($2, $6, $7, $8::timestamptz),
         ($3, $6, $7, $8::timestamptz),
         ($4, $6, $7, $8::timestamptz),
         ($5, $6, $7, $8::timestamptz)
       ON CONFLICT (sentier_id, source) DO UPDATE
         SET etat = EXCLUDED.etat, maj_le = EXCLUDED.maj_le`,
      [
        ID_S1,
        ID_S2,
        ID_S3,
        ID_S6,
        ID_S3_PRIME,
        SOURCE_ETATS_SENTIERS,
        ETAT_SENTIER_OUVERT,
        INSTANT_AFFICHAGE_ISO,
      ],
    );
  }

  async function desactiverS2AAffichage(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur radier S2', 'secteur_altitude', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 3000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_CRITERE_S2, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_CRITERE_S2, 50, 10, INSTANT_AFFICHAGE_ISO);

    await accesBdd.query(
      `INSERT INTO critere_securite (
         id, sentier_id, sensibilite, condition, zone_id, valide_recette
       ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
       ON CONFLICT (id) DO NOTHING`,
      [
        ID_CRITERE_S2,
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
        ZONE_CRITERE_S2,
      ],
    );

    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_SECTEUR]: Object.freeze({ pluieMm: 0, ventKmh: 10 }),
          [ZONE_CRITERE_S2]: Object.freeze({ pluieMm: 50, ventKmh: 10 }),
        }),
      }),
      INSTANT_AFFICHAGE_ISO,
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

  const CORPS_RECHERCHE = Object.freeze({
    depart: Object.freeze({
      latitude: PT_A.lat,
      longitude: PT_A.lon,
      libelle: "La Possession",
    }),
    arrivee: Object.freeze({
      latitude: PT_C.lat,
      longitude: PT_C.lon,
      libelle: "Mafate",
    }),
    heureDepart: INSTANT_AFFICHAGE_ISO,
    heureModifiee: false,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 1500,
  });

  async function afficherRecherche(
    client: ClientTest,
    situation: Situation,
  ): Promise<void> {
    const recherche = await client.fetch("/api/trail/recherche", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(CORPS_RECHERCHE),
    });
    expect(recherche.status).toBe(200);

    if (situation.typeTrace === TYPE_TRAJET_CONSEILLE) {
      const conseille = await client.fetch("/api/trail/trajet-conseille", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(CORPS_RECHERCHE),
      });
      expect(conseille.status).toBe(200);
    }
  }

  async function appliquerChangement(
    situation: Situation,
    clientAdmin: ClientTest,
  ): Promise<void> {
    horloge.fixer(INSTANT_CHANGEMENT_ISO);

    switch (situation.changement) {
      case "s2_force_ferme": {
        const r = await clientAdmin.fetch(
          `/api/admin/sentiers/${ID_S2}/forcage`,
          {
            method: "PUT",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              etat: ETAT_SENTIER_FERME,
              expireLe: null,
              motif: "Forcage test CASE-GPX-06",
            }),
          },
        );
        expect(r.status).toBeLessThan(400);
        break;
      }
      case "s3_desactive_regle": {
        await accesBdd.query(
          `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
           VALUES ($1, 'Secteur critère S3', 'secteur_altitude', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 3000, 4000)
           ON CONFLICT (zone_id) DO NOTHING`,
          [ZONE_CRITERE_S3, GEOJSON_EMPRISE_REUNION],
        );
        await insererSerieMeteoZone(
          ZONE_CRITERE_S3,
          50,
          10,
          INSTANT_CHANGEMENT_ISO,
        );

        await accesBdd.query(
          `INSERT INTO critere_securite (
             id, sentier_id, sensibilite, condition, zone_id, valide_recette
           ) VALUES ($1, $2, $3, $4::jsonb, $5, TRUE)
           ON CONFLICT (id) DO NOTHING`,
          [
            ID_CRITERE_S3,
            ID_S3,
            "regle de securite",
            JSON.stringify({
              donnee: "pluie",
              agregation: "valeur_a_heure_passage",
              operateur: ">",
              seuil: 10,
              unite: "mm",
              resultat: "desactive",
            }),
            ZONE_CRITERE_S3,
          ],
        );

        sourceMeteo.repondre(
          Object.freeze({
            zones: Object.freeze({
              [ZONE_SECTEUR]: Object.freeze({ pluieMm: 0, ventKmh: 10 }),
              [ZONE_CRITERE_S2]: Object.freeze({ pluieMm: 50, ventKmh: 10 }),
              [ZONE_CRITERE_S3]: Object.freeze({ pluieMm: 50, ventKmh: 10 }),
            }),
          }),
          INSTANT_CHANGEMENT_ISO,
        );
        break;
      }
      case "s1_source_panne":
        // ADR-011 pt 9 : source d'état S1 indisponible → état inconnu
        sourceEtatsSentiers.etreEnPanne(INSTANT_AFFICHAGE_ISO);
        await accesBdd.query(
          `DELETE FROM etat_sentier_recu WHERE sentier_id = $1`,
          [ID_S1],
        );
        await accesBdd.query(
          `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
           VALUES ($1, 'etat_sentiers', $2, $3::timestamptz, 'panne')
           ON CONFLICT (source, secteur_id) DO UPDATE
             SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
          [SOURCE_ETATS_SENTIERS, ID_S1, INSTANT_AFFICHAGE_ISO],
        );
        break;
      case "s3_source_panne":
        sourceEtatsSentiers.etreEnPanne(INSTANT_AFFICHAGE_ISO);
        await accesBdd.query(
          `DELETE FROM etat_sentier_recu WHERE sentier_id = $1`,
          [ID_S3],
        );
        await accesBdd.query(
          `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
           VALUES ($1, 'etat_sentiers', $2, $3::timestamptz, 'panne')
           ON CONFLICT (source, secteur_id) DO UPDATE
             SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
          [SOURCE_ETATS_SENTIERS, ID_S3, INSTANT_AFFICHAGE_ISO],
        );
        break;
      case "verdict_a_risque":
        // Pluie au-dessus du seuil — moteurs CALC produisent « à risque »
        await insererSerieMeteoZone(
          ZONE_SECTEUR,
          45,
          20,
          INSTANT_CHANGEMENT_ISO,
        );
        sourceMeteo.repondre(
          Object.freeze({
            zones: Object.freeze({
              [ZONE_SECTEUR]: Object.freeze({ pluieMm: 45, ventKmh: 20 }),
            }),
          }),
          INSTANT_CHANGEMENT_ISO,
        );
        break;
      case "vigilance_majeure":
        await accesBdd.query(
          `INSERT INTO vigilance (id, zone_id, niveau, debut, fin, source, maj_le)
           VALUES ($1, $2, 'orange', $3::timestamptz, NULL, $4, $3::timestamptz)
           ON CONFLICT (id) DO NOTHING`,
          [
            ID_VIGILANCE_ORANGE,
            ZONE_SECTEUR,
            INSTANT_CHANGEMENT_ISO,
            SOURCE_VIGILANCES,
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
          INSTANT_CHANGEMENT_ISO,
        );
        break;
      case "aucun":
        break;
      default: {
        const _e: never = situation.changement;
        void _e;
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

  it.each(SITUATIONS)(
    "test_CASE_GPX_06_relecture_etat_verdict_vigilance_a_la_validation_situation_$n",
    async (situation) => {
      await preparerReferentiel();
      if (situation.s2DesactiveAAffichage) {
        await desactiverS2AAffichage();
      }

      const clientAdmin = creerClientTest(adresse);
      await creerCompte(clientAdmin, COMPTE_ADMIN);
      await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
      await connecter(clientAdmin, COMPTE_ADMIN);

      // --- 06h00 : affichage (recherche + éventuel trajet conseillé) ---
      horloge.fixer(INSTANT_AFFICHAGE_ISO);
      const client = creerClientTest(adresse);
      await creerCompte(client, COMPTE_JULIEN);
      await attribuerRole(COMPTE_JULIEN.identifiant, ROLE_UTILISATEUR);
      await connecter(client, COMPTE_JULIEN);
      await afficherRecherche(client, situation);

      // --- 06h10 : changement (sources / forçage / horloge) ---
      await appliquerChangement(situation, clientAdmin);

      // --- 06h15 : validation sans nouvelle recherche ---
      horloge.fixer(INSTANT_VALIDATION_ISO);
      const corpsSansConfirmation = await valider(client, situation.typeTrace);
      const issue = lireIssue(corpsSansConfirmation);
      const rappel = texteAgrege(corpsSansConfirmation).toLocaleLowerCase(
        "fr-FR",
      );

      if (situation.outcome === "confirmation_requise") {
        expect(estConfirmationRequise(issue)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(false);

        if (situation.changement === "s2_force_ferme") {
          expect(rappel).toMatch(/ferm|s2/);
        }
        if (situation.changement === "s1_source_panne") {
          expect(rappel).toMatch(/inconnu|indisponible|s1/);
        }
        if (situation.changement === "verdict_a_risque") {
          expect(rappel).toMatch(
            new RegExp(
              VERDICT_A_RISQUE.replace(/_/g, "[_\\s]?") + "|risque",
              "i",
            ),
          );
        }
        if (situation.changement === "vigilance_majeure") {
          expect(rappel).toMatch(/vigilance/);
        }

        const corpsConfirme = await valider(client, situation.typeTrace, true);
        expect(estValide(lireIssue(corpsConfirme))).toBe(true);
        expect(contientTraceValide(corpsConfirme)).toBe(true);
      } else if (situation.outcome === "refus_recalcul") {
        expect(estRefuse(issue) || /recalcul/i.test(issue)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(false);

        const recalcule = extraireTrajetConseilleRecalcule(
          corpsSansConfirmation,
        );
        expect(recalcule).toBeDefined();
        // Trajet conseillé recalculé n'emprunte pas S3 (Résultat attendu)
        expect(emprunteS3(recalcule!)).toBe(false);
        // Pas traité comme trajet choisi (averti) — échoue si confirmation seule
        expect(estConfirmationRequise(issue) && !estRefuse(issue)).toBe(false);
      } else {
        // Situation 7 témoin : aucun changement → validée directement
        expect(estConfirmationRequise(issue)).toBe(false);
        expect(estValide(issue)).toBe(true);
        expect(contientTraceValide(corpsSansConfirmation)).toBe(true);
        void VERDICT_FAVORABLE;
      }
    },
  );
});
