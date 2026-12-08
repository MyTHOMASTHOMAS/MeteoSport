/**
 * CASE-COMP-02 — Double défavorable, vigilance officielle majeure
 * et indisponibilité des vigilances dans le comparateur
 * (REQ-028, R-19, R-07, AC-1..AC-7).
 * Phase rouge TDD : le code applicatif n'existe pas encore.
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import {
  ACTIVITE_PECHE,
  ACTIVITE_TRAIL,
} from "@meteosport/shared/constants/sport.constants.js";
import { FUSEAU_REUNION } from "@meteosport/shared/constants/territory.constants.js";
import {
  ETAT_SENTIER_FERME,
  ETAT_SENTIER_OUVERT,
} from "@meteosport/shared/constants/trail.constants.js";

import { creerApplication } from "../../../src/app.js";
import type { Horloge } from "../../../src/types/clock.types.js";
import { creerClientTest } from "../../helpers/creer-client-test.js";
import { creerDependancesTest } from "../../helpers/creer-dependances-test.js";
import { reinitialiserBaseTest } from "../../helpers/reinitialiser-base-test.js";
import type { AccesBdd } from "../../../src/types/database.types.js";

/** Horloge CASE : 2026-06-15T09:00:00+04:00 (TZ=UTC). */
const INSTANT_FIXE_ISO = "2026-06-15T09:00:00.000+04:00";
const DATE_EVALUEE = "2026-06-15";

const ZONE_HAUTS_OUEST = "HAUTS-OUEST";
const ZONE_OUEST_COTIER = "OUEST-COTIER";

const SAINT_PAUL = Object.freeze({
  latitude: -21.0097,
  longitude: 55.2706,
});

const KM_PAR_DEG_LAT = 111;

function decalerNord(
  origine: { latitude: number; longitude: number },
  km: number,
): { latitude: number; longitude: number } {
  return Object.freeze({
    latitude: origine.latitude + km / KM_PAR_DEG_LAT,
    longitude: origine.longitude,
  });
}

function decalerEst(
  origine: { latitude: number; longitude: number },
  km: number,
): { latitude: number; longitude: number } {
  const cosLat = Math.cos((origine.latitude * Math.PI) / 180);
  return Object.freeze({
    latitude: origine.latitude,
    longitude: origine.longitude + km / (KM_PAR_DEG_LAT * cosLat),
  });
}

function uuidTest(cle: string): string {
  const h = [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35];
  for (let i = 0; i < cle.length; i += 1) {
    const code = cle.charCodeAt(i);
    h[0] = Math.imul((h[0] ?? 0) ^ code, 0x01000193) >>> 0;
    h[1] = Math.imul((h[1] ?? 0) ^ (code + i), 0x85ebca6b) >>> 0;
    h[2] = Math.imul((h[2] ?? 0) ^ (code * 31 + i), 0xc2b2ae35) >>> 0;
    h[3] = Math.imul((h[3] ?? 0) ^ (code * 131 + i + 7), 0x27d4eb2f) >>> 0;
  }
  const hex = h.map((n) => n.toString(16).padStart(8, "0")).join("");
  const variante = ((Number.parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80)
    .toString(16)
    .padStart(2, "0");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variante}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
}

/** Sentiers / spots proches uniquement (Données CASE-COMP-02). */
const ID_T1 = uuidTest("comp02-trail-t1");
const ID_T2 = uuidTest("comp02-trail-t2");
const ID_SP1 = uuidTest("comp02-spot-sp1");
const ID_SP2 = uuidTest("comp02-spot-sp2");
const ID_JONCTION_SP = uuidTest("comp02-jonction-sp");
const ID_JONCTION_T1 = uuidTest("comp02-jonction-t1");
const ID_JONCTION_T2 = uuidTest("comp02-jonction-t2");
const ID_ADMIN_FORCAGE = uuidTest("comp02-admin-forcage");
const ID_PARCOURS_PILOTE = uuidTest("comp02-parcours-pilote");

const POS_T1 = decalerNord(SAINT_PAUL, 6);
const POS_T2 = decalerNord(SAINT_PAUL, 12);
const POS_SP1 = decalerEst(SAINT_PAUL, 5);
const POS_SP2 = decalerEst(SAINT_PAUL, 10);

const SEUIL_EQUIVALENCE_R12 = 10;
const SEUIL_PECHE_DEFAVORABLE = 40;
const SEUIL_VENT_INCONFORT_KMH = 40;
const SEUIL_PLUIES_RISQUE_MM = 50;
const PLUIES_SIMULEES_B_PRIME_MM = 80;
const RAYON_PROCHES_KM = 15;
const PENALITE_PAR_CRITERE = 25;

