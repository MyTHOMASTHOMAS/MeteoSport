/**
 * CASE-GPX-14 — Sentiers signalés dans la mention et relecture au
 * téléchargement (SPEC-GPX-02 AC-8, R-02, R-08, R-19, SPEC-TRAIL-07 AC-8/AC-9).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 *
 * Niveau intégration API (ADR-011 pts 2, 6, 9, 14) : `creerApplication` +
 * `Horloge` pilotable + `SourceSimulee` + forçage admin ; validation à 06h00,
 * changement 06h10, téléchargement 06h20 sans nouvelle recherche.
 * Hors portée : relecture à la validation (`CASE-GPX-06`), points d'eau
 * (`CASE-GPX-11`), choix du nouveau conseillé (`TRAIL`), écran UI annulée,
 * moyen exact de confirmation au téléchargement (non fixé signatures).
 *
 * Imports imaginés (tdd/docs/signature/) :
 * - `creerApplication` ← `server/src/app.js`
 * - `Horloge` ← SRV-TYP-001
 * - Routes GPX SRV-CTL-009 ; TRAIL SRV-CTL-004 ; forçage SRV-CTL-010
 * - Services SRV-SVC-034/035 ; domaine SRV-DOM-026
 * - Constantes SHD-CST-001/003/004 ; helpers ADR-011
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
import { enTexte } from "../../../../tests/helpers/texte.helper.js";

/** Données CASE — validation 06h00, changement 06h10, téléchargement 06h20. */
const INSTANT_VALIDATION_ISO = "2027-01-15T06:00:00.000+04:00";
const INSTANT_CHANGEMENT_ISO = "2027-01-15T06:10:00.000+04:00";
const INSTANT_TELECHARGEMENT_ISO = "2027-01-15T06:20:00.000+04:00";

const COMPTE_JULIEN = Object.freeze({
  identifiant: "julien@exemple.re",
  motDePasse: "Sentier-2026",
});

/** Données CASE — auteur / motif du forçage (jamais exposés, R-08). */
const AUTEUR_FORCAGE = "admin@exemple.re";
const MOTIF_FORCAGE = "Travaux ONF";