const TABLE_COMPARATEUR_TEST = Object.freeze({
  identifiant: "comparateur-test-case-comp-02",
  version: "test-1",
  formuleScoreCandidat: Object.freeze({
    base: 100,
    penaliteParCritereDefavorable: PENALITE_PAR_CRITERE,
    scoreARisque: 0,
  }),
  aggregationActivite: "meilleur_score_candidats_proches",
  pecheDefavorableSous: SEUIL_PECHE_DEFAVORABLE,
  trailDefavorableSiTousAuMoinsDefavorables: true,
});

const MAJ_METEO_ISO = "2026-06-15T08:00:00.000+04:00";
const MAJ_MARINES_ISO = "2026-06-15T07:30:00.000+04:00";
const MAJ_VIGILANCES_ISO = "2026-06-15T08:30:00.000+04:00";
const MAJ_VIGILANCES_PERIMEE_ISO = "2026-06-14T17:00:00.000+04:00";

const COMPTE_UTILISATEUR = Object.freeze({
  identifiant: "utilisateur.comp02@exemple.re",
  motDePasse: "Sentier-2026",
});

const CORPS_COMPARATEUR = Object.freeze({
  depart: SAINT_PAUL,
  dureeMinutes: 120,
  heureDebut: null,
});

const CHEMIN_COMPARATEUR = "/api/comparateur";

type ClientTest = ReturnType<typeof creerClientTest>;

type SourceSimulee = {
  readonly id: string;
  repondre: (donnees: unknown, dateProducteur: string) => void;
  etreEnPanne: (derniereDateConnue?: string | null) => void;
  atteindreQuota: () => void;
};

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

function assertCorpsMessageSeul(corps: unknown): void {
  expect(corps).toEqual({ message: expect.any(String) as unknown });
  const enregistre = corps as { message: string };
  expect(Object.keys(enregistre)).toEqual(["message"]);
  expect(enregistre.message.length).toBeGreaterThan(0);
}

function collecterChaines(valeur: unknown, acc: string[] = []): string[] {
  if (valeur === null || valeur === undefined) {
    return acc;
  }
  if (typeof valeur === "string") {
    acc.push(valeur);
    return acc;
  }
  if (Array.isArray(valeur)) {
    for (const element of valeur) {
      collecterChaines(element, acc);
    }
    return acc;
  }
  if (typeof valeur === "object") {
    for (const contenu of Object.values(valeur as Record<string, unknown>)) {
      collecterChaines(contenu, acc);
    }
  }
  return acc;
}

function texteAgrege(corps: unknown): string {
  return collecterChaines(corps).join("\n");
}

function lireChamp(corps: unknown, ...cles: string[]): unknown {
  if (corps === null || typeof corps !== "object") {
    return undefined;
  }
  const enregistre = corps as Record<string, unknown>;
  for (const cle of cles) {
    if (cle in enregistre) {
      return enregistre[cle];
    }
  }
  return undefined;
}

function lirePeche(corps: unknown): Record<string, unknown> | undefined {
  const peche = lireChamp(corps, "peche", "pêche");
  if (peche !== null && typeof peche === "object" && !Array.isArray(peche)) {
    return peche as Record<string, unknown>;
  }
  return undefined;
}

function lireBooleen(corps: unknown, ...cles: string[]): boolean | undefined {
  const valeur = lireChamp(corps, ...cles);
  return typeof valeur === "boolean" ? valeur : undefined;
}

async function postJson(
  client: ClientTest,
  chemin: string,
  corps: unknown,
): Promise<{ statut: number; corps: unknown }> {
  const reponse = await client.fetch(chemin, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(corps),
  });
  const texte = await reponse.text();
  let parse: unknown = null;
  if (texte.length > 0) {
    try {
      parse = JSON.parse(texte) as unknown;
    } catch {
      parse = texte;
    }
  }
  return { statut: reponse.status, corps: parse };
}

async function creerCompte(client: ClientTest): Promise<void> {
  const reponse = await client.fetch("/api/auth/inscription", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
      attestationAge: true,
      acceptationCgu: true,
      consentement: true,
      classementSports: [ACTIVITE_TRAIL, ACTIVITE_PECHE],
    }),
  });
  expect(reponse.status).toBeLessThan(500);
}

async function connecter(client: ClientTest): Promise<void> {
  const reponse = await client.fetch("/api/auth/connexion", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      identifiant: COMPTE_UTILISATEUR.identifiant,
      motDePasse: COMPTE_UTILISATEUR.motDePasse,
    }),
  });
  expect(reponse.status).toBe(200);
}

/**
 * Critères défavorables injectés pour un sentier (vent / pluie / chaleur).
 * `nb` = 0 → aucun ; `nb` = 3 → scénario B sur T1.
 */
function payloadTrailDefavorables(nb: number): Record<string, unknown> {
  return Object.freeze({
    ventDefavorable: nb >= 1,
    pluieDefavorable: nb >= 2,
    chaleurDefavorable: nb >= 3,
    ventKmh: nb >= 1 ? 45 : 20,
    seuilInconfortVentKmh: SEUIL_VENT_INCONFORT_KMH,
    cumulPluiesMm: 0,
  });
}

function payloadPecheDefavorables(nb: number): Record<string, unknown> {
  return Object.freeze({
    nbCriteresDefavorables: nb,
    ventDefavorable: nb >= 1,
    houleDefavorable: nb >= 2,
    pluieDefavorable: nb >= 3,
    clarteDefavorable: nb >= 4,
  });
}

let adresse: string;
let fermerServeur: () => Promise<void>;
let accesBdd: AccesBdd;
let horloge: Horloge;
let sourceMeteo: SourceSimulee;
let sourceMarines: SourceSimulee;
let sourceVigilances: SourceSimulee;

function configurerSourcesNominalesSansVigilanceMajeure(): void {
  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: payloadTrailDefavorables(0),
        [ZONE_OUEST_COTIER]: Object.freeze({ ventKmh: 20 }),
      }),
    }),
    MAJ_METEO_ISO,
  );
  sourceMarines.repondre(
    Object.freeze({ zones: Object.freeze({ [ZONE_OUEST_COTIER]: {} }) }),
    MAJ_MARINES_ISO,
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([]),
      aucuneVigilanceMajeure: true,
    }),
    MAJ_VIGILANCES_ISO,
  );
}

async function preparerReferentielBase(): Promise<void> {
  const sources: ReadonlyArray<readonly [string, string, string]> = [
    ["open-meteo-forecast", "Open-Meteo", "Prévisions horaires"],
    ["open-meteo-marine", "Open-Meteo", "Données marines"],
    ["meteo-france-vigilance", "Météo-France", "Vigilances officielles"],
    ["openMeteoForecast", "Open-Meteo", "Prévisions horaires"],
    ["openMeteoMarine", "Open-Meteo", "Données marines"],
    ["meteoFranceVigilance", "Météo-France", "Vigilances officielles"],
  ];
  for (const [code, producteur, donneesFournies] of sources) {
    await accesBdd.query(
      `INSERT INTO source (
         code_source, producteur, donnees_fournies, frequence_maj,
         quotas, conditions_utilisation, justification_fiabilite
       )
       VALUES ($1, $2, $3, 'horaire', 'configurable', 'licence ouverte', 'source officielle test')
       ON CONFLICT (code_source) DO NOTHING`,
      [code, producteur, donneesFournies],
    );
  }

  await accesBdd.query(
    `INSERT INTO compte (
       id, email, mot_de_passe_empreinte, attestation_15_ans,
       inscrit_le, cgu_version, cgu_acceptees_le
     )
     VALUES ($1, 'admin.forcage.comp02@exemple.re', 'non-connectable', TRUE, $2::timestamptz, 'v1', $2::timestamptz)
     ON CONFLICT (id) DO NOTHING`,
    [ID_ADMIN_FORCAGE, INSTANT_FIXE_ISO],
  );
  await accesBdd.query(
    `INSERT INTO compte_role (compte_id, code_role)
     VALUES ($1, 'administrateur')
     ON CONFLICT DO NOTHING`,
    [ID_ADMIN_FORCAGE],
  );

  await accesBdd.query(
    `INSERT INTO zone_meteo (
       zone_id, nom, type_zone, emprise, altitude_min, altitude_max
     ) VALUES
       (
         $1, $1, 'secteur_altitude',
         ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.10 -21.40, 55.30 -21.40, 55.30 -20.60, 55.10 -20.60, 55.10 -21.40)))'), 4326),
         0, 3100
       ),
       (
         $2, $2, 'commune',
         ST_SetSRID(ST_GeomFromText('MULTIPOLYGON(((55.30 -21.40, 55.90 -21.40, 55.90 -20.60, 55.30 -20.60, 55.30 -21.40)))'), 4326),
         NULL, NULL
       )
     ON CONFLICT (zone_id) DO NOTHING`,
    [ZONE_HAUTS_OUEST, ZONE_OUEST_COTIER],
  );

  await accesBdd.query(
    `INSERT INTO point_jonction (id, position)
     VALUES
       ($1, ST_SetSRID(ST_MakePoint($2, $3, 500), 4326)),
       ($4, ST_SetSRID(ST_MakePoint($5, $6, 600), 4326)),
       ($7, ST_SetSRID(ST_MakePoint($8, $9, 700), 4326))`,
    [
      ID_JONCTION_SP,
      SAINT_PAUL.longitude,
      SAINT_PAUL.latitude,
      ID_JONCTION_T1,
      POS_T1.longitude,
      POS_T1.latitude,
      ID_JONCTION_T2,
      POS_T2.longitude,
      POS_T2.latitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO activite (id, type_activite, nom, maj_le)
     VALUES
       ($1, 'sentier', 'T1', $3::timestamptz),
       ($2, 'sentier', 'T2', $3::timestamptz),
       ($4, 'spot_peche', 'SP1', $3::timestamptz),
       ($5, 'spot_peche', 'SP2', $3::timestamptz)`,
    [ID_T1, ID_T2, INSTANT_FIXE_ISO, ID_SP1, ID_SP2],
  );

  await accesBdd.query(
    `INSERT INTO sentier (
       id, type_activite, cotation, trace,
       longueur, denivele_positif, denivele_negatif
     ) VALUES
       (
         $1, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint($3, $4, 500), ST_MakePoint($5, $6, 600)), 4326),
         6000.0, 250.0, 100.0
       ),
       (
         $2, 'sentier', 'moyen',
         ST_SetSRID(ST_MakeLine(ST_MakePoint($3, $4, 500), ST_MakePoint($7, $8, 700)), 4326),
         12000.0, 450.0, 200.0
       )`,
    [
      ID_T1,
      ID_T2,
      SAINT_PAUL.longitude,
      SAINT_PAUL.latitude,
      POS_T1.longitude,
      POS_T1.latitude,
      POS_T2.longitude,
      POS_T2.latitude,
    ],
  );

  await accesBdd.query(
    `INSERT INTO jonction_sentier (jonction_id, sentier_id)
     VALUES
       ($1, $4), ($2, $4),
       ($1, $5), ($3, $5)`,
    [ID_JONCTION_SP, ID_JONCTION_T1, ID_JONCTION_T2, ID_T1, ID_T2],
  );

  await accesBdd.query(
    `INSERT INTO parcours_pilote (id, nom)
     VALUES ($1, 'Panel pilote CASE-COMP-02')
     ON CONFLICT (id) DO NOTHING`,
    [ID_PARCOURS_PILOTE],
  );

  await accesBdd.query(
    `INSERT INTO parcours_sentier (parcours_id, ordre, sentier_id)
     VALUES ($1, 1, $2), ($1, 2, $3)`,
    [ID_PARCOURS_PILOTE, ID_T1, ID_T2],
  );

  await accesBdd.query(
    `INSERT INTO critere_securite (
       id, sentier_id, sensibilite, condition, zone_id, valide_recette
     ) VALUES
       ($1, $3, 'pluie', $5::jsonb, $6, TRUE),
       ($2, $4, 'pluie', $5::jsonb, $6, TRUE)`,
    [
      uuidTest("comp02-critere-t1"),
      uuidTest("comp02-critere-t2"),
      ID_T1,
      ID_T2,
      JSON.stringify({
        donnee: "cumulPluiesMm",
        operateur: ">",
        seuil: SEUIL_PLUIES_RISQUE_MM,
        resultat: "a_risque",
      }),
      ZONE_HAUTS_OUEST,
    ],
  );

  await accesBdd.query(
    `INSERT INTO spot_peche (
       id, type_activite, position, commune, secteur_pluie_zone_id
     ) VALUES
       ($1, 'spot_peche', ST_SetSRID(ST_MakePoint($2, $3, 5), 4326), 'Saint-Paul', $7),
       ($4, 'spot_peche', ST_SetSRID(ST_MakePoint($5, $6, 5), 4326), 'Saint-Paul', $7)`,
    [
      ID_SP1,
      POS_SP1.longitude,
      POS_SP1.latitude,
      ID_SP2,
      POS_SP2.longitude,
      POS_SP2.latitude,
      ZONE_OUEST_COTIER,
    ],
  );

  await accesBdd.query(
    `INSERT INTO vigilance (id, zone_id, niveau, debut, fin, source, maj_le)
     VALUES
       ($1, $3, 'verte', $5::timestamptz, $6::timestamptz, 'meteo-france-vigilance', $7::timestamptz),
       ($2, $4, 'verte', $5::timestamptz, $6::timestamptz, 'meteo-france-vigilance', $7::timestamptz)
     ON CONFLICT (id) DO UPDATE
       SET niveau = EXCLUDED.niveau, maj_le = EXCLUDED.maj_le`,
    [
      uuidTest("comp02-vig-hauts-ouest"),
      uuidTest("comp02-vig-ouest-cotier"),
      ZONE_HAUTS_OUEST,
      ZONE_OUEST_COTIER,
      `${DATE_EVALUEE}T00:00:00.000+04:00`,
      `${DATE_EVALUEE}T23:59:59.000+04:00`,
      MAJ_VIGILANCES_ISO,
    ],
  );
}

async function injecterForcage(
  sentierId: string,
  etat: string,
  motif: string,
): Promise<void> {
  await accesBdd.query(
    `INSERT INTO forcage_etat (
       id, sentier_id, etat_force, pose_le, expire_le, retire_le, motif, auteur_id
     ) VALUES ($1, $2, $3, $4::timestamptz, NULL, NULL, $5, $6)
     ON CONFLICT (id) DO UPDATE
       SET etat_force = EXCLUDED.etat_force,
           pose_le = EXCLUDED.pose_le,
           retire_le = NULL`,
    [
      uuidTest(`comp02-forcage-${sentierId}-${motif}`),
      sentierId,
      etat,
      INSTANT_FIXE_ISO,
      motif,
      ID_ADMIN_FORCAGE,
    ],
  );
}

async function injecterCriteresTrail(options: {
  t1Defavorables: number;
  t2VentDefavorable?: boolean;
  t2CumulPluiesMm?: number;
}): Promise<void> {
  const t2 = Object.freeze({
    ...payloadTrailDefavorables(options.t2VentDefavorable ? 1 : 0),
    ventDefavorable: options.t2VentDefavorable === true,
    ventKmh: options.t2VentDefavorable === true ? 45 : 20,
    cumulPluiesMm: options.t2CumulPluiesMm ?? 0,
    seuilPluiesRisqueMm: SEUIL_PLUIES_RISQUE_MM,
  });

  await accesBdd.query(`DELETE FROM serie_meteo WHERE zone_id = $1`, [
    ZONE_HAUTS_OUEST,
  ]);
  await accesBdd.query(`DELETE FROM historique_pluie WHERE zone_id = $1`, [
    ZONE_HAUTS_OUEST,
  ]);

  const ventVal =
    options.t1Defavorables >= 1 || options.t2VentDefavorable === true ? 45 : 20;
  const pluieVal =
    options.t2CumulPluiesMm ?? (options.t1Defavorables >= 2 ? 25 : 0);
  const tempVal = options.t1Defavorables >= 3 ? 35 : 22;

  const placeholders: string[] = [];
  const valeurs: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_EVALUEE}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, number]> = [
      ["vent", ventVal],
      ["pluie", pluieVal],
      ["temperature", tempVal],
      ["ensoleillement", 800],
    ];
    for (const [typeDonnee, valeur] of entrees) {
      const idx = valeurs.length;
      placeholders.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}::timestamptz)`,
      );
      valeurs.push(
        ZONE_HAUTS_OUEST,
        creneauIso,
        typeDonnee,
        valeur,
        "open-meteo-forecast",
        MAJ_METEO_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le
     ) VALUES ${placeholders.join(", ")}`,
    valeurs,
  );

  if (options.t2CumulPluiesMm !== undefined && options.t2CumulPluiesMm > 0) {
    await accesBdd.query(
      `INSERT INTO historique_pluie (
         zone_id, creneau, hauteur, source, maj_le
       ) VALUES ($1, $2::timestamptz, $3, $4, $5::timestamptz)
       ON CONFLICT (zone_id, creneau) DO UPDATE
         SET hauteur = EXCLUDED.hauteur, maj_le = EXCLUDED.maj_le`,
      [
        ZONE_HAUTS_OUEST,
        `${DATE_EVALUEE}T08:00:00.000+04:00`,
        options.t2CumulPluiesMm,
        "open-meteo-forecast",
        MAJ_METEO_ISO,
      ],
    );
  }

  sourceMeteo.repondre(
    Object.freeze({
      zones: Object.freeze({
        [ZONE_HAUTS_OUEST]: Object.freeze({
          parSentier: Object.freeze({
            [ID_T1]: payloadTrailDefavorables(options.t1Defavorables),
            [ID_T2]: t2,
          }),
        }),
        [ZONE_OUEST_COTIER]: Object.freeze({ ventKmh: 20 }),
      }),
    }),
    MAJ_METEO_ISO,
  );
}

async function injecterPeche(sp1Def: number, sp2Def: number): Promise<void> {
  await accesBdd.query(`DELETE FROM donnees_marines`);
  await accesBdd.query(`DELETE FROM serie_meteo WHERE zone_id = $1`, [
    ZONE_OUEST_COTIER,
  ]);
  const maxDef = Math.max(sp1Def, sp2Def);
  const placeholdersCotier: string[] = [];
  const valeursCotier: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_EVALUEE}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, number]> = [
      ["vent", maxDef >= 1 ? 45 : 15],
      ["pluie", maxDef >= 3 ? 25 : 0],
      ["temperature", 25],
      ["ensoleillement", 800],
    ];
    for (const [typeDonnee, valeur] of entrees) {
      const idx = valeursCotier.length;
      placeholdersCotier.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}::timestamptz)`,
      );
      valeursCotier.push(
        ZONE_OUEST_COTIER,
        creneauIso,
        typeDonnee,
        valeur,
        "open-meteo-forecast",
        MAJ_METEO_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO serie_meteo (
       zone_id, creneau, type_donnee, valeur, source, maj_le
     ) VALUES ${placeholdersCotier.join(", ")}`,
    valeursCotier,
  );

  const placeholders: string[] = [];
  const valeurs: unknown[] = [];
  for (let h = 0; h < 24; h += 1) {
    const creneauIso = `${DATE_EVALUEE}T${String(h).padStart(2, "0")}:00:00.000+04:00`;
    const entrees: ReadonlyArray<readonly [string, number]> = [
      [ID_SP1, sp1Def],
      [ID_SP2, sp2Def],
    ];
    for (const [spotId, nbDef] of entrees) {
      const idx = valeurs.length;
      const vent = nbDef >= 1 ? 45 : 15;
      const houle = nbDef >= 2 ? 2.5 : 0.5;
      const hauteurMaree =
        nbDef >= 4 ? Number((1.8 - h * 0.05).toFixed(2)) : 0.6;
      placeholders.push(
        `($${idx + 1}, $${idx + 2}::timestamptz, $${idx + 3}, $${idx + 4}, $${idx + 5}, $${idx + 6}, $${idx + 7}::timestamptz)`,
      );
      valeurs.push(
        spotId,
        creneauIso,
        houle,
        vent,
        hauteurMaree,
        "open-meteo-marine",
        MAJ_MARINES_ISO,
      );
    }
  }
  await accesBdd.query(
    `INSERT INTO donnees_marines (
       spot_id, creneau, houle, vent, hauteur_maree, source, maj_le
     ) VALUES ${placeholders.join(", ")}`,
    valeurs,
  );
  sourceMarines.repondre(
    Object.freeze({
      spots: Object.freeze({
        [ID_SP1]: payloadPecheDefavorables(sp1Def),
        [ID_SP2]: payloadPecheDefavorables(sp2Def),
      }),
    }),
    MAJ_MARINES_ISO,
  );
}

async function configurerVigilanceOrangeHautsOuest(): Promise<void> {
  await accesBdd.query(
    `UPDATE vigilance SET niveau = 'orange', maj_le = $2::timestamptz WHERE zone_id = $1`,
    [ZONE_HAUTS_OUEST, MAJ_VIGILANCES_ISO],
  );
  sourceVigilances.repondre(
    Object.freeze({
      vigilances: Object.freeze([
        Object.freeze({
          niveau: "orange",
          zoneId: ZONE_HAUTS_OUEST,
          majeure: true,
        }),
      ]),
    }),
    MAJ_VIGILANCES_ISO,
  );
}

function assertPasDeLibellePropiceOuFavorable(corps: unknown): void {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  expect(texte.includes("plus propice")).toBe(false);
  expect(texte.includes("sortie favorable")).toBe(false);
}

function assertPasSansVigilanceInventee(corps: unknown): void {
  const texte = texteAgrege(corps).toLocaleLowerCase("fr-FR");
  expect(texte.includes("sans vigilance")).toBe(false);
  expect(
    lireChamp(corps, "sansVigilance", "statutSansVigilance"),
  ).toBeUndefined();
}

describe("CASE-COMP-02 — double défavorable, vigilance et indisponibilité partielle", () => {
  beforeAll(async () => {
    horloge = {
      maintenant: () => new Date(INSTANT_FIXE_ISO),
    };
    sourceMeteo = creerSourceSimulee("open-meteo-forecast");
    sourceMarines = creerSourceSimulee("open-meteo-marine");
    sourceVigilances = creerSourceSimulee("meteo-france-vigilance");
    configurerSourcesNominalesSansVigilanceMajeure();

    const dependances = creerDependancesTest({
      horloge,
      registreSources: {
        meteo: sourceMeteo,
        marines: sourceMarines,
        vigilances: sourceVigilances,
      },
      tablesRegles: {
        comparateur: TABLE_COMPARATEUR_TEST,
        securiteSentier: Object.freeze({
          identifiant: "securite-test-comp-02",
          lignes: Object.freeze([
            Object.freeze({
              donnee: "cumulPluiesMm",
              operateur: ">",
              seuil: SEUIL_PLUIES_RISQUE_MM,
              resultat: "a_risque",
            }),
          ]),
        }),
      },
      parametresMetier: Object.freeze({
        "comparateur.rayon_proches_km": RAYON_PROCHES_KM,
        "comparateur.seuil_equivalence_r12": SEUIL_EQUIVALENCE_R12,
        "comparateur.peche_defavorable_sous": SEUIL_PECHE_DEFAVORABLE,
        "trail.seuil_vent_inconfort_kmh": SEUIL_VENT_INCONFORT_KMH,
        fuseau: FUSEAU_REUNION,
      }),
    });

    accesBdd = (dependances as unknown as { accesBdd: AccesBdd }).accesBdd;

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
    configurerSourcesNominalesSansVigilanceMajeure();
  });

  it("test_CASE_COMP_02_acces_refuse_utilisateur_non_authentifie", async () => {
    await preparerReferentielBase();
    const clientAnonyme = creerClientTest(adresse);
    const reponse = await postJson(
      clientAnonyme,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );

    // AC-6 / cas limite 7
    expect(reponse.statut).toBe(401);
    assertCorpsMessageSeul(reponse.corps);
    expect(
      lireChamp(reponse.corps, "scoreTrail", "scorePeche"),
    ).toBeUndefined();
    expect(
      lireChamp(reponse.corps, "alertePrioritaire", "aucuneSortieRecommandee"),
    ).toBeUndefined();
  });

  it("test_CASE_COMP_02_double_defavorable_vigilance_et_indisponibilite_partielle", async () => {
    await preparerReferentielBase();
    const client = creerClientTest(adresse);
    await creerCompte(client);
    await connecter(client);

    // ========== Scénario B (AC-1, AC-2, cas limites 3 et 5) ==========
    // T1 : 3 défavorables → 25 ; T2 forcé fermé → à risque = 0 ;
    // SP1 : 3 → 25 ; SP2 : 4 → 0 ; pêche max = 25 < 40
    await injecterCriteresTrail({ t1Defavorables: 3 });
    await injecterForcage(ID_T2, ETAT_SENTIER_FERME, "CASE-COMP-02 scénario B");
    await injecterPeche(3, 4);

    const reponseB = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseB.statut).toBe(200);
    expect(
      lireBooleen(
        reponseB.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    const messageB = texteAgrege(reponseB.corps).toLocaleLowerCase("fr-FR");
    expect(
      messageB.includes("deux activités sont défavorables") ||
        messageB.includes("deux activites sont defavorables") ||
        (messageB.includes("défavorables") && messageB.includes("deux")),
    ).toBe(true);
    expect(
      lireChamp(
        reponseB.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(
      lireChamp(reponseB.corps, "departageFavoris", "departage_favoris"),
    ).toBeNull();
    expect(lireChamp(reponseB.corps, "scoreTrail", "score_trail")).toBe(25);
    expect(lireChamp(reponseB.corps, "scorePeche", "score_peche")).toBe(25);

    // ========== Scénario B' — forçage ouvert + pluies 80 mm (cas limite 5) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await creerCompte(client);
    await connecter(client);
    await injecterCriteresTrail({
      t1Defavorables: 3,
      t2CumulPluiesMm: PLUIES_SIMULEES_B_PRIME_MM,
    });
    await injecterForcage(
      ID_T2,
      ETAT_SENTIER_OUVERT,
      "CASE-COMP-02 scénario B' ouvert",
    );
    await injecterPeche(3, 4);

    const reponseBPrime = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseBPrime.statut).toBe(200);
    expect(
      lireBooleen(
        reponseBPrime.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(
      lireChamp(
        reponseBPrime.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseBPrime.corps, "scoreTrail", "score_trail")).toBe(
      25,
    );
    expect(lireChamp(reponseBPrime.corps, "scorePeche", "score_peche")).toBe(
      25,
    );

    // ========== Scénario C — une seule activité défavorable (cas limite 1) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await creerCompte(client);
    await connecter(client);
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterForcage(ID_T2, ETAT_SENTIER_FERME, "CASE-COMP-02 scénario C");
    await injecterPeche(3, 4);

    const reponseC = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseC.statut).toBe(200);
    expect(
      lireBooleen(
        reponseC.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
    expect(
      lireChamp(
        reponseC.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBe(ACTIVITE_TRAIL);
    const messageC = texteAgrege(reponseC.corps).toLocaleLowerCase("fr-FR");
    expect(messageC.includes("aucune sortie recommandée")).toBe(false);
    expect(messageC.includes("aucune sortie recommandee")).toBe(false);

    // ========== Scénario D1 — vigilance orange, pêche 75 (AC-3, AC-5, cas limite 6) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await creerCompte(client);
    await connecter(client);
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterPeche(1, 2);
    await configurerVigilanceOrangeHautsOuest();

    const reponseD1 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseD1.statut).toBe(200);

    const alerte = lireChamp(
      reponseD1.corps,
      "alertePrioritaire",
      "alerte_prioritaire",
    );
    expect(alerte).toBeTruthy();
    const texteAlerte = texteAgrege(alerte ?? reponseD1.corps);
    expect(texteAlerte).toMatch(/HAUTS-OUEST/);
    expect(texteAlerte).toMatch(/2026-06-15T08:30|08:30/);
    expect(
      lireBooleen(
        reponseD1.corps,
        "sortieJugeeFavorable",
        "sortie_jugee_favorable",
      ),
    ).toBe(false);
    expect(
      lireBooleen(
        reponseD1.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
    expect(
      lireChamp(
        reponseD1.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseD1.corps, "scoreTrail", "score_trail")).toBe(0);
    expect(lireChamp(reponseD1.corps, "scorePeche", "score_peche")).toBe(75);
    assertPasDeLibellePropiceOuFavorable(reponseD1.corps);

    // ========== Scénario D2 — vigilance + pêche défavorable (cas limite 2) ==========
    await injecterPeche(3, 4);
    await configurerVigilanceOrangeHautsOuest();

    const reponseD2 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseD2.statut).toBe(200);
    expect(
      lireBooleen(
        reponseD2.corps,
        "sortieJugeeFavorable",
        "sortie_jugee_favorable",
      ),
    ).toBe(false);
    expect(
      lireBooleen(
        reponseD2.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(
      lireChamp(
        reponseD2.corps,
        "activiteLaPlusPropice",
        "activite_la_plus_propice",
      ),
    ).toBeNull();
    expect(lireChamp(reponseD2.corps, "scoreTrail", "score_trail")).toBe(0);
    expect(lireChamp(reponseD2.corps, "scorePeche", "score_peche")).toBe(25);
    assertPasDeLibellePropiceOuFavorable(reponseD2.corps);

    // ========== Scénario E1 — vigilances indisponibles (AC-4, AC-7, cas limites 4 et 8) ==========
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await creerCompte(client);
    await connecter(client);
    await injecterCriteresTrail({ t1Defavorables: 0 });
    await injecterPeche(3, 4);
    sourceVigilances.etreEnPanne(MAJ_VIGILANCES_PERIMEE_ISO);
    await accesBdd.query(
      `UPDATE vigilance SET maj_le = $2::timestamptz WHERE zone_id = $1`,
      [ZONE_HAUTS_OUEST, MAJ_VIGILANCES_PERIMEE_ISO],
    );
    await accesBdd.query(
      `INSERT INTO panne_source (source, type_donnee, secteur_id, depuis, motif)
       VALUES ('meteo-france-vigilance', 'vigilances', $1, $2::timestamptz, 'panne')
       ON CONFLICT (source, secteur_id) DO UPDATE
         SET depuis = EXCLUDED.depuis, motif = EXCLUDED.motif`,
      [ZONE_HAUTS_OUEST, MAJ_VIGILANCES_PERIMEE_ISO],
    );

    const reponseE1 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE1.statut).toBe(200);
    const messageE1 = texteAgrege(reponseE1.corps);
    expect(messageE1).toMatch(/HAUTS-OUEST/);
    expect(messageE1).toMatch(/2026-06-14T17:00/);
    assertPasSansVigilanceInventee(reponseE1.corps);
    expect(
      lireBooleen(
        reponseE1.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
    expect(lireChamp(reponseE1.corps, "scoreTrail", "score_trail")).toBe(100);
    expect(lireChamp(reponseE1.corps, "scorePeche", "score_peche")).toBe(25);

    // ========== Scénario E2 — même panne + vent défavorable établi (cas limite 8) ==========
    await injecterCriteresTrail({
      t1Defavorables: 1,
      t2VentDefavorable: true,
    });
    sourceVigilances.etreEnPanne(MAJ_VIGILANCES_PERIMEE_ISO);
    await accesBdd.query(
      `UPDATE vigilance SET maj_le = $2::timestamptz WHERE zone_id = $1`,
      [ZONE_HAUTS_OUEST, MAJ_VIGILANCES_PERIMEE_ISO],
    );
    await injecterPeche(3, 4);

    const reponseE2 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE2.statut).toBe(200);
    expect(
      lireBooleen(
        reponseE2.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(true);
    expect(texteAgrege(reponseE2.corps)).toMatch(/HAUTS-OUEST/);
    assertPasSansVigilanceInventee(reponseE2.corps);

    // ========== Scénario E3 — pêche non évaluable, trail comme B (AC-7) ==========
    // Trail = B (T1×3 déf. + T2 forcé fermé) ; météo OUEST-COTIER + marines indisponibles
    await reinitialiserBaseTest(accesBdd);
    await preparerReferentielBase();
    await creerCompte(client);
    await connecter(client);
    await injecterCriteresTrail({ t1Defavorables: 3 });
    await injecterForcage(
      ID_T2,
      ETAT_SENTIER_FERME,
      "CASE-COMP-02 scénario E3",
    );
    sourceMeteo.repondre(
      Object.freeze({
        zones: Object.freeze({
          [ZONE_HAUTS_OUEST]: Object.freeze({
            parSentier: Object.freeze({
              [ID_T1]: payloadTrailDefavorables(3),
              [ID_T2]: payloadTrailDefavorables(0),
            }),
          }),
        }),
        zonesIndisponibles: Object.freeze([ZONE_OUEST_COTIER]),
      }),
      MAJ_METEO_ISO,
    );
    sourceMarines.etreEnPanne(null);
    await accesBdd.query(`DELETE FROM donnees_marines`);
    await accesBdd.query(`DELETE FROM serie_meteo WHERE zone_id = $1`, [
      ZONE_OUEST_COTIER,
    ]);

    const reponseE3 = await postJson(
      client,
      CHEMIN_COMPARATEUR,
      CORPS_COMPARATEUR,
    );
    expect(reponseE3.statut).toBe(200);
    const peche = lirePeche(reponseE3.corps);
    expect(lireChamp(peche ?? reponseE3.corps, "evaluable")).toBe(false);
    expect(lireChamp(reponseE3.corps, "scorePeche", "score_peche")).toBeNull();
    expect(
      lireBooleen(
        reponseE3.corps,
        "aucuneSortieRecommandee",
        "aucune_sortie_recommandee",
      ),
    ).toBe(false);
  });
});