const COMPTE_ADMIN = Object.freeze({
  identifiant: AUTEUR_FORCAGE,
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

const ID_S1 = uuidTest("gpx14-sentier-s1");
const ID_S2 = uuidTest("gpx14-sentier-s2");
const ID_S3 = uuidTest("gpx14-sentier-s3");
const ID_S3_PRIME = uuidTest("gpx14-sentier-s3-prime");
const ID_S6 = uuidTest("gpx14-sentier-s6");
const ID_J_A = uuidTest("gpx14-jonction-a");
const ID_J_B = uuidTest("gpx14-jonction-b");
const ID_J_C = uuidTest("gpx14-jonction-c");
const ID_J_D = uuidTest("gpx14-jonction-d");
const ID_PARCOURS_S1_S2 = uuidTest("gpx14-pilote-s1-s2");
const ID_PARCOURS_S1_S3 = uuidTest("gpx14-pilote-s1-s3");
const ID_PARCOURS_S6_S3P = uuidTest("gpx14-pilote-s6-s3p");
const ID_CRITERE_S2 = uuidTest("gpx14-critere-s2");
const ID_CRITERE_S3 = uuidTest("gpx14-critere-s3");
const ID_VIGILANCE_ORANGE = uuidTest("gpx14-vigilance-orange");
const ZONE_SECTEUR = "gpx14-zone-secteur";
const ZONE_CRITERE_S2 = "gpx14-zone-critere-s2";
const ZONE_CRITERE_S3 = "gpx14-zone-critere-s3";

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

type OutcomeTelechargement =
  "annulation" | "confirmation_requise" | "fichier_direct";

type Situation = {
  readonly n: number;
  readonly typeTrace: string;
  readonly outcome: OutcomeTelechargement;
  readonly changement:
    | "s2_force_ferme"
    | "s3_desactive_regle"
    | "s3_source_panne"
    | "s1_source_panne"
    | "verdict_a_risque"
    | "vigilance_majeure"
    | "s2_force_a_validation"
    | "aucun";
  /** Situations 2 et 3 : S2 désactivé pour afficher le trajet conseillé. */
  readonly s2DesactivePourConseille: boolean;
};

const SITUATIONS: readonly Situation[] = Object.freeze([
  Object.freeze({
    n: 1,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "annulation",
    changement: "s2_force_ferme",
    s2DesactivePourConseille: false,
  }),
  Object.freeze({
    n: 2,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    outcome: "annulation",
    changement: "s3_desactive_regle",
    s2DesactivePourConseille: true,
  }),
  Object.freeze({
    n: 3,
    typeTrace: TYPE_TRAJET_CONSEILLE,
    outcome: "annulation",
    changement: "s3_source_panne",
    s2DesactivePourConseille: true,
  }),
  Object.freeze({
    n: 4,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "s1_source_panne",
    s2DesactivePourConseille: false,
  }),
  Object.freeze({
    n: 5,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "verdict_a_risque",
    s2DesactivePourConseille: false,
  }),
  Object.freeze({
    n: 6,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "confirmation_requise",
    changement: "vigilance_majeure",
    s2DesactivePourConseille: false,
  }),
  Object.freeze({
    n: 7,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "fichier_direct",
    changement: "s2_force_a_validation",
    s2DesactivePourConseille: false,
  }),
  Object.freeze({
    n: 8,
    typeTrace: TYPE_TRAJET_CHOISI,
    outcome: "fichier_direct",
    changement: "aucun",
    s2DesactivePourConseille: false,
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

function texteAgrege(valeur: unknown): string {
  return JSON.stringify(valeur ?? {});
}

function lireIssue(corps: unknown): string {
  if (corps === null || typeof corps !== "object") {
    return "";
  }
  const e = corps as Record<string, unknown>;
  return enTexte(e.issue ?? e.statut ?? e.resultat ?? "");
}

function estConfirmationRequise(issue: string): boolean {
  return /confirm/i.test(issue);
}

function estAnnule(issue: string, corps: unknown): boolean {
  const t = `${issue} ${texteAgrege(corps)}`.toLocaleLowerCase("fr-FR");
  return /annul|refus|recalcul|invalide/.test(t);
}

function contientTraceValide(corps: unknown): boolean {
  if (corps === null || typeof corps !== "object") {
    return false;
  }
  const e = corps as Record<string, unknown>;
  for (const c of [e.traceValide, e.trace_valide]) {
    if (c !== null && typeof c === "object") {
      return true;
    }
  }
  return false;
}

function estContenuGpx(texte: string): boolean {
  const t = texte.toLowerCase();
  return t.includes("<gpx") || t.includes("<trk") || t.includes("<?xml");
}

function mentionDuFichier(xml: string): string {
  const m = /<metadata[\s\S]*?<desc>([\s\S]*?)<\/desc>/i.exec(xml);
  return m?.[1] ?? "";
}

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

function contientAuteurOuMotif(texte: string): boolean {
  const t = texte.toLocaleLowerCase("fr-FR");
  return (
    t.includes(AUTEUR_FORCAGE.toLowerCase()) ||
    t.includes("travaux onf") ||
    t.includes(MOTIF_FORCAGE.toLowerCase())
  );
}

describe("CASE-GPX-14 — relecture au téléchargement et sentiers signalés", () => {
  let adresse: string;
  let fermerServeur: () => Promise<void>;
  let accesBdd: AccesBdd;
  let horloge: HorlogePilotable;
  let sourceMeteo: SourceSimulee;
  let sourceVigilances: SourceSimulee;
  let sourceEtatsSentiers: SourceSimulee;

  beforeAll(async () => {
    horloge = creerHorlogePilotable(INSTANT_VALIDATION_ISO);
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
          identifiant: "verdict-test-gpx-14",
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
    horloge.fixer(INSTANT_VALIDATION_ISO);
    await reinitialiserBaseTest(accesBdd);
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_SECTEUR]: Object.freeze({ pluieMm: 0, ventKmh: 10 }),
        }),
      }),
      INSTANT_VALIDATION_ISO,
    );
    sourceVigilances.repondre(
      Object.freeze({ vigilances: Object.freeze([]) }),
      INSTANT_VALIDATION_ISO,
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
      INSTANT_VALIDATION_ISO,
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
       VALUES ($1, 'Secteur GPX 14', 'commune', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 0, 2000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_SECTEUR, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(ZONE_SECTEUR, 0, 10, INSTANT_VALIDATION_ISO);

    await accesBdd.query(
      `INSERT INTO activite (id, type_activite, nom, maj_le)
       VALUES
         ($1, 'sentier', 'S1', $6::timestamptz),
         ($2, 'sentier', 'S2', $6::timestamptz),
         ($3, 'sentier', 'S3', $6::timestamptz),
         ($4, 'sentier', 'S6', $6::timestamptz),
         ($5, 'sentier', 'S3-prime', $6::timestamptz)
       ON CONFLICT (id) DO NOTHING`,
      [ID_S1, ID_S2, ID_S3, ID_S6, ID_S3_PRIME, INSTANT_VALIDATION_ISO],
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
        INSTANT_VALIDATION_ISO,
      ],
    );
  }

  async function desactiverS2PourConseille(): Promise<void> {
    await accesBdd.query(
      `INSERT INTO zone_meteo (zone_id, nom, type_zone, emprise, altitude_min, altitude_max)
       VALUES ($1, 'Secteur radier S2', 'secteur_altitude', ST_SetSRID(ST_GeomFromGeoJSON($2), 4326), 2000, 3000)
       ON CONFLICT (zone_id) DO NOTHING`,
      [ZONE_CRITERE_S2, GEOJSON_EMPRISE_REUNION],
    );
    await insererSerieMeteoZone(
      ZONE_CRITERE_S2,
      50,
      10,
      INSTANT_VALIDATION_ISO,
    );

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
      INSTANT_VALIDATION_ISO,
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
    heureDepart: INSTANT_VALIDATION_ISO,
    heureModifiee: false,
    typeSortie: TYPE_SORTIE_ALLER_SIMPLE,
    deniveleAccepte: 1500,
  });

  async function rechercherEtAfficher(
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

  async function forcerS2Ferme(clientAdmin: ClientTest): Promise<void> {
    const r = await clientAdmin.fetch(`/api/admin/sentiers/${ID_S2}/forcage`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        etat: ETAT_SENTIER_FERME,
        expireLe: null,
        motif: MOTIF_FORCAGE,
      }),
    });
    expect(r.status).toBeLessThan(400);
  }

  async function appliquerChangementApresValidation(
    situation: Situation,
    clientAdmin: ClientTest,
  ): Promise<void> {
    if (situation.changement === "s2_force_a_validation") {
      return;
    }
    if (situation.changement === "aucun") {
      return;
    }

    horloge.fixer(INSTANT_CHANGEMENT_ISO);

    switch (situation.changement) {
      case "s2_force_ferme":
        await forcerS2Ferme(clientAdmin);
        break;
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
      case "s3_source_panne":
        sourceEtatsSentiers.etreEnPanne(INSTANT_VALIDATION_ISO);
        await accesBdd.query(
          `DELETE FROM etat_sentier_recu WHERE sentier_id = $1`,
          [ID_S3],
        );
        await accesBdd.query(
          `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
           VALUES ($1, 'etat_sentiers', $2, $3::timestamptz, 'panne')
           ON CONFLICT (source, secteur_id) DO UPDATE
             SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
          [SOURCE_ETATS_SENTIERS, ID_S3, INSTANT_VALIDATION_ISO],
        );
        break;
      case "s1_source_panne":
        sourceEtatsSentiers.etreEnPanne(INSTANT_VALIDATION_ISO);
        await accesBdd.query(
          `DELETE FROM etat_sentier_recu WHERE sentier_id = $1`,
          [ID_S1],
        );
        await accesBdd.query(
          `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
           VALUES ($1, 'etat_sentiers', $2, $3::timestamptz, 'panne')
           ON CONFLICT (source, secteur_id) DO UPDATE
             SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
          [SOURCE_ETATS_SENTIERS, ID_S1, INSTANT_VALIDATION_ISO],
        );
        break;
      case "verdict_a_risque":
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
      default: {
        const _e: never = situation.changement;
        void _e;
      }
    }
  }

  async function validerTrace(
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

  /**
   * Téléchargement — confirmation éventuelle via query (moyen non fixé par
   * les signatures ; la fiche exige seulement qu'aucun fichier ne parte sans elle).
   */
  async function telecharger(
    client: ClientTest,
    confirmation?: boolean,
  ): Promise<{
    statut: number;
    texte: string;
    contentType: string | null;
    json: unknown;
  }> {
    const url =
      confirmation === true
        ? "/api/gpx/telechargement?confirmation=true"
        : "/api/gpx/telechargement";
    const reponse = await client.fetch(url, { method: "GET" });
    const contentType = reponse.headers.get("content-type");
    const texte = await reponse.text();
    let json: unknown = null;
    if (contentType?.includes("json") || texte.trim().startsWith("{")) {
      try {
        json = JSON.parse(texte);
      } catch {
        json = null;
      }
    }
    return { statut: reponse.status, texte, contentType, json };
  }

  async function sessionContientTraceValide(
    client: ClientTest,
  ): Promise<boolean> {
    const verification = await telecharger(client, false);
    if (verification.statut === 404) {
      return false;
    }
    return !/aucun trac[ée] valid[ée]/i.test(verification.texte);
  }

  it.each(SITUATIONS)(
    "test_CASE_GPX_14_relecture_au_telechargement_et_sentiers_signales_situation_$n",
    async (situation) => {
      await preparerReferentiel();
      if (situation.s2DesactivePourConseille) {
        await desactiverS2PourConseille();
      }

      const clientAdmin = creerClientTest(adresse);
      await creerCompte(clientAdmin, COMPTE_ADMIN);
      await attribuerRole(COMPTE_ADMIN.identifiant, ROLE_ADMINISTRATEUR);
      await connecter(clientAdmin, COMPTE_ADMIN);

      horloge.fixer(INSTANT_VALIDATION_ISO);
      const client = creerClientTest(adresse);
      await creerCompte(client, COMPTE_JULIEN);
      await attribuerRole(COMPTE_JULIEN.identifiant, ROLE_UTILISATEUR);
      await connecter(client, COMPTE_JULIEN);
      await rechercherEtAfficher(client, situation);

      // Validation à 06h00 (situation 7 : S2 déjà forcé fermé + confirmation)
      if (situation.changement === "s2_force_a_validation") {
        await forcerS2Ferme(clientAdmin);
        const corps = await validerTrace(client, situation.typeTrace, true);
        expect(contientTraceValide(corps)).toBe(true);
      } else {
        const corps = await validerTrace(client, situation.typeTrace);
        expect(contientTraceValide(corps)).toBe(true);
      }

      // Changement à 06h10 (sauf 7 déjà forcé et 8 témoin)
      await appliquerChangementApresValidation(situation, clientAdmin);

      // Téléchargement à 06h20 sans nouvelle confirmation
      horloge.fixer(INSTANT_TELECHARGEMENT_ISO);
      const premier = await telecharger(client, false);
      const premierTexte = premier.texte;
      const premierJson = premier.json;
      const premierAgrege = `${premierTexte} ${texteAgrege(premierJson)}`;

      expect(contientAuteurOuMotif(premierAgrege)).toBe(false);

      if (situation.outcome === "annulation") {
        expect(estContenuGpx(premierTexte)).toBe(false);
        expect(
          estAnnule(lireIssue(premierJson), premierJson) ||
            premier.statut >= 400,
        ).toBe(true);

        if (situation.n === 2 || situation.n === 3) {
          const recalcule = extraireTrajetConseilleRecalcule(premierJson);
          expect(recalcule).toBeDefined();
          expect(emprunteS3(recalcule!)).toBe(false);
        }

        // Seconde demande : plus aucun fichier (validation annulée)
        const second = await telecharger(client, false);
        expect(estContenuGpx(second.texte)).toBe(false);
        expect(await sessionContientTraceValide(client)).toBe(false);
      } else if (situation.outcome === "confirmation_requise") {
        expect(estContenuGpx(premierTexte)).toBe(false);
        expect(
          estConfirmationRequise(lireIssue(premierJson)) ||
            /confirm/i.test(premierAgrege),
        ).toBe(true);
        // Validation conservée en session
        expect(await sessionContientTraceValide(client)).toBe(true);

        // Après confirmation : fichier produit
        const confirme = await telecharger(client, true);
        expect(confirme.statut).toBe(200);
        expect(estContenuGpx(confirme.texte)).toBe(true);
        expect(contientAuteurOuMotif(confirme.texte)).toBe(false);

        if (situation.n === 4) {
          // S1 à état inconnu : ni fermé ni désactivé → non nommé
          const mention = mentionDuFichier(confirme.texte).toLocaleLowerCase(
            "fr-FR",
          );
          expect(mention.includes("s1") || mention.includes(ID_S1)).toBe(false);
        }
      } else {
        // Situations 7 et 8 : fichier direct
        expect(premier.statut).toBe(200);
        expect(estContenuGpx(premierTexte)).toBe(true);
        expect(contientAuteurOuMotif(premierTexte)).toBe(false);

        const mention = mentionDuFichier(premierTexte);

        if (situation.n === 7) {
          expect(
            mention.includes("S2") ||
              mention.toLocaleLowerCase("fr-FR").includes("s2") ||
              mention.includes(ID_S2),
          ).toBe(true);
          expect(contientAuteurOuMotif(mention)).toBe(false);
        }

        if (situation.n === 8) {
          // Témoin : aucun sentier nommé dans la mention
          expect(mention).not.toMatch(/\bS[1236]\b/i);
          expect(mention.toLocaleLowerCase("fr-FR")).not.toContain(ID_S1);
          expect(mention.toLocaleLowerCase("fr-FR")).not.toContain(ID_S2);
          void VERDICT_FAVORABLE;
        }
      }
    },
  );
});
